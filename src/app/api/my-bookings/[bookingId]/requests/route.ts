import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import GuestServiceRequest, { GUEST_REQUEST_CATEGORIES, type GuestRequestCategory } from "@/models/GuestServiceRequest";
import Membership from "@/models/Membership";
import Notification from "@/models/Notification";
import { rateLimit } from "@/lib/rateLimiter";
import { isValidDateOnly } from "@/lib/inputValidation";
import type { GuestRequestedChanges } from "@/models/GuestServiceRequest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ bookingId: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

async function ownedBooking(bookingId: string, userId: string) {
  if (!mongoose.isValidObjectId(bookingId)) return null;
  await dbConnect();
  return Booking.findOne({
    _id: new mongoose.Types.ObjectId(bookingId), userId,
    status: { $in: ["pending", "confirmed", "checked_in"] },
    tenantId: { $exists: true }, propertyId: { $exists: true },
  }).select("_id tenantId propertyId status").lean();
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { bookingId } = await context.params;
  const booking = await ownedBooking(bookingId, session.user.id);
  if (!booking) return fail("NOT_FOUND", "Active booking not found.", 404);
  const requests = await GuestServiceRequest.find({ bookingId: booking._id, guestUserId: session.user.id })
    .sort({ createdAt: -1 }).limit(50).lean();
  return NextResponse.json({ data: requests.map((item) => ({
    id: item._id.toString(), category: item.category, title: item.title, description: item.description, requestedChanges: item.requestedChanges ?? null,
    latestStaffNote: [...(item.statusHistory ?? [])].reverse().find((entry) => entry.note)?.note ?? null,
    status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt,
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const limited = await rateLimit("guest-service-request:" + session.user.id, 10, 60 * 60_000);
  if (!limited.ok) return fail("RATE_LIMITED", "You have sent several requests. Please try again later.", 429);
  const { bookingId } = await context.params;
  const booking = await ownedBooking(bookingId, session.user.id);
  if (!booking) return fail("NOT_FOUND", "Active booking not found.", 404);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const value = body as Record<string, unknown>;
  const category = typeof value.category === "string" ? value.category : "";
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const description = typeof value.description === "string" ? value.description.trim() : "";
  if (!(GUEST_REQUEST_CATEGORIES as readonly string[]).includes(category) || title.length < 3 || title.length > 120 || description.length > 1500) {
    return fail("VALIDATION_ERROR", "Choose a request category, enter a 3–120 character title and keep details under 1,500 characters.", 422);
  }
  let requestedChanges: GuestRequestedChanges | undefined;
  if (category === "booking_change") {
    if (!value.requestedChanges || typeof value.requestedChanges !== "object" || Array.isArray(value.requestedChanges)) return fail("CHANGE_DETAILS_REQUIRED", "Provide the requested booking change details.", 422);
    const details = value.requestedChanges as Record<string, unknown>;
    const kind = typeof details.kind === "string" ? details.kind : "";
    const reason = typeof details.reason === "string" ? details.reason.trim() : "";
    if (!["date_change", "guest_change", "room_change", "cancellation"].includes(kind) || reason.length > 500) return fail("INVALID_CHANGE_DETAILS", "Choose a valid change type and keep the reason under 500 characters.", 422);
    requestedChanges = { kind: kind as GuestRequestedChanges["kind"], ...(reason ? { reason } : {}) };
    if (kind === "date_change") {
      const checkIn = details.checkIn; const checkOut = details.checkOut;
      if (!isValidDateOnly(checkIn) || !isValidDateOnly(checkOut) || checkOut <= checkIn) return fail("INVALID_CHANGE_DATES", "Choose valid check-in and check-out dates; check-out must be after check-in.", 422);
      requestedChanges.checkIn = new Date(checkIn + "T00:00:00.000Z"); requestedChanges.checkOut = new Date(checkOut + "T00:00:00.000Z");
    } else if (kind === "guest_change") {
      const guests = details.guests; const children = details.children === undefined ? 0 : details.children;
      if (!Number.isSafeInteger(guests) || (guests as number) < 1 || (guests as number) > 50 || !Number.isSafeInteger(children) || (children as number) < 0 || (children as number) > 50) return fail("INVALID_GUEST_COUNTS", "Guest counts must be valid numbers (1–50 adults and 0–50 children).", 422);
      requestedChanges.guests = guests as number; requestedChanges.children = children as number;
    } else if (kind === "room_change") {
      const roomPreference = typeof details.roomPreference === "string" ? details.roomPreference.trim() : "";
      if (roomPreference.length < 2 || roomPreference.length > 120) return fail("INVALID_ROOM_PREFERENCE", "Describe the preferred room or room type in 2–120 characters.", 422);
      requestedChanges.roomPreference = roomPreference;
    }
  }
  const created = await GuestServiceRequest.create({
    tenantId: booking.tenantId, propertyId: booking.propertyId, bookingId: booking._id,
    guestUserId: session.user.id, category: category as GuestRequestCategory, title, description,
    ...(requestedChanges ? { requestedChanges } : {}),
    status: "open", statusHistory: [{ status: "open", changedBy: session.user.id, changedAt: new Date() }],
  });
  const memberships = await Membership.find({
    tenantId: booking.tenantId, status: "active",
    role: { $in: ["tenant_owner", "property_manager", "booking_manager", "receptionist"] },
    $or: [{ role: "tenant_owner" }, { propertyIds: booking.propertyId }],
  }).select("userId").limit(50).lean();
  const recipients = [...new Set(memberships.map((member) => member.userId.toString()))]
    .filter((id) => mongoose.isValidObjectId(id));
  if (recipients.length) {
    await Notification.insertMany(recipients.map((recipientUserId) => ({
      recipientUserId: new mongoose.Types.ObjectId(recipientUserId),
      tenantId: booking.tenantId, propertyId: booking.propertyId,
      type: "system", title: "New guest service request",
      body: title.slice(0, 160), href: "/workspace/guest-requests",
      dedupeKey: "guest-request:" + created._id.toString() + ":" + recipientUserId,
    })), { ordered: false });
  }
  return NextResponse.json({ data: {
    id: created._id.toString(), category: created.category, title: created.title,
    description: created.description, requestedChanges: created.requestedChanges ?? null, status: created.status, createdAt: created.createdAt,
  } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
