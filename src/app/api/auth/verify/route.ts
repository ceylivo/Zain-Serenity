import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";
import { encode } from "next-auth/jwt";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { getPlatformRole } from "@/lib/platformAccess";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");
  const email = searchParams.get("email");

  if (!token || !email) {
    return NextResponse.redirect(new URL("/login?error=missing_token", req.url));
  }

  await dbConnect();
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  // Require an unexpired token and consume it atomically. The raw-token fallback
  // supports verification links issued before token hashing was introduced.
  const user = await User.findOneAndUpdate(
    {
      email,
      verificationToken: { $in: [tokenHash, token] },
      verificationTokenExpiry: { $gt: Date.now() },
      isVerified: false,
    },
    {
      $set: { isVerified: true },
      $unset: { verificationToken: 1, verificationTokenExpiry: 1 },
    },
    { new: true, runValidators: true },
  );
  if (!user) {
    return NextResponse.redirect(new URL("/login?error=invalid_or_expired_token", req.url));
  }

  // Auto‑login: create a JWT session token
  const sessionToken = await encode({
    token: {
      id: user._id.toString(),
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      platformRole: getPlatformRole(user) ?? undefined,
      tokenVersion: user.tokenVersion ?? 0,
    },
    secret: process.env.NEXTAUTH_SECRET as string,
  });

  const cookieStore = await cookies();
  cookieStore.set(process.env.NODE_ENV === "production" ? "__Secure-next-auth.session-token" : "next-auth.session-token", sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  const redirectUrl = user.role === "admin" ? "/admin" : "/";
  return NextResponse.redirect(new URL(redirectUrl, req.url));
}