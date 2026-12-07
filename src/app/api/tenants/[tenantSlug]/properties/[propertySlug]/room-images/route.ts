import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import AuditLog from "@/models/AuditLog";
import { readLimitedFormData, RequestBodyTooLargeError } from "@/lib/readLimitedFormData";

export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function imageMime(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return NextResponse.json({ error: { message: "Authentication required." } }, { status: 401 });
  }
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.tenantId || !access.propertyId) {
    return NextResponse.json({ error: { message: "Room image upload access denied." } }, { status: 403 });
  }
  const tenantId = access.tenantId;
  const propertyId = access.propertyId;
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return NextResponse.json({ error: { message: "Image storage is not configured. Add the Cloudinary server credentials before uploading." } }, { status: 503 });
  }

  let formData: FormData;
  try { formData = await readLimitedFormData(request, MAX_UPLOAD_BYTES + 256 * 1024); }
  catch (error) {
    if (error instanceof RequestBodyTooLargeError) return NextResponse.json({ error: { message: "Upload request exceeds the 5 MB image limit." } }, { status: 413 });
    return NextResponse.json({ error: { message: "A valid image upload is required." } }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: { message: "Choose an image file to upload." } }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: { message: "Each image must be 5 MB or smaller." } }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = imageMime(bytes);
  if (!detected || file.type !== detected) {
    return NextResponse.json({ error: { message: "Only valid JPEG, PNG and WebP images are accepted." } }, { status: 415 });
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  try {
    const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      cloudinary.uploader.upload_stream({
        folder: `zain-serenity/${tenantId.toString()}/${propertyId.toString()}/rooms`,
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        transformation: [{ width: 2400, height: 1800, crop: "limit" }, { quality: "auto", fetch_format: "auto" }],
      }, (error, uploaded) => {
        if (error) reject(error);
        else if (!uploaded?.secure_url || !uploaded.public_id) reject(new Error("Image storage returned an incomplete result."));
        else resolve(uploaded as { secure_url: string; public_id: string });
      }).end(Buffer.from(bytes));
    });
    await AuditLog.create({
      tenantId,
      propertyId,
      actorUserId: new mongoose.Types.ObjectId(session.user.id),
      action: "inventory.room_image.uploaded",
      resourceType: "room_image",
      resourceId: result.public_id.slice(0, 200),
      outcome: "success",
    });
    return NextResponse.json({ url: result.secure_url }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Tenant room image upload failed", error);
    return NextResponse.json({ error: { message: "Image upload failed. Please try again." } }, { status: 502 });
  }
}
