import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import crypto from "crypto";
import nodemailer from "nodemailer10";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import { getEmailWrapper, styledButton } from "@/lib/emailTemplates";

const GENERIC_RESPONSE = {
  success: true,
  message: "If email exists, a reset link has been sent.",
};

export async function POST(req: Request) {
  const ip = getTrustedClientIp(req.headers);
  if (ip) {
    const { ok } = await rateLimit(`forgot-ip:${ip}`, 3, 60_000);
    if (!ok) return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as Record<string, unknown>).email !== "string") {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }

  const email = ((body as { email: string }).email).trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }

  const accountLimit = await rateLimit(`forgot-account:${email}`, 3, 15 * 60_000);
  if (!accountLimit.ok) return NextResponse.json(GENERIC_RESPONSE);

  await dbConnect();
  const user = await User.findOne({ email });
  if (!user || !process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.NEXT_PUBLIC_BASE_URL) {
    return NextResponse.json(GENERIC_RESPONSE);
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
  const resetTokenExpiry = Date.now() + 3600_000;
  user.resetToken = resetTokenHash;
  user.resetTokenExpiry = resetTokenExpiry;
  await user.save();

  const resetUrl = new URL("/reset-password", process.env.NEXT_PUBLIC_BASE_URL);
  resetUrl.searchParams.set("token", resetToken);
  resetUrl.searchParams.set("email", email);

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
    const safeResetUrl = resetUrl.toString().replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character] ?? character);
    await transporter.sendMail({
      from: `"Zain's Serenity" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Password Reset Request",
      text: `If you requested a password reset, use this link within one hour: ${resetUrl.toString()}`,
      html: getEmailWrapper(
        "Reset Your Password",
        `
          <p>We received a request to reset the password for your account. If you made this request, click the button below to choose a new password. The link is valid for <strong>1 hour</strong>.</p>
          ${styledButton(safeResetUrl, "Reset Password")}
          <p style="font-size:15px; color:#64748b; margin-top:16px;">If you didn't request a password reset, you can safely ignore this email. Your account remains secure.</p>
          <hr style="border:0; border-top:1px solid #e2e8f0; margin:28px 0 20px;" />
          <p style="font-size:14px; color:#64748b;">Button not working? Copy and paste this link into your browser:<br><a href="${safeResetUrl}" style="color:#0d9488; text-decoration:underline; word-break:break-all;">${safeResetUrl}</a></p>
        `
      ),
    });
  } catch {
    await User.updateOne(
      { _id: user._id, resetToken: resetTokenHash },
      { $unset: { resetToken: 1, resetTokenExpiry: 1 } },
    );
  }

  // Same response whether the account exists or mail delivery succeeds.
  return NextResponse.json(GENERIC_RESPONSE);
}
