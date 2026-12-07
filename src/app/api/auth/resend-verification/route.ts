import { NextResponse } from "next/server";
import crypto from "node:crypto";
import nodemailer from "nodemailer10";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import { verificationEmail } from "@/lib/emailTemplates";

const genericResponse = {
  success: true,
  message: "If an unverified account exists for that email, a verification link will be sent. Check your inbox and spam folder.",
};

export async function POST(request: Request) {
  const ip = getTrustedClientIp(request.headers);
  if (ip) {
    const limit = await rateLimit(`verify-resend-ip:${ip}`, 5, 60_000);
    if (!limit.ok) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  let input: unknown;
  try { input = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      typeof (input as Record<string, unknown>).email !== "string") {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }
  const email = ((input as Record<string, string>).email).trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }

  const accountLimit = await rateLimit(`verify-resend-account:${email}`, 3, 15 * 60_000);
  if (!accountLimit.ok) {
    return NextResponse.json({ error: "Please wait before requesting another verification email." }, { status: 429 });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.NEXT_PUBLIC_BASE_URL) {
    return NextResponse.json({ error: "Verification email service is temporarily unavailable." }, { status: 503 });
  }

  await dbConnect();
  const user = await User.findOne({ email, isVerified: false }).select("_id name email").lean();
  if (!user) return NextResponse.json(genericResponse, { status: 202, headers: { "Cache-Control": "no-store" } });

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const updated = await User.findOneAndUpdate(
    { _id: user._id, isVerified: false },
    { $set: { verificationToken: tokenHash, verificationTokenExpiry: Date.now() + 60 * 60_000 } },
    { new: true },
  ).select("_id");
  if (!updated) return NextResponse.json(genericResponse, { status: 202, headers: { "Cache-Control": "no-store" } });

  const verifyUrl = new URL("/api/auth/verify", process.env.NEXT_PUBLIC_BASE_URL);
  verifyUrl.searchParams.set("token", rawToken);
  verifyUrl.searchParams.set("email", email);
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
    await transporter.sendMail({
      from: `"Zain's Serenity" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Verify your email address",
      text: `Hi ${user.name}, verify your email using this link: ${verifyUrl.toString()}`,
      html: verificationEmail(user.name, verifyUrl.toString()),
    });
  } catch (error) {
    await User.updateOne(
      { _id: user._id, verificationToken: tokenHash },
      { $unset: { verificationToken: 1, verificationTokenExpiry: 1 } },
    );
    console.error("Verification resend email failed", error);
  }

  return NextResponse.json(genericResponse, { status: 202, headers: { "Cache-Control": "no-store" } });
}
