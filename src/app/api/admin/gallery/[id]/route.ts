import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import GalleryImage, { type IGalleryImage } from "@/models/GalleryImage";
import { isRecord } from "@/lib/inputValidation";
import { v2 as cloudinary } from "cloudinary";
import { writeAuditLog } from "@/lib/writeAuditLog";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ALLOWED_CATEGORIES: IGalleryImage["category"][] = [
  "featured", "rooms", "bathroom", "exterior", "amenities", "pool", "other",
];

async function platformAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  if (!session.user.id || !mongoose.isValidObjectId(session.user.id)) {
    return { response: NextResponse.json({ error: "A valid platform administrator session is required." }, { status: 401 }) } as const;
  }
  return { actorUserId: new mongoose.Types.ObjectId(session.user.id) } as const;
}

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const auth = await platformAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid gallery image ID." }, { status: 400 });

  await dbConnect();
  const image = await GalleryImage.findById(id).select("_id publicId category").lean();
  if (!image) return NextResponse.json({ error: "Gallery image not found." }, { status: 404 });

  if (image.publicId) {
    try {
      const result = await cloudinary.uploader.destroy(image.publicId, { resource_type: "image" });
      if (result.result !== "ok" && result.result !== "not found") {
        return NextResponse.json({ error: "Cloudinary could not confirm image deletion. The gallery record was retained." }, { status: 502 });
      }
    } catch {
      return NextResponse.json({ error: "Cloudinary image deletion failed. The gallery record was retained." }, { status: 502 });
    }
  }

  const deleted = await GalleryImage.deleteOne({ _id: image._id });
  if (deleted.deletedCount !== 1) return NextResponse.json({ error: "Gallery image changed before deletion; refresh and retry." }, { status: 409 });
  await writeAuditLog({
    actorUserId: auth.actorUserId,
    action: "platform.gallery_image.deleted",
    resourceType: "gallery_image",
    resourceId: image._id.toString(),
    outcome: "success",
    metadata: { category: image.category, cloudinaryCleanupAttempted: Boolean(image.publicId) },
  });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: Context) {
  const auth = await platformAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: "Invalid gallery image ID." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 422 });
  if (Object.keys(body).some(key => key !== "category" && key !== "caption")) {
    return NextResponse.json({ error: "Only category and caption can be updated." }, { status: 422 });
  }

  const update: { category?: IGalleryImage["category"]; caption?: string } = {};
  if (body.category !== undefined) {
    if (typeof body.category !== "string" || !ALLOWED_CATEGORIES.includes(body.category as IGalleryImage["category"])) {
      return NextResponse.json({ error: "Choose a supported gallery category." }, { status: 422 });
    }
    update.category = body.category as IGalleryImage["category"];
  }
  if (body.caption !== undefined) {
    if (typeof body.caption !== "string" || body.caption.trim().length > 200) {
      return NextResponse.json({ error: "Image captions must be text with 200 characters or fewer." }, { status: 422 });
    }
    update.caption = body.caption.trim();
  }
  if (!Object.keys(update).length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });

  await dbConnect();
  const image = await GalleryImage.findByIdAndUpdate(id, { $set: update }, {
    new: true,
    runValidators: true,
  }).select("_id url caption category createdAt").lean();
  if (!image) return NextResponse.json({ error: "Gallery image not found." }, { status: 404 });

  await writeAuditLog({
    actorUserId: auth.actorUserId,
    action: "platform.gallery_image.updated",
    resourceType: "gallery_image",
    resourceId: image._id.toString(),
    outcome: "success",
    metadata: { changedFields: Object.keys(update) },
  });
  return NextResponse.json(image, { headers: { "Cache-Control": "private, no-store" } });
}
