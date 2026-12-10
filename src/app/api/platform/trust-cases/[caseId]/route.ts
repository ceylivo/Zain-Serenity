import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import PlatformTrustCase from "@/models/PlatformTrustCase";
import AuditLog from "@/models/AuditLog";

export async function PATCH(request: Request, context: { params: Promise<{ caseId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-trust-case-update:" + session.user.id, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Trust case rate limit reached." }, { status: 429 });
  const { caseId } = await context.params;
  if (!mongoose.isValidObjectId(caseId)) return NextResponse.json({ error: "Invalid trust case identifier." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 422 });
  const revision = Number(body.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) return NextResponse.json({ error: "A valid case revision is required." }, { status: 422 });
  const status = body.status === undefined ? undefined : String(body.status);
  const severity = body.severity === undefined ? undefined : String(body.severity);
  const assignedToUserId = body.assignedToUserId === undefined ? undefined : String(body.assignedToUserId);
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (status !== undefined && !["open", "investigating", "awaiting_response", "resolved", "dismissed"].includes(status)) return NextResponse.json({ error: "Invalid case status." }, { status: 422 });
  if (severity !== undefined && !["low", "medium", "high", "critical"].includes(severity)) return NextResponse.json({ error: "Invalid case severity." }, { status: 422 });
  if (assignedToUserId !== undefined && assignedToUserId !== "" && !mongoose.isValidObjectId(assignedToUserId)) return NextResponse.json({ error: "Invalid platform assignee." }, { status: 422 });
  if (note && (note.length < 2 || note.length > 1200)) return NextResponse.json({ error: "Internal note must be between 2 and 1,200 characters." }, { status: 422 });
  if (status === undefined && severity === undefined && assignedToUserId === undefined && !note) return NextResponse.json({ error: "Provide at least one case update." }, { status: 422 });
  await dbConnect();
  if (assignedToUserId) {
    const assignee = await User.findById(assignedToUserId).select("platformRole isVerified").lean();
    if (!assignee || assignee.isVerified !== true || !["owner", "maintainer"].includes(assignee.platformRole ?? "")) return NextResponse.json({ error: "Assignee must be a platform owner or maintainer." }, { status: 422 });
  }
  const now = new Date();
  const set: Record<string, unknown> = { updatedBy: new mongoose.Types.ObjectId(session.user.id) };
  if (status !== undefined) { set.status = status; if (status === "resolved" || status === "dismissed") set.resolvedAt = now; else set.resolvedAt = null; }
  if (severity !== undefined) set.severity = severity;
  if (assignedToUserId !== undefined) set.assignedToUserId = assignedToUserId ? new mongoose.Types.ObjectId(assignedToUserId) : null;
  const update: Record<string, unknown> = { $set: set, $inc: { revision: 1 } };
  if (note) update.$push = { internalNotes: { body: note, actorId: new mongoose.Types.ObjectId(session.user.id), createdAt: now } };
  const dbSession = await mongoose.startSession();
  let updated: Record<string, unknown> | null = null;
  try {
    await dbSession.withTransaction(async () => {
      const record = await PlatformTrustCase.findOneAndUpdate(
        { _id: caseId, revision },
        update,
        { new: true, session: dbSession },
      ).select("tenantId propertyId caseType subject status severity assignedToUserId revision resolvedAt").lean();
      if (!record) throw new Error("TRUST_CASE_CONFLICT");
      await AuditLog.create([{
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        tenantId: record.tenantId,
        propertyId: record.propertyId,
        action: "platform.trust_case.updated",
        resourceType: "platform_trust_case",
        resourceId: caseId,
        outcome: "success",
        metadata: { status: record.status, severity: record.severity, revision: record.revision, hasInternalNote: Boolean(note) },
      }], { session: dbSession });
      updated = record as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    if (error instanceof Error && error.message === "TRUST_CASE_CONFLICT") {
      return NextResponse.json({ error: "Trust case changed elsewhere or was not found. Refresh and retry." }, { status: 409 });
    }
    console.error("Platform trust case update failed", error);
    return NextResponse.json({ error: "Trust case and audit record could not be updated atomically." }, { status: 503 });
  } finally {
    await dbSession.endSession();
  }
  const result = updated as Record<string, unknown> | null;
  if (!result) return NextResponse.json({ error: "Trust case update returned no result." }, { status: 503 });
  return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
}
