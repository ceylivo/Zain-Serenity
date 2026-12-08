import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isRecord, isValidDateOnly, readInteger, readString } from "@/lib/inputValidation";
import { createInventoryBooking, InventoryReservationError } from "@/lib/inventoryReservation";
import Booking from "@/models/Booking";
import dbConnect from "@/lib/dbConnect";
import { writeAuditLog } from "@/lib/writeAuditLog";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import PlatformEvent from "@/models/PlatformEvent";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ tenantSlug: string; propertySlug: string }> };

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}
function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function POST(request: Request, context: RouteContext) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return errorResponse("UNAUTHENTICATED", "Authentication required", 401);
  }

  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) {
    const status = property.reason === "tenant_unavailable" ? 403 : 404;
    return errorResponse(property.reason.toUpperCase(), "This property is not available for booking.", status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON", 400);
  }
  if (!isRecord(body)) return errorResponse("VALIDATION_ERROR", "A JSON object is required", 422);

  const roomTypeId = readString(body.roomTypeId, { min: 24, max: 24 });
  const ratePlanId = readString(body.ratePlanId, { min: 24, max: 24 });
  const checkIn = body.checkIn;
  const checkOut = body.checkOut;
  const guests = readInteger(body.guests, { min: 1, max: 50 });
  const children = body.children === undefined ? 0 : readInteger(body.children, { min: 0, max: 50 });
  const specialRequests = body.specialRequests === undefined ? "" : readString(body.specialRequests, { max: 2000 });
  const promotionCode = body.promotionCode === undefined ? "" : readString(body.promotionCode, { min: 3, max: 32 });

  if (!roomTypeId || !mongoose.isValidObjectId(roomTypeId) || !ratePlanId || !mongoose.isValidObjectId(ratePlanId) ||
      !isValidDateOnly(checkIn) || !isValidDateOnly(checkOut) || guests === null || children === null || specialRequests === null || promotionCode === null) {
    return errorResponse("VALIDATION_ERROR", "Provide valid room type, rate plan, dates, guest counts and special requests.", 422);
  }

  const start = parseDateOnly(checkIn);
  const end = parseDateOnly(checkOut);
  if (end <= start) return errorResponse("INVALID_STAY", "Check-out must be after check-in.", 422);

  const userLimit = await rateLimit(`booking-start-user:${session.user.id}`, 10, 10 * 60_000);
  if (!userLimit.ok) return errorResponse("BOOKING_RATE_LIMITED", "Too many booking attempts. Please wait before trying again.", 429);
  const clientIp = getTrustedClientIp(request.headers);
  if (clientIp) {
    const ipLimit = await rateLimit(`booking-start-ip:${clientIp}`, 120, 60_000);
    if (!ipLimit.ok) return errorResponse("BOOKING_RATE_LIMITED", "Too many booking attempts from this network. Please wait before trying again.", 429);
  }

  const bookingSessionId = new mongoose.Types.ObjectId().toString();
  try {
    await PlatformEvent.create({
      eventId: bookingSessionId, eventName: "booking_started", visitorId: session.user.id,
      sessionId: bookingSessionId, path: `/properties/${tenantSlug}/${propertySlug}`,
      tenantId: property.tenantId, propertyId: property.propertyId,
    });
  } catch (analyticsError) { console.warn("Unable to record server-side booking start", analyticsError); }

  try {
    const booking = await createInventoryBooking({
      tenantId: property.tenantId,
      propertyId: property.propertyId,
      userId: session.user.id,
      roomTypeId,
      ratePlanId,
      checkIn: start,
      checkOut: end,
      timezone: property.timezone,
      guests,
      children,
      specialRequests,
    });
    try {
      await PlatformEvent.create({
        eventId: new mongoose.Types.ObjectId().toString(), eventName: "booking_created",
        visitorId: session.user.id, sessionId: bookingSessionId,
        path: `/properties/${tenantSlug}/${propertySlug}`, tenantId: property.tenantId, propertyId: property.propertyId,
      });
    } catch (analyticsError) { console.warn("Unable to record server-side booking creation", analyticsError); }
    await writeAuditLog({
      tenantId: property.tenantId, propertyId: property.propertyId,
      actorUserId: new mongoose.Types.ObjectId(session.user.id),
      action: "booking.created", resourceType: "booking", resourceId: booking?._id?.toString() ?? "",
      outcome: "success", metadata: { channel: "public_online" },
    });
    return NextResponse.json({ data: booking }, { status: 201 });
  } catch (error) {
    if (error instanceof InventoryReservationError) {
      const status = error.code === "INSUFFICIENT_INVENTORY" || error.code === "INVENTORY_INCONSISTENT" || error.code === "PROMOTION_LIMIT_REACHED" ? 409
        : error.code === "TRANSACTION_UNAVAILABLE" ? 503
        : error.code === "RESERVATION_FAILED" ? 500
        : 422;
      return errorResponse(error.code, error.message, status);
    }
    console.error("Inventory booking creation failed", error);
    return errorResponse("BOOKING_CREATE_FAILED", "Unable to create booking.", 500);
  }
}

export async function GET(request: Request, context: RouteContext) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return errorResponse("UNAUTHENTICATED", "Authentication required", 401);
  }

  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) {
    const status = property.reason === "tenant_unavailable" ? 403 : 404;
    return errorResponse(property.reason.toUpperCase(), "This property is not available.", status);
  }

  const staffAccess = await resolveTenantAccess({
    userId: session.user.id,
    tenantSlug,
    propertySlug,
    permission: "booking:read",
  });
  const canReadAll = staffAccess.ok && Boolean(staffAccess.propertyId?.equals(property.propertyId));

  const url = new URL(request.url);
  const page = Math.max(1, Math.min(10000, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20));
  const status = url.searchParams.get("status") ?? "";
  const checkInFrom = url.searchParams.get("checkInFrom") ?? "";
  const checkInTo = url.searchParams.get("checkInTo") ?? "";
  const search = (url.searchParams.get("search") ?? "").trim();
  const allowedStatuses = ["pending", "confirmed", "checked_in", "checked_out", "cancelled", "no_show"];
  if (status && !allowedStatuses.includes(status)) return errorResponse("INVALID_FILTER", "Unsupported booking status filter.", 422);
  if ((checkInFrom && !isValidDateOnly(checkInFrom)) || (checkInTo && !isValidDateOnly(checkInTo))) {
    return errorResponse("INVALID_FILTER", "Date filters must use YYYY-MM-DD.", 422);
  }
  if (checkInFrom && checkInTo && checkInFrom > checkInTo) {
    return errorResponse("INVALID_FILTER", "The start date must not be after the end date.", 422);
  }
  if (search && !mongoose.isValidObjectId(search)) {
    return errorResponse("INVALID_FILTER", "Search must be a complete booking reference.", 422);
  }
  await dbConnect();

  const filter: Record<string, unknown> = {
    tenantId: property.tenantId,
    propertyId: property.propertyId,
  };
  if (!canReadAll) filter.userId = session.user.id;
  if (status) filter.status = status;
  if (search) filter._id = new mongoose.Types.ObjectId(search);
  if (checkInFrom || checkInTo) {
    const checkIn: Record<string, Date> = {};
    if (checkInFrom) checkIn.$gte = parseDateOnly(checkInFrom);
    if (checkInTo) checkIn.$lt = new Date(parseDateOnly(checkInTo).getTime() + 86400000);
    filter.checkIn = checkIn;
  }

  const [items, total] = await Promise.all([
    Booking.find(filter)
      .select("userId roomId roomTypeId physicalRoomId ratePlanId checkIn checkOut guests children totalPrice currency pricing paymentStatus status specialRequests bookingSource guestContact createdByUserId promotionId promotionCode pricing groupId groupReference createdAt updatedAt")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Booking.countDocuments(filter),
  ]);

  return NextResponse.json({
    data: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}
