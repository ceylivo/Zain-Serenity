import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-deletion-requests:" + session.user.id, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Deletion review rate limit reached." }, { status: 429 });
  await dbConnect();
  const data = await TenantDeletionRequest.find().sort({ createdAt: -1 }).limit(100)
    .populate("tenantId", "name slug status")
    .populate("requestedByUserId", "name email")
    .populate("reviewedByUserId", "name email")
    .lean();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ requestId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-deletion-review:" + session.user.id, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Deletion review rate limit reached." }, { status: 429 });
  const { requestId } = await context.params;
  if (!mongoose.isValidObjectId(requestId)) return NextResponse.json({ error: "Invalid deletion request identifier." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 422 });
  const decision = body.decision === "approve" ? "approved" : body.decision === "reject" ? "rejected" : "";
  const reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim() : "";
  if (!decision) return NextResponse.json({ error: "Choose approve or reject." }, { status: 422 });
  if (reviewNote.length < 20 || reviewNote.length > 1000) return NextResponse.json({ error: "A review note between 20 and 1,000 characters is required." }, { status: 422 });
  await dbConnect();
  const dbSession = await mongoose.startSession();
  let result: { id: string; status: string; tenantId: string } | null = null;
  try {
    await dbSession.withTransaction(async () => {
      const record = await TenantDeletionRequest.findOneAndUpdate(
        { _id: requestId, status: "requested" },
        { $set: { status: decision, reviewedByUserId: new mongoose.Types.ObjectId(session.user.id), reviewedAt: new Date(), reviewNote } },
        { new: true, session: dbSession },
      ).select("tenantId status").lean();
      if (!record) throw new Error("REQUEST_NOT_PENDING");
      if (decision === "approved") {
        const tenant = await Tenant.findById(record.tenantId).select("_id").session(dbSession).lean();
        if (!tenant) throw new Error("TENANT_NOT_FOUND");
        await Tenant.updateOne({ _id: record.tenantId }, { $set: { status: "archived" } }, { session: dbSession });
        await Property.updateMany({ tenantId: record.tenantId }, { $set: { status: "inactive" } }, { session: dbSession });
      }
      await AuditLog.create([{
        actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: record.tenantId,
        action: decision === "approved" ? "platform.tenant_deletion.approved_archive" : "platform.tenant_deletion.rejected",
        resourceType: "tenant_deletion_request", resourceId: requestId, outcome: "success",
        metadata: { reviewNote, dataErasurePerformed: false, tenantArchived: decision === "approved" },
      }], { session: dbSession });
      result = { id: requestId, status: record.status, tenantId: record.tenantId.toString() };
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_NOT_PENDING") return NextResponse.json({ error: "Deletion request is no longer pending." }, { status: 409 });
    if (error instanceof Error && error.message === "TENANT_NOT_FOUND") return NextResponse.json({ error: "Workspace no longer exists." }, { status: 404 });
    throw error;
  } finally {
    await dbSession.endSession();
  }
  return NextResponse.json({ data: result, notice: decision === "approved" ? "Workspace archived; data remains retained pending a separate lawful erasure process." : "Deletion request rejected; workspace remains unchanged." }, { headers: { "Cache-Control": "no-store" } });
}
