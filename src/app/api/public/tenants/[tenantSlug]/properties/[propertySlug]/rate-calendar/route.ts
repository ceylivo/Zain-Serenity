import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isValidDateOnly, parseDateOnly } from "@/lib/inputValidation";
import { fromMinorUnits, percentageOfMinorUnits, toMinorUnits } from "@/lib/money";
import dbConnect from "@/lib/dbConnect";
import RatePlan from "@/models/RatePlan";
import RateCalendarOverride from "@/models/RateCalendarOverride";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

function dateKeys(start: string, end: string): string[] {
  const days: string[] = [];
  const cursor = parseDateOnly(start);
  const last = parseDateOnly(end);
  while (cursor.getTime() < last.getTime()) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export async function GET(request: Request, context: Context) {
  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) return fail("PROPERTY_NOT_FOUND", "This property is not available.", 404);
  const url = new URL(request.url);
  const ratePlanId = url.searchParams.get("ratePlanId") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!mongoose.isValidObjectId(ratePlanId) || !isValidDateOnly(from) || !isValidDateOnly(to) || from >= to ||
      (parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86_400_000 > 90) {
    return fail("INVALID_RATE_CALENDAR_QUERY", "Provide a rate plan and valid stay date range of up to 90 nights.", 422);
  }
  await dbConnect();
  const ratePlan = await RatePlan.findOne({ _id: new mongoose.Types.ObjectId(ratePlanId), tenantId: property.tenantId, propertyId: property.propertyId, isActive: true })
    .select("currency nightlyRate taxRatePercent").lean();
  if (!ratePlan) return fail("RATE_PLAN_NOT_FOUND", "Rate plan is not available.", 404);
  let baseNightlyMinor: number;
  try { baseNightlyMinor = toMinorUnits(ratePlan.nightlyRate, ratePlan.currency); }
  catch { return fail("RATE_PLAN_INVALID", "Rate plan pricing is unavailable.", 422); }
  const dates = dateKeys(from, to);
  const overrides = await RateCalendarOverride.find({
    tenantId: property.tenantId, propertyId: property.propertyId,
    ratePlanId: new mongoose.Types.ObjectId(ratePlanId), date: { $in: dates },
  }).select("date nightlyRateMinor currency").lean();
  const byDate = new Map(overrides.map(item => [item.date, item]));
  const nightlyRates = dates.map(date => {
    const override = byDate.get(date);
    const amountMinor = override && override.currency === ratePlan.currency ? override.nightlyRateMinor : baseNightlyMinor;
    return { date, amount: fromMinorUnits(amountMinor, ratePlan.currency), isOverride: Boolean(override) };
  });
  const subtotalMinor = nightlyRates.reduce((sum, item) => sum + toMinorUnits(item.amount, ratePlan.currency), 0);
  const taxesMinor = percentageOfMinorUnits(subtotalMinor, ratePlan.taxRatePercent);
  const totalMinor = subtotalMinor + taxesMinor;
  return NextResponse.json({
    data: { ratePlanId, from, to, currency: ratePlan.currency, taxRatePercent: ratePlan.taxRatePercent, nightlyRates, subtotal: fromMinorUnits(subtotalMinor, ratePlan.currency), taxes: fromMinorUnits(taxesMinor, ratePlan.currency), total: fromMinorUnits(totalMinor, ratePlan.currency) },
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}
