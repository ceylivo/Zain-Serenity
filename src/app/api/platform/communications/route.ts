import { NextResponse } from "next/server";
import mongoose from "mongoose";
import nodemailer from "nodemailer10";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import Tenant from "@/models/Tenant";
import Membership from "@/models/Membership";
import AuditLog from "@/models/AuditLog";
import PlatformEmailCampaign from "@/models/PlatformEmailCampaign";
import { getEmailWrapper } from "@/lib/emailTemplates";

export const runtime = "nodejs";
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character] ?? character);

function campaignResult(campaign: {
  _id: mongoose.Types.ObjectId;
  recipientCount: number;
  acceptedCount: number;
  rejectedCount: number;
  accepted: boolean;
  status: string;
}) {
  return {
    campaignId: campaign._id.toString(),
    recipientCount: campaign.recipientCount,
    acceptedCount: campaign.acceptedCount,
    rejectedCount: campaign.rejectedCount,
    accepted: campaign.accepted,
    status: campaign.status,
  };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  }
  await dbConnect();
  const campaigns = await PlatformEmailCampaign.find({})
    .sort({ createdAt: -1 })
    .limit(20)
    .select("subject audience recipientCount accepted acceptedCount rejectedCount status createdAt sentAt")
    .lean();
  return NextResponse.json(
    { data: campaigns.map((item) => ({ ...item, id: item._id.toString() })) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id) || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    return NextResponse.json({ error: "A valid Idempotency-Key header is required." }, { status: 400 });
  }

  let input: unknown;
  try { input = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }
  const body = input as Record<string, unknown>;
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const audience = body.audience;
  if (
    subject.length < 4 || subject.length > 140 ||
    message.length < 10 || message.length > 5000 ||
    (audience !== "active_owners" && audience !== "all_verified_users" && audience !== "custom")
  ) {
    return NextResponse.json({ error: "Provide a subject, message and valid audience." }, { status: 422 });
  }

  await dbConnect();
  const sentBy = new mongoose.Types.ObjectId(session.user.id);
  const existing = await PlatformEmailCampaign.findOne({ sentBy, idempotencyKey }).lean();
  if (existing) {
    const data = campaignResult(existing);
    if (existing.status === "sent" || existing.status === "partial") {
      return NextResponse.json({ data: { ...data, duplicate: true } }, { status: 200 });
    }
    return NextResponse.json({
      error: "This announcement request was already started or failed. It was not sent again. Review campaign history before creating a new request.",
      data: { ...data, duplicate: true },
    }, { status: 409 });
  }

  const limit = await rateLimit("platform-email:" + session.user.id, 2, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Please wait before sending another platform announcement." }, { status: 429 });
  }

  let recipients: string[] = [];
  if (audience === "active_owners") {
    const tenants = await Tenant.find({ status: "active" }).select("_id").lean();
    const memberships = await Membership.find({
      tenantId: { $in: tenants.map((item) => item._id) },
      role: "tenant_owner",
      status: "active",
    }).select("userId").lean();
    const userIds = [...new Set(memberships.map((item) => item.userId.toString()))];
    const users = await User.find({ _id: { $in: userIds }, isVerified: true }).select("email").lean();
    recipients = [...new Set(users.map((item) => item.email.toLowerCase()))];
  } else if (audience === "all_verified_users") {
    const users = await User.find({ isVerified: true }).select("email").lean();
    recipients = [...new Set(users.map((item) => item.email.toLowerCase()))];
  } else {
    if (
      !Array.isArray(body.recipients) || body.recipients.length < 1 || body.recipients.length > 50 ||
      body.recipients.some((value) => typeof value !== "string" || value.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    ) {
      return NextResponse.json({ error: "Custom audience must contain 1–50 valid email addresses." }, { status: 422 });
    }
    recipients = [...new Set((body.recipients as string[]).map((value) => value.trim().toLowerCase()))];
  }

  if (!recipients.length) {
    return NextResponse.json({ error: "No eligible verified recipients were found." }, { status: 409 });
  }
  if (recipients.length > 500) {
    return NextResponse.json({ error: "This announcement exceeds the 500-recipient safety limit." }, { status: 413 });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return NextResponse.json({ error: "Email delivery is not configured." }, { status: 503 });
  }

  let campaign;
  try {
    campaign = await PlatformEmailCampaign.create({
      subject, audience, recipientCount: recipients.length, accepted: false,
      acceptedCount: 0, rejectedCount: 0, status: "sending", idempotencyKey, sentBy,
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      const duplicate = await PlatformEmailCampaign.findOne({ sentBy, idempotencyKey }).lean();
      if (duplicate) {
        return NextResponse.json({ data: { ...campaignResult(duplicate), duplicate: true } }, { status: 409 });
      }
    }
    throw error;
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || new URL(request.url).origin).replace(/\/$/, "");
  const htmlMessage = escapeHtml(message).replace(/\r?\n/g, "<br/>");
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });

  try {
    const result = await transporter.sendMail({
      from: "Zain Serenity <" + process.env.EMAIL_USER + ">",
      replyTo: "hello.ceylivo@gmail.com",
      to: "undisclosed-recipients:;",
      bcc: recipients,
      subject,
      html: getEmailWrapper(
        subject,
        "<h2>Platform announcement</h2><p>" + htmlMessage +
        "</p><p>This message is for platform service and operational updates. <a href=\"" +
        baseUrl + "\">Visit Zain Serenity</a>.</p>",
      ),
    });
    const acceptedCount = Array.isArray(result.accepted) ? result.accepted.length : recipients.length;
    const rejectedCount = Array.isArray(result.rejected) ? result.rejected.length : 0;
    const status = acceptedCount === 0 ? "failed" : rejectedCount > 0 ? "partial" : "sent";
    const saved = await PlatformEmailCampaign.findOneAndUpdate(
      { _id: campaign._id, status: "sending" },
      {
        $set: {
          accepted: acceptedCount > 0,
          acceptedCount,
          rejectedCount,
          status,
          messageId: result.messageId,
          sentAt: new Date(),
          failureReason: acceptedCount === 0 ? "SMTP accepted no recipients." : undefined,
        },
      },
      { new: true, runValidators: true },
    );
    if (!saved) {
      // Leave the pre-send record in "sending" if the provider accepted the
      // message but persistence failed. Retries with this key remain blocked.
      return NextResponse.json({
        error: "The provider response was received, but campaign status could not be saved. Reconcile this request before retrying.",
        data: { campaignId: campaign._id.toString(), status: "sending" },
      }, { status: 202 });
    }

    try {
      await AuditLog.create({
        actorUserId: sentBy,
        action: "platform.email.announcement_sent",
        resourceType: "platform_email_campaign",
        resourceId: campaign._id.toString(),
        outcome: status === "failed" ? "failure" : "success",
        metadata: { audience, recipientCount: recipients.length, acceptedCount, rejectedCount, subject },
      });
    } catch (auditError) {
      console.error("Platform email audit write failed after delivery state was persisted", auditError);
    }

    const data = campaignResult(saved);
    return NextResponse.json({ data }, { status: status === "failed" ? 502 : 202 });
  } catch (error) {
    await PlatformEmailCampaign.updateOne(
      { _id: campaign._id, status: "sending" },
      { $set: { status: "failed", failureReason: "SMTP delivery failed or its outcome is unknown." } },
    );
    try {
      await AuditLog.create({
        actorUserId: sentBy,
        action: "platform.email.announcement_failed",
        resourceType: "platform_email_campaign",
        resourceId: campaign._id.toString(),
        outcome: "failure",
        metadata: { audience, recipientCount: recipients.length },
      });
    } catch (auditError) {
      console.error("Platform email failure audit write failed", auditError);
    }
    console.error("Platform announcement delivery failed", error);
    return NextResponse.json({
      error: "Email delivery failed or its outcome is unknown. This idempotency key cannot send again; reconcile SMTP status before retrying.",
      data: { campaignId: campaign._id.toString(), status: "failed" },
    }, { status: 502 });
  }
}
