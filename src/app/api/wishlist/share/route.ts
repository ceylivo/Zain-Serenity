import { NextResponse } from "next/server";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import GuestWishlistEntry from "@/models/GuestWishlistEntry";
import GuestWishlistShare from "@/models/GuestWishlistShare";

export const runtime = "nodejs";

export async function POST() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to share your saved stays." } }, { status: 401 });
  const limit = await rateLimit(`wishlist-share:${userId}`, 5, 60 * 60_000);
  if (!limit.ok) return NextResponse.json({ error: { code: "RATE_LIMITED", message: "You can create five share links per hour." } }, { status: 429 });
  await dbConnect();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const entries = await GuestWishlistEntry.find({ userId: userObjectId }).sort({ createdAt: -1 }).limit(50).select("tenantId propertyId").lean();
  if (!entries.length) return NextResponse.json({ error: { code: "WISHLIST_EMPTY", message: "Save at least one property before creating a share link." } }, { status: 422 });
  const token = crypto.randomBytes(24).toString("base64url");
  const shareTokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 86_400_000);
  await GuestWishlistShare.create({
    userId: userObjectId,
    title: "My saved stays",
    shareTokenHash,
    propertyRefs: entries.map(entry => ({ tenantId: entry.tenantId, propertyId: entry.propertyId })),
    expiresAt,
  });
  return NextResponse.json({
    data: { shareUrl: `/shared-wishlist/${token}`, expiresAt, propertyCount: entries.length },
  }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
