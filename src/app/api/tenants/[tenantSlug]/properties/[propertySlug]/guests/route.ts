import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import User from "@/models/User";
import MessageConversation from "@/models/MessageConversation";
import PropertyReview from "@/models/PropertyReview";
import GuestCRMProfile from "@/models/GuestCRMProfile";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
async function resolve(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "guest:manage" });
  if (!access.ok) return { response: fail("You do not have access to this property's guest CRM.", access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403) } as const;
  await dbConnect();
  return { session, access } as const;
}
export async function GET(request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  const url = new URL(request.url);
  const search = (url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
  const since = new Date(Date.now() - 730 * 86_400_000);
  const grouped = await Booking.aggregate([
    { $match: { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, createdAt: { $gte: since }, status: { $nin: ["cancelled", "no_show"] } } },
    { $group: { _id: { userId: "$userId", currency: { $ifNull: ["$currency", "PKR"] } }, bookingCount: { $sum: 1 }, bookingValue: { $sum: "$totalPrice" }, firstStay: { $min: "$checkIn" }, lastStay: { $max: "$checkOut" }, lastBookingAt: { $max: "$createdAt" }, guestName: { $last: "$guestContact.name" }, guestEmail: { $last: "$guestContact.email" } } },
    { $sort: { lastBookingAt: -1 } },
    { $limit: 1500 },
  ]);
  const guestIds = [...new Set(grouped.map((item: { _id: { userId: string } }) => item._id.userId).filter((id: string) => mongoose.isValidObjectId(id)))];
  const objectIds = guestIds.map(id => new mongoose.Types.ObjectId(id));
  const [users, profiles, conversations, reviews] = await Promise.all([
    User.find({ _id: { $in: objectIds } }).select("name email").lean(),
    GuestCRMProfile.find({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, guestUserId: { $in: objectIds } }).select("guestUserId label internalNotes preferences marketingConsent marketingConsentAt updatedAt").lean(),
    MessageConversation.aggregate([{ $match: { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, guestUserId: { $in: objectIds } } }, { $group: { _id: "$guestUserId", conversations: { $sum: 1 }, lastMessageAt: { $max: "$lastMessageAt" } } }]),
    PropertyReview.aggregate([{ $match: { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, userId: { $in: objectIds }, status: "published", verifiedStay: true } }, { $group: { _id: "$userId", reviews: { $sum: 1 }, averageRating: { $avg: "$rating" } } }]),
  ]);
  const userMap = new Map(users.map(user => [user._id.toString(), user]));
  const profileMap = new Map(profiles.map(profile => [profile.guestUserId.toString(), profile]));
  const conversationMap = new Map(conversations.map(item => [item._id.toString(), item]));
  const reviewMap = new Map(reviews.map(item => [item._id.toString(), item]));
  const groupedGuests = new Map<string, { id: string; name: string; email: string; bookingCount: number; firstStay: Date; lastStay: Date; lastBookingAt: Date; bookingValueByCurrency: Record<string, number> }>();
  for (const item of grouped) {
    const id = String(item._id.userId);
    if (!mongoose.isValidObjectId(id)) continue;
    const user = userMap.get(id);
    const current = groupedGuests.get(id) || { id, name: user?.name || item.guestName || "Guest", email: user?.email || item.guestEmail || "", bookingCount: 0, firstStay: item.firstStay, lastStay: item.lastStay, lastBookingAt: item.lastBookingAt, bookingValueByCurrency: {} as Record<string, number> };
    current.bookingCount += item.bookingCount;
    current.firstStay = new Date(Math.min(new Date(current.firstStay).getTime(), new Date(item.firstStay).getTime()));
    current.lastStay = new Date(Math.max(new Date(current.lastStay).getTime(), new Date(item.lastStay).getTime()));
    if (new Date(item.lastBookingAt) > new Date(current.lastBookingAt)) current.lastBookingAt = item.lastBookingAt;
    current.bookingValueByCurrency[String(item._id.currency)] = item.bookingValue;
    groupedGuests.set(id, current);
  }
  const data = [...groupedGuests.values()].map(guest => {
    const profile = profileMap.get(guest.id);
    const conversation = conversationMap.get(guest.id);
    const review = reviewMap.get(guest.id);
    return { ...guest, label: profile?.label || (guest.bookingCount >= 2 ? "repeat" : "standard"), internalNotes: profile?.internalNotes || [], preferences: profile?.preferences ?? { bedType: "any", floor: "any", arrivalNotes: "" }, marketingConsent: profile?.marketingConsent ?? false, marketingConsentAt: profile?.marketingConsentAt ?? null, conversationCount: conversation?.conversations || 0, lastMessageAt: conversation?.lastMessageAt || null, reviewCount: review?.reviews || 0, averageRating: review?.averageRating ?? null };
  }).filter(guest => !search || guest.name.toLowerCase().includes(search) || guest.email.toLowerCase().includes(search))
    .sort((a, b) => new Date(b.lastBookingAt).getTime() - new Date(a.lastBookingAt).getTime()).slice(0, 100);
  return NextResponse.json({ data, meta: { count: data.length, historyWindowDays: 730 } }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.guestUserId !== "string" || !mongoose.isValidObjectId(body.guestUserId)) return fail("A valid guest reference is required.", 422);
  const label = body.label === undefined ? undefined : body.label;
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if ((label !== undefined && !["standard", "repeat", "vip"].includes(String(label))) || (body.note !== undefined && (typeof body.note !== "string" || note.length < 2 || note.length > 500)) || (label === undefined && !note)) {
    return fail("Provide a valid guest label or an internal note between 2 and 500 characters.", 422);
  }
  const hasBooking = await Booking.exists({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, userId: body.guestUserId });
  if (!hasBooking) return fail("This guest has no booking history at the selected property.", 404);
  const guestUserId = new mongoose.Types.ObjectId(body.guestUserId);
  const update = {
    $set: { updatedBy: new mongoose.Types.ObjectId(auth.session.user.id), ...(label !== undefined ? { label } : {}) },
    $setOnInsert: { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, guestUserId },
    ...(note ? { $push: { internalNotes: { $each: [{ body: note, createdBy: new mongoose.Types.ObjectId(auth.session.user.id), createdAt: new Date() }], $slice: -20 } } } : {}),
  };
  const profile = await GuestCRMProfile.findOneAndUpdate({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, guestUserId }, update, { new: true, upsert: true, runValidators: true });
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: new mongoose.Types.ObjectId(auth.session.user.id), action: "guest.crm_profile.updated", resourceType: "guest_crm_profile", resourceId: profile._id.toString(), outcome: "success", metadata: { guestUserId: body.guestUserId, label: label ?? null, noteAdded: Boolean(note) } });
  return NextResponse.json({ data: profile }, { headers: { "Cache-Control": "private, no-store" } });
}
