import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import AuditLog from "@/models/AuditLog";

type Context = { params: Promise<{ tenantId: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return fail("Authentication required.", 401);
  }
  if (!canManagePlatform(session.user)) {
    return fail("Platform owner permission required.", 403);
  }

  const limited = await rateLimit("platform-tenant-status:" + session.user.id, 30, 60_000);
  if (!limited.ok) return fail("Workspace moderation rate limit reached.", 429);

  const { tenantId } = await context.params;
  if (!mongoose.isValidObjectId(tenantId)) return fail("Invalid workspace identifier.", 400);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return fail("Invalid request body.", 400);
  }
  if (!isRecord(input)) return fail("A JSON object is required.", 422);

  const status = input.status;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (status !== "active" && status !== "suspended") {
    return fail("Status must be active or suspended.", 422);
  }
  if (reason.length < 10 || reason.length > 500) {
    return fail("A moderation reason between 10 and 500 characters is required.", 422);
  }

  await dbConnect();
  const dbSession = await mongoose.startSession();
  let updated: { _id: mongoose.Types.ObjectId; status: string } | null = null;
  try {
    await dbSession.withTransaction(async () => {
      const tenant = await Tenant.findByIdAndUpdate(
        tenantId,
        { $set: { status } },
        { new: true, session: dbSession, runValidators: true },
      ).select("_id status").lean();
      if (!tenant) throw new Error("TENANT_NOT_FOUND");

      await AuditLog.create([{
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        tenantId: new mongoose.Types.ObjectId(tenantId),
        action: status === "active" ? "platform.tenant.approved" : "platform.tenant.suspended",
        resourceType: "tenant",
        resourceId: tenantId,
        outcome: "success",
        metadata: { reason },
      }], { session: dbSession });
      updated = { _id: tenant._id, status: tenant.status };
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_NOT_FOUND") {
      return fail("Workspace not found.", 404);
    }
    console.error("Platform tenant moderation failed", error);
    return fail("Workspace status and audit record could not be updated atomically.", 503);
  } finally {
    await dbSession.endSession();
  }

  const result = updated as { _id: mongoose.Types.ObjectId; status: string } | null;
  if (!result) return fail("Workspace status update returned no result.", 503);
  return NextResponse.json({
    data: { id: result._id.toString(), status: result.status },
  }, { headers: { "Cache-Control": "no-store" } });
}
