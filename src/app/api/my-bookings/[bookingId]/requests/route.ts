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
    id: item._id.toString(), category: item.category, title: item.title, description: item.description,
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
  const created = await GuestServiceRequest.create({
    tenantId: booking.tenantId, propertyId: booking.propertyId, bookingId: booking._id,
    guestUserId: session.user.id, category: category as GuestRequestCategory, title, description,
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
    description: created.description, status: created.status, createdAt: created.createdAt,
  } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
