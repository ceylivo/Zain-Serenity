import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { randomBytes, createHash } from "node:crypto";
import { getServerSession } from "next-auth";
import nodemailer from "nodemailer10";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Membership, { TENANT_ROLES } from "@/models/Membership";
import MembershipInvitation from "@/models/MembershipInvitation";
import Property from "@/models/Property";
import User from "@/models/User";
import { writeAuditLog } from "@/lib/writeAuditLog";
import { getEmailWrapper, styledButton } from "@/lib/emailTemplates";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });
type AssignableRole = Exclude<(typeof TENANT_ROLES)[number], "tenant_owner">;
const roles: AssignableRole[] = TENANT_ROLES.filter((role): role is AssignableRole => role !== "tenant_owner");

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, permission: "tenant:manage_members" });
  if (!access.ok) return fail(access.reason.toUpperCase(), "Owner access is required to invite staff.", access.reason === "tenant_not_found" ? 404 : 403);
  if (access.role !== "tenant_owner") return fail("OWNER_REQUIRED", "Only the tenant owner can invite staff.", 403);

  const limit = await rateLimit(`membership-invite:${access.tenantId.toString()}:${session.user.id}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return fail("INVITATION_RATE_LIMITED", "Too many invitations were sent. Try again later.", 429);

  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const email = readString(body.email, { min: 5, max: 254 })?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("VALIDATION_ERROR", "Enter a valid invitation email address.", 422);
  if (typeof body.role !== "string" || !roles.includes(body.role as AssignableRole)) return fail("INVALID_ROLE", "Select a valid non-owner staff role.", 422);
  const role = body.role as AssignableRole;
  if (!Array.isArray(body.propertyIds) || body.propertyIds.length === 0 || body.propertyIds.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) {
    return fail("INVALID_PROPERTY_ASSIGNMENT", "Select at least one valid property.", 422);
  }
  const propertyIds = [...new Set(body.propertyIds as string[])];
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.NEXT_PUBLIC_BASE_URL) {
    return fail("EMAIL_NOT_CONFIGURED", "Invitation email delivery is not configured on this environment.", 503);
  }

  await dbConnect();
  const [properties, existingUser] = await Promise.all([
    Property.find({ tenantId: access.tenantId, _id: { $in: propertyIds.map((id) => new mongoose.Types.ObjectId(id)) }, status: "active" }).select("_id").lean(),
    User.findOne({ email }).select("_id").lean(),
  ]);
  if (properties.length !== propertyIds.length) return fail("INVALID_PROPERTY_ASSIGNMENT", "Every property must belong to this workspace.", 422);
  if (existingUser && await Membership.exists({ tenantId: access.tenantId, userId: existingUser._id })) {
    return fail("MEMBERSHIP_EXISTS", "This person already has a workspace membership. Update their existing access instead.", 409);
  }

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const invitation = await MembershipInvitation.create({
    tenantId: access.tenantId,
    email,
    role,
    propertyIds: properties.map((property) => property._id),
    tokenHash,
    expiresAt,
    invitedBy: new mongoose.Types.ObjectId(session.user.id),
    status: "pending",
  });

  const inviteUrl = new URL("/workspace/invitations/accept", process.env.NEXT_PUBLIC_BASE_URL);
  inviteUrl.searchParams.set("token", rawToken);
  const safeUrl = inviteUrl.toString().replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
    await transporter.sendMail({
      from: `"Zain Serenity" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "You have been invited to a Zain Serenity workspace",
      text: `You have been invited as a ${role} team member. Sign in or create a verified account, then accept this invitation: ${inviteUrl.toString()}. The link expires in seven days.`,
      html: getEmailWrapper(
        "Workspace invitation",
        `<p>You have been invited to join a Zain Serenity hospitality workspace as <strong>${body.role}</strong>.</p><p>Sign in with this email address or create and verify your account, then accept the invitation.</p><p>This secure invitation expires in seven days.</p>${styledButton(safeUrl, "Accept workspace invitation")}`,
      ),
    });
  } catch (error) {
    await MembershipInvitation.deleteOne({ _id: invitation._id, status: "pending" });
    console.error("Workspace invitation email failed", error);
    return fail("INVITATION_EMAIL_FAILED", "Unable to send the invitation email. Check the email provider configuration and retry.", 503);
  }

  await MembershipInvitation.updateMany(
    { tenantId: access.tenantId, email, status: "pending", _id: { $ne: invitation._id } },
    { $set: { status: "revoked" } },
  );

  await writeAuditLog({
    tenantId: access.tenantId,
    actorUserId: new mongoose.Types.ObjectId(session.user.id),
    action: "membership.invitation.sent",
    resourceType: "membership_invitation",
    resourceId: invitation._id.toString(),
    outcome: "success",
    metadata: { email, role, propertyIds },
  });
  return NextResponse.json({ data: { id: invitation._id.toString(), email, role: invitation.role, expiresAt } }, { status: 201 });
}
