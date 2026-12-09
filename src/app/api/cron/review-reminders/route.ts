import { NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import PropertyReview from "@/models/PropertyReview";
import Notification from "@/models/Notification";
import Property from "@/models/Property";
import Tenant from "@/models/Tenant";

export const runtime = "nodejs";
export const maxDuration = 30;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !authorization.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "A valid scheduler credential is required." } }, { status: 401 });
  await dbConnect();
  const now = new Date();
  const reminderCutoff = new Date(now.getTime() - 24 * 60 * 60_000);
  const expiry = new Date(now.getTime() - 8 * 24 * 60 * 60_000);
  const bookings = await Booking.find({
    status: "checked_out",
    bookingSource: "online",
    checkOut: { $gte: expiry, $lte: reminderCutoff },
    tenantId: { $exists: true },
    propertyId: { $exists: true },
  }).select("_id tenantId propertyId userId").sort({ checkOut: 1 }).limit(1000).lean();
  const eligible = bookings.filter(booking => mongoose.isValidObjectId(booking.userId));
  const existingReviews = await PropertyReview.find({ bookingId: { $in: eligible.map(item => item._id) } }).select("bookingId").lean();
  const reviewed = new Set(existingReviews.map(review => review.bookingId.toString()));
  const candidates = eligible.filter(booking => !reviewed.has(booking._id.toString()));
  if (!candidates.length) return NextResponse.json({ data: { scanned: bookings.length, eligible: 0, created: 0 } }, { headers: { "Cache-Control": "no-store" } });
  const [properties, tenants] = await Promise.all([
    Property.find({ _id: { $in: [...new Set(candidates.map(item => item.propertyId?.toString()).filter(Boolean))] } }).select("_id tenantId slug").lean(),
    Tenant.find({ _id: { $in: [...new Set(candidates.map(item => item.tenantId?.toString()).filter(Boolean))] } }).select("_id slug").lean(),
  ]);
  const propertyMap = new Map(properties.map(property => [property._id.toString(), property]));
  const tenantMap = new Map(tenants.map(tenant => [tenant._id.toString(), tenant]));
  const eligibleCandidates = candidates.filter(booking => propertyMap.has(booking.propertyId!.toString()) && tenantMap.has(booking.tenantId!.toString()));
  if (!eligibleCandidates.length) return NextResponse.json({ data: { scanned: bookings.length, eligible: 0, created: 0 } }, { headers: { "Cache-Control": "no-store" } });
  const operations = eligibleCandidates.map(booking => ({
    updateOne: {
      filter: { tenantId: booking.tenantId, propertyId: booking.propertyId, recipientUserId: new mongoose.Types.ObjectId(booking.userId), dedupeKey: `review-reminder:${booking._id.toString()}` },
      update: { $setOnInsert: {
        tenantId: booking.tenantId, propertyId: booking.propertyId,
        recipientUserId: new mongoose.Types.ObjectId(booking.userId),
        type: "review_reminder", title: "How was your stay?",
        body: "Share a verified review to help future guests choose their stay.",
        href: `/properties/${encodeURIComponent(tenantMap.get(booking.tenantId!.toString())!.slug)}/${encodeURIComponent(propertyMap.get(booking.propertyId!.toString())!.slug)}#reviews`,
        dedupeKey: `review-reminder:${booking._id.toString()}`,
        createdAt: now,
      } },
      upsert: true,
    },
  }));
  const result = await Notification.bulkWrite(operations, { ordered: false });
  return NextResponse.json({
    data: { scanned: bookings.length, eligible: eligibleCandidates.length, created: result.upsertedCount ?? 0 },
  }, { headers: { "Cache-Control": "no-store" } });
}
