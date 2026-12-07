import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import GalleryImage, { IGalleryImage } from "@/models/GalleryImage";
import { v2 as cloudinary } from "cloudinary";
import { readLimitedFormData, RequestBodyTooLargeError } from "@/lib/readLimitedFormData";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function detectImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

const ALLOWED_CATEGORIES: IGalleryImage["category"][] = [
  "featured", "rooms", "bathroom", "exterior", "amenities", "pool", "other",
];

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await dbConnect();
  const images = await GalleryImage.find({}).sort({ createdAt: -1 }).lean();
  return NextResponse.json(images);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let formData: FormData;
  try { formData = await readLimitedFormData(req, MAX_UPLOAD_BYTES + 256 * 1024); }
  catch (error) {
    if (error instanceof RequestBodyTooLargeError) return NextResponse.json({ error: "Upload request exceeds the 5 MB image limit." }, { status: 413 });
    return NextResponse.json({ error: "A valid multipart upload is required." }, { status: 400 });
  }
  const file = formData.get("file");
  const captionValue = formData.get("caption");
  const caption = typeof captionValue === "string" ? captionValue.trim().slice(0, 200) : "";
  let category = (formData.get("category") as string) || "other";

  // Validate and cast category
  if (!ALLOWED_CATEGORIES.includes(category as any)) {
    category = "other";
  }
  const finalCategory = category as IGalleryImage["category"];

  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "A non-empty image file is required." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Image must be 5 MB or smaller." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detectedType = detectImageType(bytes);
  if (!detectedType || file.type !== detectedType) return NextResponse.json({ error: "Only valid JPEG, PNG and WebP images are accepted." }, { status: 415 });
  const buffer = Buffer.from(bytes);

  try {
    const result = await new Promise<any>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: "guesthouse-gallery" }, (error, result) => {
          if (error) reject(error);
          else resolve(result);
        })
        .end(buffer);
    });

    await dbConnect();
    const image = await GalleryImage.create({
      url: result.secure_url,
      caption,
      category: finalCategory,
      uploadedBy: session.user.id,
    });

    return NextResponse.json(image, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}