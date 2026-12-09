import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import PlatformSupportGrant from "@/models/PlatformSupportGrant";
import AuditLog from "@/models/AuditLog";

export async function PATCH(request: Request, context: { params: Promise<{ grantId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-support-revoke:" + session.user.id, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Support grant rate limit reached." }, { status: 429 });
  const { grantId } = await context.params;
  if (!mongoose.isValidObjectId(grantId)) return NextResponse.json({ error: "Invalid support grant identifier." }, { status: 400 });
  await dbConnect();
  const grant = await PlatformSupportGrant.findOneAndUpdate(
    { _id: grantId, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date(), revokedByUserId: new mongoose.Types.ObjectId(session.user.id), revocationReason: "owner_revoked" } },
    { new: true },
  ).select("tenantId grantedToUserId expiresAt revokedAt").lean();
  if (!grant) return NextResponse.json({ error: "Active support grant not found." }, { status: 404 });
  await AuditLog.create({
    actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: grant.tenantId,
    action: "platform.support_access.revoked", resourceType: "platform_support_grant",
    resourceId: grantId, outcome: "success", metadata: { grantedToUserId: grant.grantedToUserId.toString() },
  });
  return NextResponse.json({ data: { id: grantId, revokedAt: grant.revokedAt } }, { headers: { "Cache-Control": "no-store" } });
}
