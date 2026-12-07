import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer10";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import { getEmailWrapper, styledButton, styledDivider } from "@/lib/emailTemplates";
import { validatePassword } from "@/lib/passwordPolicy";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

export async function POST(req: Request) {
  const ip = getTrustedClientIp(req.headers);
  if (ip) {
    const { ok } = await rateLimit(`register-ip:${ip}`, 5, 60_000);
    if (!ok) return NextResponse.json({ error: "Too many attempts. Please try again after a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  if (typeof input.name !== "string" || typeof input.email !== "string" || typeof input.password !== "string") {
    return NextResponse.json({ error: "Name, email and password are required." }, { status: 400 });
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (!name || name.length > 100 || /[\r\n\u0000-\u001f]/.test(name)) {
    return NextResponse.json({ error: "Name must be between 1 and 100 valid characters." }, { status: 400 });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }
  const accountLimit = await rateLimit(`register-account:${email}`, 5, 60 * 60_000);
  if (!accountLimit.ok) {
    return NextResponse.json({ error: "Too many registration attempts for this email. Try again later." }, { status: 429 });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.NEXT_PUBLIC_BASE_URL || !process.env.NEXTAUTH_SECRET) {
    return NextResponse.json({ error: "Registration email service is temporarily unavailable." }, { status: 503 });
  }

  await dbConnect();
  const passwordHash = await bcrypt.hash(password, 12);
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const verificationTokenHash = crypto.createHash("sha256").update(verificationToken).digest("hex");
  let userId: string;

  try {
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "customer",
      verificationToken: verificationTokenHash,
      verificationTokenExpiry: Date.now() + 3600_000,
      isVerified: false,
    });
    userId = user._id.toString();
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "Email already exists" }, { status: 409 });
    }
    throw error;
  }

  const verifyUrl = new URL("/api/auth/verify", process.env.NEXT_PUBLIC_BASE_URL);
  verifyUrl.searchParams.set("token", verificationToken);
  verifyUrl.searchParams.set("email", email);

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
    const safeName = escapeHtml(name);
    const safeVerifyUrl = escapeHtml(verifyUrl.toString());
    await transporter.sendMail({
      from: `"Zain's Serenity" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Verify your email address",
      text: `Hi ${name}, verify your email using this link: ${verifyUrl.toString()}`,
      html: getEmailWrapper(
        "Welcome to Zain's Serenity!",
        `
          <p>Hi ${safeName},</p>
          <p>Thank you for joining our mountain retreat. Please verify your email address using the button below.</p>
          <p style="font-size:15px; color:#64748b;">This link will expire in <strong>1 hour</strong>.</p>
          ${styledButton(safeVerifyUrl, "Verify Your Email")}
          ${styledDivider()}
          <p style="font-size:14px; color:#64748b;">If the button doesn't work, copy this link:<br><a href="${safeVerifyUrl}" style="color:#0d9488; text-decoration:underline; word-break:break-all;">${safeVerifyUrl}</a></p>
        `
      ),
    });
  } catch {
    // Avoid leaving an unusable, unverified account that blocks re-registration.
    await User.deleteOne({ _id: userId, isVerified: false, verificationToken: verificationTokenHash });
    return NextResponse.json({ error: "Unable to send verification email. Please try again." }, { status: 503 });
  }

  return NextResponse.json({ success: true, message: "Registration successful. Check your email." }, { status: 201 });
}
