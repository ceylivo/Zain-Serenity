import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import Room, { IRoom } from "@/models/Room";

const CREATE_FIELDS = [
  "name", "description", "price", "image", "images", "capacity", "amenities",
  "status", "isFeatured", "isNewRoom", "view", "rating", "roomType", "bedType", "size", "discount",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function pickFields(input: Record<string, unknown>, fields: readonly string[]) {
  return Object.fromEntries(fields.filter((field) => Object.hasOwn(input, field)).map((field) => [field, input[field]]));
}

function invalidRoomData(data: Record<string, unknown>, creating: boolean): string | null {
  if (creating && (typeof data.name !== "string" || !data.name.trim() ||
      typeof data.description !== "string" || !data.description.trim() ||
      typeof data.image !== "string" || !data.image.trim() ||
      typeof data.price !== "number" || !Number.isFinite(data.price) || data.price <= 0)) {
    return "Name, description, image and a positive price are required.";
  }
  if (data.name !== undefined && (typeof data.name !== "string" || !data.name.trim() || data.name.length > 120)) return "Invalid room name.";
  if (data.description !== undefined && (typeof data.description !== "string" || data.description.length > 5000)) return "Invalid room description.";
  if (data.price !== undefined && (typeof data.price !== "number" || !Number.isFinite(data.price) || data.price <= 0)) return "Room price must be positive.";
  if (data.capacity !== undefined && (!Number.isInteger(data.capacity) || (data.capacity as number) < 1 || (data.capacity as number) > 50)) return "Room capacity must be between 1 and 50.";
  if (data.discount !== undefined && (typeof data.discount !== "number" || !Number.isFinite(data.discount) || data.discount < 0 || data.discount > 100)) return "Discount must be between 0 and 100.";
  if (data.rating !== undefined && (typeof data.rating !== "number" || !Number.isFinite(data.rating) || data.rating < 0 || data.rating > 5)) return "Rating must be between 0 and 5.";
  if (data.status !== undefined && !["active", "inactive", "maintenance"].includes(String(data.status))) return "Invalid room status.";
  if (data.isFeatured !== undefined && typeof data.isFeatured !== "boolean") return "isFeatured must be a boolean.";
  if (data.isNewRoom !== undefined && typeof data.isNewRoom !== "boolean") return "isNewRoom must be a boolean.";
  if (data.images !== undefined && (!Array.isArray(data.images) || data.images.length > 20 || data.images.some((item) => typeof item !== "string" || item.length > 2048))) return "Invalid room images.";
  if (data.amenities !== undefined && (!Array.isArray(data.amenities) || data.amenities.length > 50 || data.amenities.some((item) => typeof item !== "string" || item.length > 100))) return "Invalid room amenities.";
  return null;
}

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return Boolean(session?.user && canManagePlatform(session.user));
}

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(params.get("limit") ?? "10", 10) || 10));
  await dbConnect();
  const rooms = await Room.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
  return NextResponse.json(rooms);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  const data = pickFields(body, CREATE_FIELDS);
  const validationError = invalidRoomData(data, true);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 422 });
  await dbConnect();
  try {
    const roomData = {
      ...data,
      status: data.status ?? "active",
      isFeatured: data.isFeatured ?? false,
      isNewRoom: data.isNewRoom ?? true,
    } as Partial<IRoom>;
    const room = await Room.create(roomData);
    return NextResponse.json(room, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create room." }, { status: 400 });
  }
}
