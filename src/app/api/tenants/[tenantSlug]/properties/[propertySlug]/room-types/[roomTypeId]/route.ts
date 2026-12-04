import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import RoomType from "@/models/RoomType";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string; roomTypeId: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return NextResponse.json({ error: { message: "Authentication required." } }, { status: 401 });
  }
  const { tenantSlug, propertySlug, roomTypeId } = await context.params;
  if (!mongoose.isValidObjectId(roomTypeId)) {
    return NextResponse.json({ error: { message: "A valid room category is required." } }, { status: 400 });
  }
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.propertyId || !access.tenantId) {
    return NextResponse.json({ error: { message: "Room management access denied." } }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: { message: "A valid JSON body is required." } }, { status: 400 }); }
  if (!isRecord(body) || !Array.isArray(body.images) || body.images.length > 20) {
    return NextResponse.json({ error: { message: "Provide up to 20 room image URLs." } }, { status: 422 });
  }
  const images: string[] = [];
  for (const value of body.images) {
    if (typeof value !== "string" || value.length > 2048) {
      return NextResponse.json({ error: { message: "One or more image URLs are invalid." } }, { status: 422 });
    }
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") throw new Error("Unsupported image host.");
      images.push(url.toString());
    } catch {
      return NextResponse.json({ error: { message: "Room images must use secure Cloudinary URLs." } }, { status: 422 });
    }
  }

  await dbConnect();
  const room = await RoomType.findOneAndUpdate(
    { _id: roomTypeId, tenantId: access.tenantId, propertyId: access.propertyId },
    { $set: { images } },
    { new: true, runValidators: true },
  );
  if (!room) return NextResponse.json({ error: { message: "Room category not found in this property." } }, { status: 404 });
  await AuditLog.create({
    tenantId: access.tenantId,
    propertyId: access.propertyId,
    actorUserId: new mongoose.Types.ObjectId(session.user.id),
    action: "inventory.room_images.updated",
    resourceType: "room_type",
    resourceId: room._id.toString(),
    outcome: "success",
  });
  return NextResponse.json({ data: room }, { headers: { "Cache-Control": "no-store" } });
}
