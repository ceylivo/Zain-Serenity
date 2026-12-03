import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Membership, { TENANT_ROLES } from "@/models/Membership";
import Property from "@/models/Property";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; membershipId: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, membershipId } = await context.params;
  if (!mongoose.isValidObjectId(membershipId)) return fail("INVALID_MEMBERSHIP", "Invalid membership identifier.", 422);
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, permission: "tenant:manage_members" });
  if (!access.ok) return fail(access.reason.toUpperCase(), "Owner access is required.", access.reason === "tenant_not_found" ? 404 : 403);
  if (access.role !== "tenant_owner") return fail("OWNER_REQUIRED", "Only the tenant owner can manage staff.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const update: Record<string, unknown> = {};
  if (body.role !== undefined) {
    if (typeof body.role !== "string" || !TENANT_ROLES.includes(body.role as typeof TENANT_ROLES[number]) || body.role === "tenant_owner") return fail("INVALID_ROLE", "Select a valid non-owner staff role.", 422);
    update.role = body.role;
  }
  if (body.status !== undefined) {
    if (body.status !== "active" && body.status !== "suspended" && body.status !== "revoked") return fail("INVALID_STATUS", "Select active, suspended or revoked.", 422);
    update.status = body.status;
  }
  if (body.propertyIds !== undefined) {
    if (!Array.isArray(body.propertyIds) || body.propertyIds.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) return fail("INVALID_PROPERTY_ASSIGNMENT", "Property IDs must be valid.", 422);
    const ids = [...new Set(body.propertyIds as string[])];
    await dbConnect();
    const properties = await Property.find({ tenantId: access.tenantId, _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) }, status: "active" }).select("_id").lean();
    if (properties.length !== ids.length) return fail("INVALID_PROPERTY_ASSIGNMENT", "Every selected property must belong to this workspace.", 422);
    update.propertyIds = properties.map((property) => property._id);
  }
  if (Object.keys(update).length === 0) return fail("EMPTY_UPDATE", "At least one staff field must be changed.", 422);
  await dbConnect();
  const dbSession = await mongoose.startSession();
  try {
    let result: { id: string; role: string; status: string; propertyIds: string[] } | undefined;
    await dbSession.withTransaction(async () => {
      const membership = await Membership.findOne({ _id: new mongoose.Types.ObjectId(membershipId), tenantId: access.tenantId }).session(dbSession);
      if (!membership) throw new Error("MEMBERSHIP_NOT_FOUND");
      if (membership.role === "tenant_owner" || membership.userId.toString() === session.user.id) throw new Error("OWNER_PROTECTED");
      const nextStatus = (update.status as string | undefined) ?? membership.status;
      const nextPropertyIds = (update.propertyIds as mongoose.Types.ObjectId[] | undefined) ?? membership.propertyIds;
      if (nextStatus === "active" && nextPropertyIds.length === 0) throw new Error("ACTIVE_MEMBERSHIP_REQUIRES_PROPERTY");
      Object.assign(membership, update);
      await membership.save({ session: dbSession });
      await AuditLog.create([{
        tenantId: access.tenantId, actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "membership.updated", resourceType: "membership", resourceId: membership._id.toString(),
        outcome: "success", metadata: update,
      }], { session: dbSession });
      result = { id: membership._id.toString(), role: membership.role, status: membership.status, propertyIds: membership.propertyIds.map((id) => id.toString()) };
    });
    if (!result) return fail("MEMBERSHIP_UPDATE_FAILED", "Unable to update staff access.", 500);
    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "MEMBERSHIP_NOT_FOUND") return fail("MEMBERSHIP_NOT_FOUND", "Staff membership not found.", 404);
    if (error instanceof Error && error.message === "OWNER_PROTECTED") return fail("OWNER_PROTECTED", "The tenant owner membership cannot be changed here.", 409);
    if (error instanceof Error && error.message === "ACTIVE_MEMBERSHIP_REQUIRES_PROPERTY") return fail("INVALID_PROPERTY_ASSIGNMENT", "Active staff must have at least one assigned property.", 422);
    console.error("Workspace membership update failed", error);
    return fail("MEMBERSHIP_UPDATE_FAILED", "Unable to update staff access.", 500);
  } finally {
    await dbSession.endSession();
  }
}
