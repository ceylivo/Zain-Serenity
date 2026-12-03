import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import Tenant from "@/models/Tenant";
import Membership from "@/models/Membership";
import MembershipInvitation from "@/models/MembershipInvitation";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Sign in with the invited email address to accept this invitation.", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !("token" in body) || typeof body.token !== "string" || body.token.length < 32 || body.token.length > 256) {
    return fail("INVALID_INVITATION_TOKEN", "A valid invitation token is required.", 422);
  }
  const tokenHash = createHash("sha256").update(body.token).digest("hex");
  await dbConnect();
  const user = await User.findById(session.user.id).select("_id email isVerified").lean();
  if (!user || !user.isVerified) return fail("EMAIL_NOT_VERIFIED", "Verify your account email before accepting a workspace invitation.", 403);

  const dbSession = await mongoose.startSession();
  try {
    const result = await dbSession.withTransaction(async () => {
      const invitation = await MembershipInvitation.findOne({
        tokenHash,
        status: "pending",
        expiresAt: { $gt: new Date() },
      }).select("+tokenHash").session(dbSession);
      if (!invitation) throw new Error("INVITATION_INVALID_OR_EXPIRED");
      if (invitation.email.toLowerCase() !== user.email.toLowerCase()) throw new Error("INVITATION_EMAIL_MISMATCH");
      const existing = await Membership.findOne({ tenantId: invitation.tenantId, userId: user._id }).session(dbSession);
      if (existing) throw new Error("MEMBERSHIP_EXISTS");
      const [membership] = await Membership.create([{
        tenantId: invitation.tenantId,
        userId: user._id,
        role: invitation.role,
        status: "active",
        propertyIds: invitation.propertyIds,
        invitedBy: invitation.invitedBy,
        acceptedAt: new Date(),
      }], { session: dbSession });
      invitation.status = "accepted";
      invitation.acceptedAt = new Date();
      await invitation.save({ session: dbSession });
      await AuditLog.create([{
        tenantId: invitation.tenantId,
        actorUserId: user._id,
        action: "membership.invitation.accepted",
        resourceType: "membership",
        resourceId: membership._id.toString(),
        outcome: "success",
        metadata: { invitationId: invitation._id.toString(), role: invitation.role },
      }], { session: dbSession });
      const tenant = await Tenant.findById(invitation.tenantId).select("name slug").session(dbSession).lean();
      return { membershipId: membership._id.toString(), tenant: tenant ? { name: tenant.name, slug: tenant.slug } : null };
    });
    return NextResponse.json({ data: result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INVITATION_INVALID_OR_EXPIRED") return fail("INVITATION_INVALID_OR_EXPIRED", "This invitation is invalid, expired or has already been accepted.", 410);
    if (code === "INVITATION_EMAIL_MISMATCH") return fail("INVITATION_EMAIL_MISMATCH", "Sign in using the exact email address that received this invitation.", 403);
    if (code === "MEMBERSHIP_EXISTS") return fail("MEMBERSHIP_EXISTS", "You already have access to this workspace. Ask the owner to update your existing membership.", 409);
    console.error("Workspace invitation acceptance failed", error);
    return fail("INVITATION_ACCEPT_FAILED", "Unable to accept this invitation. Please retry.", 500);
  } finally {
    await dbSession.endSession();
  }
}
