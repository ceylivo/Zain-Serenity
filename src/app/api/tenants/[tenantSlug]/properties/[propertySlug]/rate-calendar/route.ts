import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isValidDateOnly, parseDateOnly, readString } from "@/lib/inputValidation";
import { toMinorUnits, fromMinorUnits } from "@/lib/money";
import dbConnect from "@/lib/dbConnect";
import RatePlan from "@/models/RatePlan";
import RateCalendarOverride from "@/models/RateCalendarOverride";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

function dateKeys(start: string, end: string): string[] {
  const days: string[] = [];
  const cursor = parseDateOnly(start);
  const last = parseDateOnly(end);
  while (cursor.getTime() <= last.getTime()) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export async function GET(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:read" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Inventory read access is required.", 403);
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const ratePlanId = url.searchParams.get("ratePlanId") ?? "";
  if (!isValidDateOnly(from) || !isValidDateOnly(to) || from > to || (parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86_400_000 > 180) {
    return fail("INVALID_RANGE", "Choose a valid date range of at most 181 days.", 422);
  }
  if (ratePlanId && !mongoose.isValidObjectId(ratePlanId)) return fail("INVALID_RATE_PLAN", "A valid rate plan is required.", 422);
  await dbConnect();
  const filter: Record<string, unknown> = { tenantId: access.tenantId, propertyId: access.propertyId, date: { $gte: from, $lte: to } };
  if (ratePlanId) filter.ratePlanId = new mongoose.Types.ObjectId(ratePlanId);
  const items = await RateCalendarOverride.find(filter).sort({ date: 1, ratePlanId: 1 }).limit(5000).lean();
  return NextResponse.json({ data: items.map(item => ({
    id: item._id.toString(), ratePlanId: item.ratePlanId.toString(), roomTypeId: item.roomTypeId.toString(),
    date: item.date, nightlyRate: fromMinorUnits(item.nightlyRateMinor, item.currency), currency: item.currency, reason: item.reason,
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Rate calendar management access denied.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const data = body as Record<string, unknown>;
  const ratePlanId = readString(data.ratePlanId, { min: 24, max: 24 });
  const from = readString(data.from, { min: 10, max: 10 });
  const to = readString(data.to, { min: 10, max: 10 });
  const reason = readString(data.reason, { min: 3, max: 300 });
  const nightlyRate = typeof data.nightlyRate === "number" || typeof data.nightlyRate === "string" ? String(data.nightlyRate) : "";
  if (!ratePlanId || !mongoose.isValidObjectId(ratePlanId) || !from || !to || !isValidDateOnly(from) || !isValidDateOnly(to) || from > to || !reason) {
    return fail("VALIDATION_ERROR", "Provide a rate plan, valid date range and reason.", 422);
  }
  const dates = dateKeys(from, to);
  if (dates.length > 90) return fail("DATE_RANGE_TOO_LARGE", "Bulk rate changes are limited to 90 nights per operation.", 422);
  await dbConnect();
  const ratePlan = await RatePlan.findOne({ _id: new mongoose.Types.ObjectId(ratePlanId), tenantId: access.tenantId, propertyId: access.propertyId, isActive: true }).select("_id roomTypeId currency").lean();
  if (!ratePlan) return fail("RATE_PLAN_NOT_FOUND", "Active rate plan was not found in this property.", 404);
  let nightlyRateMinor: number;
  try {
    nightlyRateMinor = toMinorUnits(nightlyRate, ratePlan.currency);
    if (nightlyRateMinor < 0) throw new RangeError("Rate cannot be negative.");
  } catch { return fail("INVALID_RATE", `Enter a valid non-negative amount using ${ratePlan.currency} precision.`, 422); }

  const actorUserId = new mongoose.Types.ObjectId(session.user.id);
  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => {
      const operations = dates.map(date => ({
        updateOne: {
          filter: { tenantId: access.tenantId, propertyId: access.propertyId, ratePlanId: ratePlan._id, date },
          update: {
            $set: { nightlyRateMinor, currency: ratePlan.currency, reason, updatedBy: actorUserId },
            $setOnInsert: { tenantId: access.tenantId, propertyId: access.propertyId, roomTypeId: ratePlan.roomTypeId, ratePlanId: ratePlan._id, date, createdBy: actorUserId },
          },
          upsert: true,
        },
      }));
      await RateCalendarOverride.bulkWrite(operations, { session: dbSession, ordered: true });
      await writeAuditLog({
        tenantId: access.tenantId, propertyId: access.propertyId, actorUserId,
        action: "inventory.rate_calendar.bulk_updated", resourceType: "rate_calendar",
        resourceId: ratePlan._id.toString(), outcome: "success",
        metadata: { ratePlanId, from, to, nights: dates.length, nightlyRateMinor, currency: ratePlan.currency, reason },
      }, { session: dbSession, required: true });
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    console.error("Rate calendar bulk update failed", error);
    return fail("RATE_CALENDAR_UPDATE_FAILED", "The bulk rate update could not be saved.", 500);
  } finally { await dbSession.endSession(); }
  return NextResponse.json({ data: { ratePlanId, from, to, nightsUpdated: dates.length, nightlyRate: fromMinorUnits(nightlyRateMinor, ratePlan.currency), currency: ratePlan.currency } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Rate calendar management access denied.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const data = body as Record<string, unknown>;
  const ratePlanId = readString(data.ratePlanId, { min: 24, max: 24 });
  const from = readString(data.from, { min: 10, max: 10 });
  const to = readString(data.to, { min: 10, max: 10 });
  if (!ratePlanId || !mongoose.isValidObjectId(ratePlanId) || !from || !to || !isValidDateOnly(from) || !isValidDateOnly(to) || from > to) return fail("VALIDATION_ERROR", "Provide a rate plan and valid date range.", 422);
  const dates = dateKeys(from, to);
  if (dates.length > 90) return fail("DATE_RANGE_TOO_LARGE", "Rate calendar reset is limited to 90 nights.", 422);
  await dbConnect();
  const ratePlan = await RatePlan.findOne({ _id: new mongoose.Types.ObjectId(ratePlanId), tenantId: access.tenantId, propertyId: access.propertyId }).select("_id").lean();
  if (!ratePlan) return fail("RATE_PLAN_NOT_FOUND", "Rate plan was not found in this property.", 404);
  const dbSession = await mongoose.startSession();
  let deletedCount = 0;
  try {
    await dbSession.withTransaction(async () => {
      const result = await RateCalendarOverride.deleteMany({
        tenantId: access.tenantId, propertyId: access.propertyId, ratePlanId: ratePlan._id, date: { $in: dates },
      }, { session: dbSession });
      deletedCount = result.deletedCount ?? 0;
      await writeAuditLog({
        tenantId: access.tenantId, propertyId: access.propertyId, actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "inventory.rate_calendar.overrides_removed", resourceType: "rate_calendar",
        resourceId: ratePlan._id.toString(), outcome: "success",
        metadata: { ratePlanId, from, to, deletedCount },
      }, { session: dbSession, required: true });
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    console.error("Rate calendar override removal failed", error);
    return fail("RATE_CALENDAR_DELETE_FAILED", "The rate calendar override could not be removed.", 500);
  } finally { await dbSession.endSession(); }
  return NextResponse.json({ data: { deletedCount, ratePlanId, from, to } }, { headers: { "Cache-Control": "private, no-store" } });
}
