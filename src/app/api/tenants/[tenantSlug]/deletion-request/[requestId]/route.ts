import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import Tenant from "@/models/Tenant";
import Membership from "@/models/Membership";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";
import AuditLog from "@/models/AuditLog";

export async function PATCH(_request: Request, context: { params: Promise<{ tenantSlug: string; requestId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { tenantSlug, requestId } = await context.params;
  if (!mongoose.isValidObjectId(requestId)) return NextResponse.json({ error: "Invalid deletion request identifier." }, { status: 400 });
  await dbConnect();
  const limited = await rateLimit("tenant-deletion-cancel:" + session.user.id, 10, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Request rate limit reached." }, { status: 429 });
  const tenant = await Tenant.findOne({ slug: tenantSlug }).select("_id").lean();
  if (!tenant) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const membership = await Membership.findOne({ tenantId: tenant._id, userId: new mongoose.Types.ObjectId(session.user.id), status: "active", role: "tenant_owner" }).select("_id").lean();
  if (!membership) return NextResponse.json({ error: "Only a workspace owner can cancel a deletion request." }, { status: 403 });
  const record = await TenantDeletionRequest.findOneAndUpdate(
    { _id: requestId, tenantId: tenant._id, status: "requested" },
    { $set: { status: "cancelled", cancelledAt: new Date() } },
    { new: true },
  ).select("_id status").lean();
  if (!record) return NextResponse.json({ error: "Pending deletion request not found; reviewed requests cannot be cancelled by workspace owners." }, { status: 409 });
  await AuditLog.create({ actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: tenant._id, action: "tenant.deletion_request_cancelled", resourceType: "tenant_deletion_request", resourceId: requestId, outcome: "success" });
  return NextResponse.json({ data: record }, { headers: { "Cache-Control": "no-store" } });
}
