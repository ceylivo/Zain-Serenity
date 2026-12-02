import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Membership, { TENANT_ROLES } from "@/models/Membership";
import MembershipInvitation from "@/models/MembershipInvitation";
import Property from "@/models/Property";
import User from "@/models/User";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string }> };
const fail = (code: string, message: string, status: number) =>
  NextResponse.json({ error: { code, message } }, { status });
type AssignableRole = Exclude<(typeof TENANT_ROLES)[number], "tenant_owner">;
const assignableRoles: AssignableRole[] = TENANT_ROLES.filter((role): role is AssignableRole => role !== "tenant_owner");

async function ownerAccess(tenantSlug: string, userId: string) {
  const access = await resolveTenantAccess({ userId, tenantSlug, permission: "tenant:manage_members" });
  if (!access.ok) return { ok: false as const, response: fail(access.reason.toUpperCase(), "Owner access is required to manage staff.", access.reason === "tenant_not_found" ? 404 : 403) };
  if (access.role !== "tenant_owner") return { ok: false as const, response: fail("OWNER_REQUIRED", "Only the tenant owner can manage staff.", 403) };
  return { ok: true as const, access };
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug } = await context.params;
  const resolved = await ownerAccess(tenantSlug, session.user.id);
  if (!resolved.ok) return resolved.response;
  await dbConnect();
  const [memberships, properties, invitations] = await Promise.all([
    Membership.find({ tenantId: resolved.access.tenantId })
      .select("userId role status propertyIds invitedBy acceptedAt createdAt updatedAt")
      .populate({ path: "userId", select: "name email isVerified" })
      .sort({ createdAt: -1 }).lean(),
    Property.find({ tenantId: resolved.access.tenantId, status: "active" }).select("_id name slug").sort({ name: 1 }).lean(),
    MembershipInvitation.find({ tenantId: resolved.access.tenantId, status: "pending", expiresAt: { $gt: new Date() } }).select("email role propertyIds expiresAt createdAt").sort({ createdAt: -1 }).lean(),
  ]);
  const data = memberships.flatMap((membership) => {
    if (!membership.userId || typeof membership.userId !== "object" || !("email" in membership.userId)) return [];
    const user = membership.userId as unknown as { _id: mongoose.Types.ObjectId; name: string; email: string; isVerified: boolean };
    return [{
      id: membership._id.toString(), userId: user._id.toString(), name: user.name, email: user.email,
      isVerified: user.isVerified, role: membership.role, status: membership.status,
      propertyIds: (membership.propertyIds ?? []).map((id) => id.toString()),
      acceptedAt: membership.acceptedAt ?? null, createdAt: membership.createdAt,
    }];
  });
  return NextResponse.json({ data: { members: data, invitations: invitations.map((invitation) => ({ id: invitation._id.toString(), email: invitation.email, role: invitation.role, propertyIds: invitation.propertyIds.map((id) => id.toString()), expiresAt: invitation.expiresAt, createdAt: invitation.createdAt })), properties: properties.map((property) => ({ id: property._id.toString(), name: property.name, slug: property.slug })) } });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug } = await context.params;
  const resolved = await ownerAccess(tenantSlug, session.user.id);
  if (!resolved.ok) return resolved.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const email = readString(body.email, { min: 5, max: 254 })?.toLowerCase();
  const role = body.role as AssignableRole;
  const propertyIds = body.propertyIds;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("VALIDATION_ERROR", "Enter a valid registered email address.", 422);
  if (typeof body.role !== "string" || !assignableRoles.includes(body.role as AssignableRole)) return fail("VALIDATION_ERROR", "Select a valid staff role. Owner access cannot be assigned here.", 422);
  if (!Array.isArray(propertyIds) || propertyIds.length === 0 || propertyIds.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) return fail("VALIDATION_ERROR", "Select at least one valid property assignment.", 422);
  const uniqueIds = [...new Set(propertyIds as string[])];
  await dbConnect();
  const [user, properties] = await Promise.all([
    User.findOne({ email }).select("_id name email isVerified").lean(),
    Property.find({ tenantId: resolved.access.tenantId, _id: { $in: uniqueIds.map((id) => new mongoose.Types.ObjectId(id)) }, status: "active" }).select("_id").lean(),
  ]);
  if (!user) return fail("USER_NOT_FOUND", "This email is not registered yet. Ask the person to register and verify their account first.", 404);
  if (!user.isVerified) return fail("EMAIL_NOT_VERIFIED", "The user's email must be verified before access can be granted.", 422);
  if (user._id.toString() === session.user.id) return fail("SELF_ASSIGNMENT", "You are already the workspace owner.", 409);
  if (properties.length !== uniqueIds.length) return fail("INVALID_PROPERTY_ASSIGNMENT", "Every selected property must belong to this workspace.", 422);
  const duplicate = await Membership.findOne({ tenantId: resolved.access.tenantId, userId: user._id }).select("_id status").lean();
  if (duplicate) return fail("MEMBERSHIP_EXISTS", "This person already has a membership. Update their existing access instead.", 409);
  const dbSession = await mongoose.startSession();
  try {
    const created = await dbSession.withTransaction<{ id: string; status: string }>(async () => {
      const [membership] = await Membership.create([{
        tenantId: resolved.access.tenantId, userId: user._id, role,
        status: "active" as const, propertyIds: properties.map((property) => property._id),
        invitedBy: new mongoose.Types.ObjectId(session.user.id), acceptedAt: new Date(),
      }], { session: dbSession });
      await AuditLog.create([{
        tenantId: resolved.access.tenantId, actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "membership.created", resourceType: "membership", resourceId: membership._id.toString(),
        outcome: "success", metadata: { targetUserId: user._id.toString(), role, propertyIds: uniqueIds },
      }], { session: dbSession });
      return { id: membership._id.toString(), status: membership.status };
    });
    if (!created) return fail("MEMBERSHIP_CREATE_FAILED", "Unable to add this staff member.", 500);
    return NextResponse.json({ data: { id: created.id, name: user.name, email: user.email, role, status: created.status, propertyIds: uniqueIds } }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return fail("MEMBERSHIP_EXISTS", "This person already has a workspace membership.", 409);
    console.error("Workspace membership creation failed", error);
    return fail("MEMBERSHIP_CREATE_FAILED", "Unable to add this staff member.", 500);
  } finally {
    await dbSession.endSession();
  }
}
