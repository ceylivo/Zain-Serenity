import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import GalleryImage, { type IGalleryImage } from "@/models/GalleryImage";
import { v2 as cloudinary } from "cloudinary";
import { readLimitedFormData, RequestBodyTooLargeError } from "@/lib/readLimitedFormData";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import { writeAuditLog } from "@/lib/writeAuditLog";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const runtime = "nodejs";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_CATEGORIES: IGalleryImage["category"][] = [
  "featured", "rooms", "bathroom", "exterior", "amenities", "pool", "other",
];

function detectImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

async function platformAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  if (!session.user.id || !mongoose.isValidObjectId(session.user.id)) {
    return { response: NextResponse.json({ error: "A valid platform administrator session is required." }, { status: 401 }) } as const;
  }
  return { userId: session.user.id, actorUserId: new mongoose.Types.ObjectId(session.user.id) } as const;
}

export async function GET() {
  const auth = await platformAdmin();
  if ("response" in auth) return auth.response;
  await dbConnect();
  const [images, total] = await Promise.all([
    GalleryImage.find({})
      .select("_id url caption category createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(500)
      .lean(),
    GalleryImage.countDocuments({}),
  ]);
  return NextResponse.json(images, { headers: {
    "Cache-Control": "private, no-store",
    "X-Gallery-Truncated": total > 500 ? "true" : "false",
    "X-Gallery-Total": String(total),
  } });
}

export async function POST(request: Request) {
  const auth = await platformAdmin();
  if ("response" in auth) return auth.response;
  const limited = await rateLimit("platform-gallery-upload:" + auth.userId, 15, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Gallery upload rate limit reached." }, { status: 429 });

  let formData: FormData;
  try {
    formData = await readLimitedFormData(request, MAX_UPLOAD_BYTES + 256 * 1024);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return NextResponse.json({ error: "Upload request exceeds the 5 MB image limit." }, { status: 413 });
    return NextResponse.json({ error: "A valid multipart upload is required." }, { status: 400 });
  }

  const file = formData.get("file");
  const captionValue = formData.get("caption");
  const categoryValue = formData.get("category");
  const caption = typeof captionValue === "string" ? captionValue.trim() : "";
  const category = typeof categoryValue === "string" && categoryValue.trim() ? categoryValue.trim() : "other";
  if (caption.length > 200) return NextResponse.json({ error: "Image captions must be 200 characters or fewer." }, { status: 422 });
  if (!ALLOWED_CATEGORIES.includes(category as IGalleryImage["category"])) {
    return NextResponse.json({ error: "Choose a supported gallery category." }, { status: 422 });
  }
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "A non-empty image file is required." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Image must be 5 MB or smaller." }, { status: 413 });

  let publicId: string | undefined;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detectedType = detectImageType(bytes);
    if (!detectedType || file.type !== detectedType) return NextResponse.json({ error: "Only valid JPEG, PNG and WebP images are accepted." }, { status: 415 });
    const buffer = Buffer.from(bytes);
    const uploaded = await new Promise<{ secureUrl: string; publicId: string }>((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "guesthouse-gallery", resource_type: "image", allowed_formats: ["jpg", "jpeg", "png", "webp"], max_file_size: MAX_UPLOAD_BYTES },
        (error, result) => {
          if (error) return reject(error);
          if (!result?.secure_url || !result.public_id) return reject(new Error("Cloudinary did not return a complete image record."));
          resolve({ secureUrl: result.secure_url, publicId: result.public_id });
        },
      ).end(buffer);
    });
    publicId = uploaded.publicId;
    await dbConnect();
    const image = await GalleryImage.create({
      url: uploaded.secureUrl,
      publicId: uploaded.publicId,
      caption,
      category: category as IGalleryImage["category"],
      uploadedBy: auth.userId,
    });
    await writeAuditLog({
      actorUserId: auth.actorUserId,
      action: "platform.gallery_image.created",
      resourceType: "gallery_image",
      resourceId: image._id.toString(),
      outcome: "success",
      metadata: { category, hasCaption: Boolean(caption) },
    });
    return NextResponse.json({
      _id: image._id,
      url: image.url,
      caption: image.caption,
      category: image.category,
      createdAt: image.createdAt,
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (publicId) await cloudinary.uploader.destroy(publicId, { resource_type: "image" }).catch(() => null);
    console.error("Gallery image upload failed", error);
    return NextResponse.json({ error: "Upload failed. No gallery record was created." }, { status: 500 });
  }
}
