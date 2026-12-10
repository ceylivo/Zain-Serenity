import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import Property from "@/models/Property";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

async function ownerAccess(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, permission: "property:update" });
  if (!access.ok) return { response: fail("Tenant access denied.", access.reason === "tenant_not_found" ? 404 : 403) } as const;
  if (access.role !== "tenant_owner") return { response: fail("Only the workspace owner can change tax invoice identity.", 403) } as const;
  await dbConnect();
  const limited = await rateLimit("property-invoice-profile:" + session.user.id, 30, 60_000);
  if (!limited.ok) return { response: fail("Invoice profile rate limit reached.", 429) } as const;
  const property = await Property.findOne({ tenantId: access.tenantId, slug: propertySlug, status: "active" }).select("_id name slug invoiceProfile").lean();
  if (!property) return { response: fail("Property not found.", 404) } as const;
  return { userId: new mongoose.Types.ObjectId(session.user.id), tenantId: access.tenantId, property } as const;
}

export async function GET(_request: Request, context: Context) {
  const auth = await ownerAccess(context);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ data: auth.property.invoiceProfile ?? { invoicePrefix: "ZS" } }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: Context) {
  const auth = await ownerAccess(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const allowedFields = new Set(["legalName", "taxRegistrationLabel", "taxRegistrationNumber", "taxJurisdiction", "invoicePrefix", "footerNote"]);
  if (Object.keys(body).some(key => !allowedFields.has(key))) return fail("The request contains unsupported invoice profile fields.", 422);
  const fieldLimits: Record<string, number> = { legalName: 160, taxRegistrationLabel: 60, taxRegistrationNumber: 80, taxJurisdiction: 100, invoicePrefix: 12, footerNote: 500 };
  if (Object.keys(fieldLimits).some(key => body[key] !== undefined && typeof body[key] !== "string")) return fail("Invoice profile fields must be text values.", 422);
  if (Object.entries(fieldLimits).some(([key, max]) => typeof body[key] === "string" && (body[key] as string).trim().length > max)) return fail("One or more invoice profile fields exceed their allowed length.", 422);
  const legalName = readString(body.legalName, { max: 160 }) ?? "";
  const taxRegistrationLabel = readString(body.taxRegistrationLabel, { max: 60 }) ?? "";
  const taxRegistrationNumber = readString(body.taxRegistrationNumber, { max: 80 }) ?? "";
  const taxJurisdiction = readString(body.taxJurisdiction, { max: 100 }) ?? "";
  const invoicePrefix = (readString(body.invoicePrefix, { max: 12 }) || "ZS").toUpperCase();
  const footerNote = readString(body.footerNote, { max: 500 }) ?? "";
  if (!/^[A-Z0-9-]{2,12}$/.test(invoicePrefix)) return fail("Invoice prefix must contain 2–12 letters, numbers or hyphens.", 422);
  if (Boolean(taxRegistrationLabel) !== Boolean(taxRegistrationNumber)) return fail("Provide both the tax registration label and number, or leave both blank.", 422);
  const invoiceProfile = {
    legalName: legalName || undefined,
    taxRegistrationLabel: taxRegistrationLabel || undefined,
    taxRegistrationNumber: taxRegistrationNumber || undefined,
    taxJurisdiction: taxJurisdiction || undefined,
    invoicePrefix,
    footerNote: footerNote || undefined,
  };
  const property = await Property.findOneAndUpdate(
    { _id: auth.property._id, tenantId: auth.tenantId },
    { $set: { invoiceProfile } },
    { new: true, runValidators: true },
  ).select("invoiceProfile").lean();
  if (!property) return fail("Property not found.", 404);
  await writeAuditLog({
    actorUserId: auth.userId, tenantId: auth.tenantId, propertyId: auth.property._id,
    action: "property.invoice_profile.updated", resourceType: "property_invoice_profile",
    resourceId: auth.property._id.toString(), outcome: "success",
    metadata: { configuredFields: Object.entries(invoiceProfile).filter(([, value]) => Boolean(value)).map(([key]) => key) },
  });
  return NextResponse.json({ data: property.invoiceProfile }, { headers: { "Cache-Control": "no-store" } });
}
