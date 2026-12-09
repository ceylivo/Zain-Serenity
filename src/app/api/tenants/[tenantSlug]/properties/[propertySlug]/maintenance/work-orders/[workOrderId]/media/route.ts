import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { readLimitedFormData, RequestBodyTooLargeError } from "@/lib/readLimitedFormData";
import dbConnect from "@/lib/dbConnect";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string; workOrderId: string }> };
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

function imageMime(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return fail("UNAUTHENTICATED", "Authentication required", 401);
  const { tenantSlug, propertySlug, workOrderId } = await context.params;
  if (!mongoose.isValidObjectId(workOrderId)) return fail("INVALID_WORK_ORDER_ID", "A valid work order ID is required", 422);
  const access = await resolveTenantAccess({ userId, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Maintenance media upload access denied", 403);
  const propertyId = access.propertyId;
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return fail("MEDIA_STORAGE_UNAVAILABLE", "Image storage is not configured for this deployment.", 503);
  }
  let formData: FormData;
  try { formData = await readLimitedFormData(request, MAX_UPLOAD_BYTES + 256 * 1024); }
  catch (error) {
    if (error instanceof RequestBodyTooLargeError) return fail("UPLOAD_TOO_LARGE", "Upload request exceeds the 5 MB image limit.", 413);
    return fail("INVALID_UPLOAD", "A valid image upload is required.", 400);
  }
  const phase = formData.get("phase");
  if (phase !== "before" && phase !== "after") return fail("INVALID_PHASE", "Choose before or after repair media.", 422);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_UPLOAD_BYTES) return fail("INVALID_FILE", "Choose an image between 1 byte and 5 MB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = imageMime(bytes);
  if (!mimeType || file.type !== mimeType) return fail("INVALID_IMAGE", "Only valid JPEG, PNG and WebP images are accepted.", 415);
  await dbConnect();
  const order = await MaintenanceWorkOrder.findOne({ _id: workOrderId, tenantId: access.tenantId, propertyId }).select("_id").lean();
  if (!order) return fail("WORK_ORDER_NOT_FOUND", "Work order was not found in this property.", 404);

  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
  let uploaded: { secure_url: string; public_id: string };
  try {
    uploaded = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      cloudinary.uploader.upload_stream({
        folder: `zain-serenity/${access.tenantId.toString()}/${propertyId.toString()}/maintenance/${workOrderId}`,
        resource_type: "image",
        type: "authenticated",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        transformation: [{ width: 2000, height: 1600, crop: "limit" }, { quality: "auto", fetch_format: "auto" }],
      }, (error, result) => {
        if (error) reject(error);
        else if (!result?.secure_url || !result.public_id) reject(new Error("Image storage returned an incomplete result."));
        else resolve(result as { secure_url: string; public_id: string });
      }).end(Buffer.from(bytes));
    });
  } catch (error) {
    console.error("Maintenance image upload failed", error);
    return fail("MEDIA_UPLOAD_FAILED", "Image upload failed. Please retry.", 502);
  }

  const signedMediaUrl = cloudinary.url(uploaded.public_id, { secure: true, resource_type: "image", type: "authenticated", sign_url: true });
  const media = { phase, url: signedMediaUrl, publicId: uploaded.public_id, mimeType, sizeBytes: file.size, uploadedBy: new mongoose.Types.ObjectId(userId), uploadedAt: new Date() };
  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => {
      const updated = await MaintenanceWorkOrder.findOneAndUpdate(
        { _id: workOrderId, tenantId: access.tenantId, propertyId: access.propertyId },
        { $push: { media } },
        { new: true, session: dbSession },
      ).select("_id").lean();
      if (!updated) throw new Error("WORK_ORDER_NOT_FOUND");
      await AuditLog.create([{
        tenantId: access.tenantId, propertyId: access.propertyId,
        actorUserId: new mongoose.Types.ObjectId(userId),
        action: "maintenance.work_order.media_uploaded", resourceType: "maintenance_work_order",
        resourceId: workOrderId, outcome: "success",
        metadata: { phase, mimeType, sizeBytes: file.size, publicId: uploaded.public_id.slice(0, 200) },
      }], { session: dbSession });
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    try { await cloudinary.uploader.destroy(uploaded.public_id, { resource_type: "image", type: "authenticated" }); } catch (cleanupError) { console.error("Maintenance media orphan cleanup failed", cleanupError); }
    if (error instanceof Error && error.message === "WORK_ORDER_NOT_FOUND") return fail("WORK_ORDER_NOT_FOUND", "Work order was not found in this property.", 404);
    console.error("Maintenance media record failed", error);
    return fail("MEDIA_RECORD_FAILED", "Image could not be attached to the work order.", 503);
  } finally { await dbSession.endSession(); }
  return NextResponse.json({ data: { phase, url: signedMediaUrl, mimeType, sizeBytes: file.size, uploadedAt: media.uploadedAt } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
