import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import PlatformFeatureFlag from "@/models/PlatformFeatureFlag";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const fail = (code: string, message: string, status: number) =>
  NextResponse.json({ error: { code, message } }, { status });
const keyPattern = /^[a-z][a-z0-9-]{2,79}$/;

async function owner() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id) || !canManagePlatform(session.user)) return null;
  const limited = await rateLimit("platform-feature-flags:" + session.user.id, 60, 60_000);
  return limited.ok ? session : null;
}

export async function GET() {
  const session = await owner();
  if (!session) return fail("FORBIDDEN", "Platform owner access is required.", 403);
  await dbConnect();
  const flags = await PlatformFeatureFlag.find({}).sort({ key: 1 }).limit(250).lean();
  return NextResponse.json({ data: flags.map((flag) => ({
    id: flag._id.toString(), key: flag.key, description: flag.description, enabled: flag.enabled,
    rolloutPercentage: flag.rolloutPercentage, tenantAllowlist: flag.tenantAllowlist.map((id) => id.toString()),
    updatedAt: flag.updatedAt,
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const session = await owner();
  if (!session?.user?.id) return fail("FORBIDDEN", "Platform owner access is required.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const value = body as Record<string, unknown>;
  const key = typeof value.key === "string" ? value.key.trim().toLowerCase() : "";
  const description = typeof value.description === "string" ? value.description.trim() : "";
  if (!keyPattern.test(key) || description.length < 8 || description.length > 500) return fail("VALIDATION_ERROR", "Provide a valid flag key and an 8–500 character description.", 422);
  if (value.enabled !== undefined && typeof value.enabled !== "boolean") return fail("VALIDATION_ERROR", "enabled must be a boolean.", 422);
  if (value.rolloutPercentage !== undefined && (!Number.isInteger(value.rolloutPercentage) || Number(value.rolloutPercentage) < 0 || Number(value.rolloutPercentage) > 100)) return fail("VALIDATION_ERROR", "rolloutPercentage must be an integer from 0 to 100.", 422);
  const tenantAllowlist = value.tenantAllowlist === undefined ? [] : value.tenantAllowlist;
  if (!Array.isArray(tenantAllowlist) || tenantAllowlist.length > 100 || tenantAllowlist.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) return fail("VALIDATION_ERROR", "tenantAllowlist must contain at most 100 valid tenant IDs.", 422);
  await dbConnect();
  try {
    const flag = await PlatformFeatureFlag.create({
      key, description, enabled: value.enabled === true, rolloutPercentage: Number(value.rolloutPercentage ?? 0),
      tenantAllowlist: tenantAllowlist.map((id) => new mongoose.Types.ObjectId(id as string)),
      createdBy: new mongoose.Types.ObjectId(session.user.id), updatedBy: new mongoose.Types.ObjectId(session.user.id),
    });
    await writeAuditLog({ actorUserId: new mongoose.Types.ObjectId(session.user.id), action: "platform.feature_flag.created", resourceType: "platform_feature_flag", resourceId: key, outcome: "success", metadata: { enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage } });
    return NextResponse.json({ data: { key: flag.key, enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return fail("FEATURE_FLAG_EXISTS", "A feature flag with this key already exists.", 409);
    throw error;
  }
}

export async function PATCH(request: Request) {
  const session = await owner();
  if (!session?.user?.id) return fail("FORBIDDEN", "Platform owner access is required.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const value = body as Record<string, unknown>;
  const key = typeof value.key === "string" ? value.key.trim().toLowerCase() : "";
  if (!keyPattern.test(key)) return fail("VALIDATION_ERROR", "A valid feature flag key is required.", 422);
  const update: Record<string, unknown> = { updatedBy: new mongoose.Types.ObjectId(session.user.id) };
  if (typeof value.enabled === "boolean") update.enabled = value.enabled;
  else if (value.enabled !== undefined) return fail("VALIDATION_ERROR", "enabled must be a boolean.", 422);
  if (typeof value.rolloutPercentage === "number" && Number.isInteger(value.rolloutPercentage) && value.rolloutPercentage >= 0 && value.rolloutPercentage <= 100) update.rolloutPercentage = value.rolloutPercentage;
  else if (value.rolloutPercentage !== undefined) return fail("VALIDATION_ERROR", "rolloutPercentage must be an integer from 0 to 100.", 422);
  if (typeof value.description === "string" && value.description.trim().length >= 8 && value.description.trim().length <= 500) update.description = value.description.trim();
  else if (value.description !== undefined) return fail("VALIDATION_ERROR", "description must contain 8–500 characters.", 422);
  if (Array.isArray(value.tenantAllowlist) && value.tenantAllowlist.length <= 100 && value.tenantAllowlist.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))) update.tenantAllowlist = value.tenantAllowlist.map((id) => new mongoose.Types.ObjectId(id as string));
  else if (value.tenantAllowlist !== undefined) return fail("VALIDATION_ERROR", "tenantAllowlist must contain at most 100 valid tenant IDs.", 422);
  if (Object.keys(update).length === 1) return fail("VALIDATION_ERROR", "Provide at least one field to update.", 422);
  await dbConnect();
  const flag = await PlatformFeatureFlag.findOneAndUpdate({ key }, { $set: update }, { new: true, runValidators: true }).lean();
  if (!flag) return fail("NOT_FOUND", "Feature flag not found.", 404);
  await writeAuditLog({ actorUserId: new mongoose.Types.ObjectId(session.user.id), action: "platform.feature_flag.updated", resourceType: "platform_feature_flag", resourceId: key, outcome: "success", metadata: { enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage } });
  return NextResponse.json({ data: { key: flag.key, enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage } }, { headers: { "Cache-Control": "no-store" } });
}
