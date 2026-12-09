import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, isValidDateOnly } from "@/lib/inputValidation";
import { getZonedDayBounds } from "@/lib/propertyTime";
import Property from "@/models/Property";
import dbConnect from "@/lib/dbConnect";
import FinancialEntry, { FINANCIAL_ENTRY_TYPES, type FinancialEntryType } from "@/models/FinancialEntry";
import { toMinorUnits } from "@/lib/money";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
function shiftDateOnly(value: string, days: number) {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function access(context: Context, permission: "finance:manage") {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const result = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission });
  if (!result.ok) return { response: fail("You do not have access to this property's financial records.", result.reason === "tenant_not_found" || result.reason === "property_not_found" ? 404 : 403) } as const;
  await dbConnect();
  return { session, result } as const;
}

export async function GET(_request: Request, context: Context) {
  const auth = await access(context, "finance:manage");
  if ("response" in auth) return auth.response;
  const { result } = auth;
  const url = new URL(_request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const entryType = url.searchParams.get("entryType") ?? "";
  const currency = (url.searchParams.get("currency") ?? "").toUpperCase();
  const page = Math.max(1, Math.min(1000, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get("limit") ?? "50", 10) || 50));
  if ((from && !isValidDateOnly(from)) || (to && !isValidDateOnly(to))) return fail("Use valid YYYY-MM-DD dates for the financial period.", 422);
  if (entryType && !FINANCIAL_ENTRY_TYPES.includes(entryType as FinancialEntryType)) return fail("Choose a supported financial entry type.", 422);
  if (currency && !/^[A-Z]{3}$/.test(currency)) return fail("Currency filter must be a three-letter ISO code.", 422);
  const property = await Property.findOne({ _id: result.propertyId, tenantId: result.tenantId }).select("timezone").lean();
  const timeZone = property?.timezone || "UTC";
  const todayInProperty = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const effectiveFrom = from || (to ? shiftDateOnly(to, -366) : "");
  const effectiveTo = to || (from ? todayInProperty : "");
  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) return fail("The end date must not be before the start date.", 422);
  if (effectiveFrom && effectiveTo && (new Date(effectiveTo + "T00:00:00.000Z").getTime() - new Date(effectiveFrom + "T00:00:00.000Z").getTime()) / 86_400_000 > 366) return fail("Financial period filters are limited to 367 calendar days.", 422);
  const filter: Record<string, unknown> = { tenantId: result.tenantId, propertyId: result.propertyId };
  if (entryType) filter.entryType = entryType;
  if (currency) filter.currency = currency;
  if (from || to) {
    const occurredAt: { $gte?: Date; $lt?: Date } = {};
    if (effectiveFrom) occurredAt.$gte = getZonedDayBounds(effectiveFrom, timeZone).start;
    if (effectiveTo) occurredAt.$lt = getZonedDayBounds(effectiveTo, timeZone).end;
    filter.occurredAt = occurredAt;
  }
  if (url.searchParams.get("format") === "csv") {
    const csvCount = await FinancialEntry.countDocuments(filter);
    if (csvCount > 5000) return fail("CSV export is limited to 5,000 filtered entries. Narrow the date range or filters.", 413);
    const rows = await FinancialEntry.find(filter).sort({ occurredAt: -1, _id: -1 }).limit(5000).lean();
    const cell = (value: unknown) => {
      let raw = value instanceof Date ? value.toISOString() : String(value ?? "");
      if (typeof value !== "number" && (raw.startsWith("=") || raw.startsWith("+") || raw.startsWith("-") || raw.startsWith("@"))) raw = String.fromCharCode(39) + raw;
      return '"' + raw.replace(/"/g, '""') + '"';
    };
    const header = ["Date", "Type", "Category", "Description", "Amount", "Currency", "Payment method", "Reference", "Created by"];
    const csv = [header, ...rows.map(row => [row.occurredAt, row.entryType, row.category, row.description, row.amount, row.currency, row.paymentMethod, row.reference, row.createdBy])].map(row => row.map(cell).join(",")).join("\r\n");
    return new NextResponse("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="zain-serenity-finance.csv"', "Cache-Control": "private, no-store" } });
  }
  const [entries, totals, total] = await Promise.all([
    FinancialEntry.find(filter)
      .select("entryType category description amount currency paymentMethod reference occurredAt createdBy createdAt")
      .sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    FinancialEntry.aggregate([
      { $match: filter },
      { $group: { _id: { currency: "$currency", entryType: "$entryType" }, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $sort: { "_id.currency": 1, "_id.entryType": 1 } },
    ]),
    FinancialEntry.countDocuments(filter),
  ]);
  return NextResponse.json({ data: { entries, totals, pagination: { page, limit, total, pages: Math.ceil(total / limit) }, filters: { from: effectiveFrom || null, to: effectiveTo || null, entryType, currency, timeZone } } }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: Context) {
  const auth = await access(context, "finance:manage");
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const entryType = body.entryType as FinancialEntryType;
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const amount = typeof body.amount === "number" ? body.amount : Number.NaN;
  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
  const occurredAt = body.occurredAt ? new Date(String(body.occurredAt)) : new Date();
  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.trim().slice(0, 40) : undefined;
  const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : undefined;
  let amountIsPrecise = false;
  try { amountIsPrecise = toMinorUnits(amount, currency) > 0; } catch { amountIsPrecise = false; }
  if (!FINANCIAL_ENTRY_TYPES.includes(entryType) || category.length < 2 || category.length > 60 || description.length < 2 || description.length > 500 ||
      !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000 || !/^[A-Z]{3}$/.test(currency) || !amountIsPrecise ||
      !Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 86_400_000 ||
      idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return fail("Provide a valid entry type, category, description, positive amount, currency, date and Idempotency-Key header.", 422);
  }
  try {
    const entry = await FinancialEntry.create({
      tenantId: auth.result.tenantId, propertyId: auth.result.propertyId, entryType, category, description,
      amount, currency, occurredAt, idempotencyKey, paymentMethod, reference,
      createdBy: new mongoose.Types.ObjectId(auth.session.user.id),
    });
    await writeAuditLog({ tenantId: auth.result.tenantId, propertyId: auth.result.propertyId, actorUserId: new mongoose.Types.ObjectId(auth.session.user.id), action: "finance.entry.created", resourceType: "financial_entry", resourceId: entry._id.toString(), outcome: "success", metadata: { entryType, amount, currency, category } });
    return NextResponse.json({ data: entry }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return fail("This financial entry was already recorded.", 409);
    console.error("Financial entry creation failed", error);
    return fail("Unable to record this financial entry.", 500);
  }
}
