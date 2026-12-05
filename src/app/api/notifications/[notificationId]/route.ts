import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Notification from "@/models/Notification";

export const runtime = "nodejs";
type Context = { params: Promise<{ notificationId: string }> };

export async function PATCH(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to update notifications." } }, { status: 401 });
  }
  const { notificationId } = await context.params;
  if (!mongoose.isValidObjectId(notificationId)) {
    return NextResponse.json({ error: { code: "INVALID_NOTIFICATION", message: "Notification reference is invalid." } }, { status: 422 });
  }
  await dbConnect();
  const notification = await Notification.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(notificationId), recipientUserId: new mongoose.Types.ObjectId(userId) },
    { $set: { readAt: new Date() } },
    { new: true },
  ).select("_id readAt").lean();
  if (!notification) {
    return NextResponse.json({ error: { code: "NOTIFICATION_NOT_FOUND", message: "Notification was not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: { id: notification._id.toString(), readAt: notification.readAt } });
}
