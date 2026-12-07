import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import { validatePassword } from "@/lib/passwordPolicy";

export async function POST(req: Request) {
  const ip = getTrustedClientIp(req.headers);
  if (ip) {
    const rate = await rateLimit(`reset-ip:${ip}`, 5, 60_000);
    if (!rate.ok) return NextResponse.json({ error: "Too many attempts. Please try again after a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required" }, { status: 400 });
  }

  const { email, token, newPassword } = body as Record<string, unknown>;
  if (typeof email !== "string" || !email.trim() ||
      typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token) ||
      typeof newPassword !== "string" || !newPassword) {
    return NextResponse.json({ error: "Valid email, token and new password are required" }, { status: 400 });
  }

  const accountLimit = await rateLimit(`reset-account:${email.trim().toLowerCase()}`, 5, 15 * 60_000);
  if (!accountLimit.ok) {
    return NextResponse.json({ error: "Too many password reset attempts. Request a new link and try again later." }, { status: 429 });
  }

  const passwordError = validatePassword(newPassword);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }

  await dbConnect();
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const passwordHash = await bcrypt.hash(newPassword, 12);

  // Consume the token, update the password and revoke existing JWT sessions
  // in one conditional database write. Only one request can consume this token.
  const user = await User.findOneAndUpdate(
    {
      email: email.trim().toLowerCase(),
      resetToken: { $in: [tokenHash, token] },
      resetTokenExpiry: { $gt: Date.now() },
    },
    {
      $set: { passwordHash },
      $inc: { tokenVersion: 1 },
      $unset: { resetToken: 1, resetTokenExpiry: 1 },
    },
    { new: true, runValidators: true },
  ).select("_id tokenVersion");

  if (!user) {
    return NextResponse.json({ error: "Invalid or expired token" }, { status: 400 });
  }

  return NextResponse.json({ success: true, message: "Password reset successful. Please login again on all devices." });
}
