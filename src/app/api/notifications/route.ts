import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Notification from "@/models/Notification";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to view notifications." } }, { status: 401 });
  }
  const url = new URL(request.url);
  const limit = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get("limit") ?? "50", 10) || 50));
  const unreadOnly = url.searchParams.get("unread") === "true";
  await dbConnect();
  const filter: Record<string, unknown> = { recipientUserId: new mongoose.Types.ObjectId(userId) };
  if (unreadOnly) filter.readAt = { $exists: false };
  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).select("type title body href readAt createdAt tenantId propertyId")
      .sort({ createdAt: -1 }).limit(limit).lean(),
    Notification.countDocuments({ recipientUserId: new mongoose.Types.ObjectId(userId), readAt: { $exists: false } }),
  ]);
  return NextResponse.json({
    data: items.map((item) => ({ ...item, id: item._id.toString() })),
    unreadCount,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to update notifications." } }, { status: 401 });
  }
  await dbConnect();
  const result = await Notification.updateMany(
    { recipientUserId: new mongoose.Types.ObjectId(userId), readAt: { $exists: false } },
    { $set: { readAt: new Date() } },
  );
  return NextResponse.json({ data: { modifiedCount: result.modifiedCount } });
}
