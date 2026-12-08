import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import { writeAuditLog } from "@/lib/writeAuditLog";
import dbConnect from "@/lib/dbConnect";
import PropertyGuide from "@/models/PropertyGuide";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const text = (value: unknown, max: number) => value === undefined || value === null ? "" : readString(value, { max });
function parseRows(value: unknown, fields: Record<string, number>, requiredKey: string) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) return null;
  const output: Record<string, string>[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const row: Record<string, string> = {};
    for (const [key, max] of Object.entries(fields)) {
      const parsed = text(item[key], max);
      if (parsed === null) return null;
      row[key] = parsed;
    }
    if (!row[requiredKey]) return null;
    output.push(row);
  }
  return output;
}
async function access(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const resolved = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "property:update" });
  if (!resolved.ok) return { response: fail("Property guide management access is required.", resolved.reason === "tenant_not_found" || resolved.reason === "property_not_found" ? 404 : 403) } as const;
  if (!resolved.propertyId) return { response: fail("A property context is required.", 400) } as const;
  return { userId: session.user.id, resolved } as const;
}
export async function GET(_request: Request, context: Context) {
  const auth = await access(context);
  if ("response" in auth) return auth.response;
  await dbConnect();
  const data = await PropertyGuide.findOne({ tenantId: auth.resolved.tenantId, propertyId: auth.resolved.propertyId }).lean();
  return NextResponse.json({ data: data ?? { wifi: { networkName: "", password: "", instructions: "" }, arrivalInstructions: "", houseRules: "", checkoutInstructions: "", emergencyContact: { label: "", phone: "" }, facilities: [], localRecommendations: [] } }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function PUT(request: Request, context: Context) {
  const auth = await access(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || !isRecord(body.wifi) || !isRecord(body.emergencyContact)) return fail("Provide a valid property guide.", 422);
  const networkName = text(body.wifi.networkName, 80);
  const password = text(body.wifi.password, 120);
  const wifiInstructions = text(body.wifi.instructions, 300);
  const arrivalInstructions = text(body.arrivalInstructions, 2000);
  const houseRules = text(body.houseRules, 3000);
  const checkoutInstructions = text(body.checkoutInstructions, 2000);
  const emergencyLabel = text(body.emergencyContact.label, 80);
  const emergencyPhone = text(body.emergencyContact.phone, 40);
  const facilities = parseRows(body.facilities, { name: 80, hours: 80, details: 300 }, "name");
  const localRecommendations = parseRows(body.localRecommendations, { name: 100, category: 60, location: 160, description: 500 }, "name");
  if ([networkName, password, wifiInstructions, arrivalInstructions, houseRules, checkoutInstructions, emergencyLabel, emergencyPhone].some(value => value === null) || facilities === null || localRecommendations === null) {
    return fail("One or more guide fields exceed their limits or contain invalid values. Lists are limited to 20 entries.", 422);
  }
  if (Boolean(networkName) !== Boolean(password)) return fail("Enter both the Wi-Fi network name and password, or leave both blank.", 422);
  await dbConnect();
  const data = await PropertyGuide.findOneAndUpdate(
    { tenantId: auth.resolved.tenantId, propertyId: auth.resolved.propertyId },
    { $set: {
      wifi: { networkName, password, instructions: wifiInstructions },
      arrivalInstructions, houseRules, checkoutInstructions,
      emergencyContact: { label: emergencyLabel, phone: emergencyPhone },
      facilities, localRecommendations,
    }, $setOnInsert: { tenantId: auth.resolved.tenantId, propertyId: auth.resolved.propertyId } },
    { new: true, upsert: true, runValidators: true },
  ).lean();
  await writeAuditLog({
    tenantId: auth.resolved.tenantId, propertyId: auth.resolved.propertyId,
    actorUserId: new mongoose.Types.ObjectId(auth.userId),
    action: "property.guide.updated", resourceType: "property", resourceId: auth.resolved.propertyId.toString(),
    outcome: "success", metadata: { facilityCount: facilities.length, recommendationCount: localRecommendations.length, wifiConfigured: Boolean(networkName) },
  });
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
