import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import { currencyMinorUnitDigits, fromMinorUnits, toMinorUnits } from "@/lib/money";
import { getZonedDayBounds } from "@/lib/propertyTime";
import dbConnect from "@/lib/dbConnect";
import Property from "@/models/Property";
import FinancialEntry from "@/models/FinancialEntry";
import Payment from "@/models/Payment";
import CashierClose from "@/models/CashierClose";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
async function resolve(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "finance:manage" });
  if (!access.ok) return { response: fail("You do not have access to cashier closing.", access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403) } as const;
  await dbConnect();
  const property = await Property.findOne({ _id: access.propertyId, tenantId: access.tenantId }).select("timezone").lean();
  if (!property) return { response: fail("Property not found.", 404) } as const;
  return { session, access, timezone: property.timezone || "UTC" } as const;
}
export async function GET(_request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  const records = await CashierClose.find({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId }).sort({ shiftDate: -1, createdAt: -1 }).limit(40).lean();
  const data = records.map(item => ({
    ...item,
    openingFloat: fromMinorUnits(item.openingFloatMinor, item.currency),
    cashIn: fromMinorUnits(item.cashInMinor, item.currency),
    cashOut: fromMinorUnits(item.cashOutMinor, item.currency),
    expectedClosing: fromMinorUnits(item.expectedClosingMinor, item.currency),
    countedClosing: fromMinorUnits(item.countedClosingMinor, item.currency),
    variance: fromMinorUnits(item.varianceMinor, item.currency),
  }));
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const shiftDate = typeof body.shiftDate === "string" ? body.shiftDate : "";
  const shiftLabel = typeof body.shiftLabel === "string" ? body.shiftLabel.trim() : "";
  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shiftDate) || shiftLabel.length < 2 || shiftLabel.length > 60 ||
      !/^[A-Z]{3}$/.test(currency) || notes.length > 1000 || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return fail("Provide a valid date, shift label, currency, notes and Idempotency-Key header.", 422);
  }
  let openingFloatMinor: number, countedClosingMinor: number, digits: number, bounds: { start: Date; end: Date };
  try {
    digits = currencyMinorUnitDigits(currency);
    openingFloatMinor = toMinorUnits(body.openingFloat as number | string, currency);
    countedClosingMinor = toMinorUnits(body.countedClosing as number | string, currency);
    if (openingFloatMinor < 0 || countedClosingMinor < 0) return fail("Cash amounts cannot be negative.", 422);
    bounds = getZonedDayBounds(shiftDate, auth.timezone);
  } catch {
    return fail("Cash amounts, currency precision or property-local date are invalid.", 422);
  }
  if (bounds.end.getTime() <= bounds.start.getTime()) return fail("The property-local shift date is invalid.", 422);
  const [cashEntries, cashPayments] = await Promise.all([
    FinancialEntry.find({
      tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, currency,
      entryType: { $in: ["cash_in", "cash_out"] }, occurredAt: { $gte: bounds.start, $lt: bounds.end },
    }).select("entryType amount").lean(),
    Payment.find({
      tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, currency,
      method: "cash_on_arrival", status: "succeeded",
      $or: [
        { verifiedAt: { $gte: bounds.start, $lt: bounds.end } },
        { verifiedAt: { $exists: false }, updatedAt: { $gte: bounds.start, $lt: bounds.end } },
      ],
    }).select("amount").lean(),
  ]);
  let cashInMinor = 0, cashOutMinor = 0;
  try {
    for (const entry of cashEntries) {
      const amountMinor = toMinorUnits(entry.amount, currency);
      if (entry.entryType === "cash_in") cashInMinor += amountMinor;
      else cashOutMinor += amountMinor;
    }
    for (const payment of cashPayments) cashInMinor += toMinorUnits(payment.amount, currency);
  } catch {
    return fail("A cash movement has invalid currency precision. Reconcile the source entry before closing.", 409);
  }
  const expectedClosingMinor = openingFloatMinor + cashInMinor - cashOutMinor;
  const varianceMinor = countedClosingMinor - expectedClosingMinor;
  if (![openingFloatMinor, countedClosingMinor, cashInMinor, cashOutMinor, expectedClosingMinor, varianceMinor].every(Number.isSafeInteger)) {
    return fail("Cash totals exceed the supported safe calculation range.", 422);
  }
  try {
    const record = await CashierClose.create({
      tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, shiftDate, shiftLabel, currency,
      minorUnitDigits: digits, openingFloatMinor, cashInMinor, cashOutMinor, expectedClosingMinor,
      countedClosingMinor, varianceMinor, notes, idempotencyKey,
      closedBy: new mongoose.Types.ObjectId(auth.session.user.id), closedAt: new Date(),
    });
    await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: new mongoose.Types.ObjectId(auth.session.user.id), action: "finance.cashier_close.created", resourceType: "cashier_close", resourceId: record._id.toString(), outcome: "success", metadata: { shiftDate, shiftLabel, currency, varianceMinor, cashOnArrivalPayments: cashPayments.length } });
    return NextResponse.json({ data: record }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return fail("A cashier close already exists for this property, date, shift and currency.", 409);
    console.error("Cashier close failed", error);
    return fail("Unable to close this cashier shift.", 500);
  }
}
