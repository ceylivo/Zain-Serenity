import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import Tenant from "@/models/Tenant";
import Membership from "@/models/Membership";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ tenantSlug: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { tenantSlug } = await context.params;
  await dbConnect();
  const tenant = await Tenant.findOne({ slug: tenantSlug }).select("_id").lean();
  if (!tenant) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const membership = await Membership.findOne({ tenantId: tenant._id, userId: new mongoose.Types.ObjectId(session.user.id), status: "active", role: "tenant_owner" }).select("_id").lean();
  if (!membership) return NextResponse.json({ error: "Only a workspace owner can view deletion requests." }, { status: 403 });
  const data = await TenantDeletionRequest.find({ tenantId: tenant._id }).sort({ createdAt: -1 }).limit(20).lean();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: { params: Promise<{ tenantSlug: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { tenantSlug } = await context.params;
  await dbConnect();
  const limited = await rateLimit("tenant-deletion-request:" + session.user.id, 3, 24 * 60 * 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Deletion request rate limit reached." }, { status: 429 });
  const tenant = await Tenant.findOne({ slug: tenantSlug }).select("_id slug status").lean();
  if (!tenant) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const membership = await Membership.findOne({ tenantId: tenant._id, userId: new mongoose.Types.ObjectId(session.user.id), status: "active", role: "tenant_owner" }).select("_id").lean();
  if (!membership) return NextResponse.json({ error: "Only a workspace owner can request deletion." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 422 });
  const confirmationSlug = typeof body.confirmationSlug === "string" ? body.confirmationSlug.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (confirmationSlug !== tenant.slug) return NextResponse.json({ error: "Type the exact workspace slug to confirm this request." }, { status: 422 });
  if (reason.length < 20 || reason.length > 1000) return NextResponse.json({ error: "Provide a reason between 20 and 1,000 characters." }, { status: 422 });
  const existing = await TenantDeletionRequest.findOne({ tenantId: tenant._id, status: { $in: ["requested", "approved"] } }).select("_id status").lean();
  if (existing) return NextResponse.json({ error: "An active deletion review already exists for this workspace." }, { status: 409 });
  const record = await TenantDeletionRequest.create({
    tenantId: tenant._id, requestedByUserId: new mongoose.Types.ObjectId(session.user.id),
    reason, confirmationSlug, status: "requested",
  }).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return null;
    throw error;
  });
  if (!record) return NextResponse.json({ error: "An active deletion review already exists for this workspace." }, { status: 409 });
  await AuditLog.create({ actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: tenant._id, action: "tenant.deletion_requested", resourceType: "tenant_deletion_request", resourceId: record._id.toString(), outcome: "success", metadata: { reason, tenantStatus: tenant.status } });
  return NextResponse.json({ data: { id: record._id.toString(), status: record.status, createdAt: record.createdAt } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
