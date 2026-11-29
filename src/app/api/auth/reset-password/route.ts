import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import crypto from "crypto";

export async function POST(req: Request) {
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

  if (newPassword.length < 12 || newPassword.length > 128 ||
      !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)) {
    return NextResponse.json({ error: "Password must be 12–128 characters and contain uppercase, lowercase, and a number" }, { status: 400 });
  }

  await dbConnect();
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const passwordHash = await bcrypt.hash(newPassword, 12);

  // Consume the token and change the password in one conditional database write.
  // Only one concurrent request can match the still-valid token.
  const user = await User.findOneAndUpdate(
    {
      email: email.trim().toLowerCase(),
      resetToken: { $in: [tokenHash, token] },
      resetTokenExpiry: { $gt: Date.now() },
    },
    {
      $set: { passwordHash },
      $unset: { resetToken: 1, resetTokenExpiry: 1 },
    },
    { new: true, runValidators: true },
  ).select("_id");

  if (!user) {
    return NextResponse.json({ error: "Invalid or expired token" }, { status: 400 });
  }

  return NextResponse.json({ success: true, message: "Password reset successful. Please login." });
}
