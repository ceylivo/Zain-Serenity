import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isRecord, isValidDateOnly, readInteger, readString } from "@/lib/inputValidation";
import { createInventoryBooking, InventoryReservationError } from "@/lib/inventoryReservation";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });
const dateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`);

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required", 401);
  const { tenantSlug, propertySlug } = await context.params;

  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "booking:create" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "You do not have permission to record bookings for this property.", 403);
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok || !property.propertyId.equals(access.propertyId)) return fail("PROPERTY_UNAVAILABLE", "This property is not available.", 404);

  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);

  const guestName = readString(body.guestName, { min: 2, max: 120 });
  const rawEmail = body.guestEmail === undefined || body.guestEmail === "" ? "" : readString(body.guestEmail, { min: 5, max: 254 });
  const rawPhone = body.guestPhone === undefined || body.guestPhone === "" ? "" : readString(body.guestPhone, { min: 5, max: 40 });
  const email = rawEmail?.toLowerCase() ?? "";
  const phone = rawPhone?.trim() ?? "";
  const roomTypeId = readString(body.roomTypeId, { min: 24, max: 24 });
  const ratePlanId = readString(body.ratePlanId, { min: 24, max: 24 });
  const checkIn = body.checkIn;
  const checkOut = body.checkOut;
  const guests = readInteger(body.guests, { min: 1, max: 30 });
  const children = body.children === undefined ? 0 : readInteger(body.children, { min: 0, max: 30 });
  const specialRequests = body.specialRequests === undefined ? "" : readString(body.specialRequests, { max: 2000 });
  const source = body.bookingSource;
  const allowedSources = ["walk_in", "phone", "whatsapp", "other_channel"];
  if (!guestName || rawEmail === null || rawPhone === null || (!email && !phone) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !roomTypeId || !mongoose.isValidObjectId(roomTypeId) || !ratePlanId || !mongoose.isValidObjectId(ratePlanId) ||
      !isValidDateOnly(checkIn) || !isValidDateOnly(checkOut) || guests === null || children === null || specialRequests === null ||
      typeof source !== "string" || !allowedSources.includes(source)) {
    return fail("VALIDATION_ERROR", "Provide guest name and at least one valid contact method, room, rate, dates, guest count and booking source.", 422);
  }
  const start = dateOnly(checkIn);
  const end = dateOnly(checkOut);
  if (end <= start) return fail("INVALID_STAY", "Check-out must be after check-in.", 422);

  try {
    const syntheticGuestId = new mongoose.Types.ObjectId().toString();
    const booking = await createInventoryBooking({
      tenantId: property.tenantId,
      propertyId: property.propertyId,
      userId: syntheticGuestId,
      roomTypeId,
      ratePlanId,
      checkIn: start,
      checkOut: end,
      timezone: property.timezone,
      guests,
      children,
      specialRequests,
      bookingSource: source as "walk_in" | "phone" | "whatsapp" | "other_channel",
      guestContact: { name: guestName, ...(email ? { email } : {}), ...(phone ? { phone } : {}) },
      createdByUserId: session.user.id,
    });
    try {
      await AuditLog.create({
        tenantId: access.tenantId,
        propertyId: access.propertyId,
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "booking.external.created",
        resourceType: "booking",
        resourceId: booking?._id?.toString() ?? "",
        outcome: "success",
      });
    } catch (auditError) {
      console.error("External booking audit event could not be written", auditError);
    }
    return NextResponse.json({ data: booking }, { status: 201 });
  } catch (error) {
    if (error instanceof InventoryReservationError) {
      const status = error.code === "INSUFFICIENT_INVENTORY" || error.code === "INVENTORY_INCONSISTENT" ? 409
        : error.code === "TRANSACTION_UNAVAILABLE" ? 503
        : error.code === "RESERVATION_FAILED" ? 500 : 422;
      return fail(error.code, error.message, status);
    }
    console.error("External booking creation failed", error);
    return fail("EXTERNAL_BOOKING_CREATE_FAILED", "Unable to record this reservation.", 500);
  }
}
