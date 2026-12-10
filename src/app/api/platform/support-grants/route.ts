import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import User from "@/models/User";
import PlatformSupportGrant from "@/models/PlatformSupportGrant";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

async function owner() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  if (!canManagePlatform(session.user)) return { response: fail("Platform owner permission required.", 403) } as const;
  const limited = await rateLimit("platform-support-grants:" + session.user.id, 30, 60_000);
  if (!limited.ok) return { response: fail("Support grant rate limit reached.", 429) } as const;
  await dbConnect();
  return { userId: new mongoose.Types.ObjectId(session.user.id) } as const;
}

export async function GET() {
  const auth = await owner();
  if ("response" in auth) return auth.response;
  const grants = await PlatformSupportGrant.find().sort({ createdAt: -1 }).limit(100)
    .populate("tenantId", "name slug")
    .populate("grantedToUserId", "name email platformRole")
    .populate("grantedByUserId", "name email")
    .lean();
  return NextResponse.json({ data: grants }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await owner();
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
  const grantedToUserId = typeof body.grantedToUserId === "string" ? body.grantedToUserId : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const durationMinutes = Number(body.durationMinutes);
  if (!mongoose.isValidObjectId(tenantId) || !mongoose.isValidObjectId(grantedToUserId)) return fail("Choose a valid workspace and platform maintainer.", 422);
  if (reason.length < 10 || reason.length > 500) return fail("A support reason between 10 and 500 characters is required.", 422);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) return fail("Support access must last between 15 and 240 minutes.", 422);
  const [tenant, target] = await Promise.all([
    Tenant.findById(tenantId).select("_id name slug status").lean(),
    User.findById(grantedToUserId).select("_id name email platformRole isVerified").lean(),
  ]);
  if (!tenant) return fail("Workspace not found.", 404);
  if (!target || target.platformRole !== "maintainer" || target.isVerified !== true) return fail("Support access can only be granted to a verified platform maintainer account.", 422);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + durationMinutes * 60_000);
  const dbSession = await mongoose.startSession();
  let created: { _id: mongoose.Types.ObjectId; createdAt: Date } | null = null;
  try {
    await dbSession.withTransaction(async () => {
      await PlatformSupportGrant.updateMany(
        { tenantId, grantedToUserId, revokedAt: { $exists: false }, expiresAt: { $lte: now } },
        { $set: { revokedAt: now, revocationReason: "expired" } },
        { session: dbSession },
      );
      const active = await PlatformSupportGrant.findOne({
        tenantId, grantedToUserId, revokedAt: { $exists: false }, expiresAt: { $gt: now },
      }).select("_id").session(dbSession).lean();
      if (active) throw new Error("ACTIVE_SUPPORT_GRANT");

      const [grant] = await PlatformSupportGrant.create([{
        tenantId: new mongoose.Types.ObjectId(tenantId),
        grantedToUserId: new mongoose.Types.ObjectId(grantedToUserId),
        grantedByUserId: auth.userId,
        reason,
        expiresAt,
      }], { session: dbSession });
      await AuditLog.create([{
        actorUserId: auth.userId,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        action: "platform.support_access.granted",
        resourceType: "platform_support_grant",
        resourceId: grant._id.toString(),
        outcome: "success",
        metadata: { grantedToUserId, durationMinutes, reason },
      }], { session: dbSession });
      created = { _id: grant._id, createdAt: grant.createdAt };
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    if (error instanceof Error && error.message === "ACTIVE_SUPPORT_GRANT") {
      return fail("This maintainer already has active support access for the workspace.", 409);
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return fail("This maintainer already has active support access for the workspace.", 409);
    }
    console.error("Support grant creation failed", error);
    return fail("Support access and its audit record could not be created atomically.", 503);
  } finally {
    await dbSession.endSession();
  }
  const result = created as { _id: mongoose.Types.ObjectId; createdAt: Date } | null;
  if (!result) return fail("Support grant creation returned no result.", 503);
  return NextResponse.json({
    data: {
      id: result._id.toString(),
      tenant: { name: tenant.name, slug: tenant.slug },
      grantedTo: { id: target._id.toString(), name: target.name, email: target.email },
      expiresAt,
      createdAt: result.createdAt,
    },
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
