import { NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Property from "@/models/Property";
import Tenant from "@/models/Tenant";
import Notification from "@/models/Notification";

export const runtime = "nodejs";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !supplied) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "A valid scheduler credential is required." } }, { status: 401 });
  await dbConnect();
  const now = new Date();
  const arrivalFrom = new Date(now.getTime() + 23 * 60 * 60_000);
  const arrivalTo = new Date(now.getTime() + 24 * 60 * 60_000);
  const checkoutTo = new Date(now.getTime() + 3 * 60 * 60_000);
  const [arrivals, departures] = await Promise.all([
    Booking.find({ bookingSource: "online", status: { $in: ["pending", "confirmed"] }, checkIn: { $gte: arrivalFrom, $lt: arrivalTo } }).select("_id tenantId propertyId userId checkIn checkOut").limit(2000).lean(),
    Booking.find({ bookingSource: "online", status: "checked_in", checkOut: { $gt: now, $lte: checkoutTo } }).select("_id tenantId propertyId userId checkIn checkOut").limit(2000).lean(),
  ]);
  const candidates = [...arrivals.map(item => ({ ...item, reminderType: "stay_arrival_reminder" as const, dedupeKey: `stay-arrival:${item._id.toString()}` })), ...departures.map(item => ({ ...item, reminderType: "stay_checkout_reminder" as const, dedupeKey: `stay-checkout:${item._id.toString()}` }))];
  const eligible = candidates.filter((item): item is (typeof candidates)[number] & { tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId } =>
    mongoose.isValidObjectId(item.userId) && Boolean(item.tenantId && item.propertyId)
  );
  const propertyIds = [...new Set(eligible.map(item => item.propertyId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const tenantIds = [...new Set(eligible.map(item => item.tenantId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const [properties, tenants] = await Promise.all([
    Property.find({ _id: { $in: propertyIds } }).select("_id tenantId slug name").lean(),
    Tenant.find({ _id: { $in: tenantIds } }).select("_id slug").lean(),
  ]);
  const propertyMap = new Map(properties.map(item => [item._id.toString(), item]));
  const tenantMap = new Map(tenants.map(item => [item._id.toString(), item]));
  const operations = eligible.flatMap(item => {
    const property = propertyMap.get(item.propertyId.toString());
    const tenant = tenantMap.get(item.tenantId.toString());
    if (!property || !tenant || property.tenantId.toString() !== item.tenantId.toString()) return [];
    const arrival = item.reminderType === "stay_arrival_reminder";
    return [{
      updateOne: {
        filter: { tenantId: item.tenantId, propertyId: item.propertyId, recipientUserId: new mongoose.Types.ObjectId(item.userId), dedupeKey: item.dedupeKey },
        update: { $setOnInsert: {
          tenantId: item.tenantId, propertyId: item.propertyId, recipientUserId: new mongoose.Types.ObjectId(item.userId),
          type: item.reminderType,
          title: arrival ? "Your stay is coming up" : "Checkout is approaching",
          body: arrival ? "Your arrival is expected tomorrow. Review your Stay Passport and property details." : "Your checkout is approaching. Review the property's departure instructions.",
          href: `/my-bookings/${item._id.toString()}/passport`,
          dedupeKey: item.dedupeKey, readAt: null, createdAt: now,
        } },
        upsert: true,
      },
    }];
  });
  if (operations.length) await Notification.bulkWrite(operations, { ordered: false });
  return NextResponse.json({ data: { arrivalCandidates: arrivals.length, checkoutCandidates: departures.length, notificationsUpserted: operations.length } }, { headers: { "Cache-Control": "no-store" } });
}
