import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import Room, { IRoom } from "@/models/Room";

const UPDATE_FIELDS = [
  "name", "description", "price", "image", "images", "capacity", "amenities",
  "status", "isFeatured", "isNewRoom", "view", "rating", "roomType", "bedType", "size", "discount",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function pickFields(input: Record<string, unknown>) {
  return Object.fromEntries(UPDATE_FIELDS.filter((field) => Object.hasOwn(input, field)).map((field) => [field, input[field]]));
}

function validate(data: Record<string, unknown>): string | null {
  if (Object.keys(data).length === 0) return "At least one supported room field is required.";
  if (data.name !== undefined && (typeof data.name !== "string" || !data.name.trim() || data.name.length > 120)) return "Invalid room name.";
  if (data.description !== undefined && (typeof data.description !== "string" || data.description.length > 5000)) return "Invalid room description.";
  if (data.price !== undefined && (typeof data.price !== "number" || !Number.isFinite(data.price) || data.price <= 0)) return "Room price must be positive.";
  if (data.capacity !== undefined && (typeof data.capacity !== "number" || !Number.isInteger(data.capacity) || data.capacity < 1 || data.capacity > 50)) return "Room capacity must be between 1 and 50.";
  if (data.discount !== undefined && (typeof data.discount !== "number" || !Number.isFinite(data.discount) || data.discount < 0 || data.discount > 100)) return "Discount must be between 0 and 100.";
  if (data.rating !== undefined && (typeof data.rating !== "number" || !Number.isFinite(data.rating) || data.rating < 0 || data.rating > 5)) return "Rating must be between 0 and 5.";
  if (data.status !== undefined && !["active", "inactive", "maintenance"].includes(String(data.status))) return "Invalid room status.";
  if (data.isFeatured !== undefined && typeof data.isFeatured !== "boolean") return "isFeatured must be a boolean.";
  if (data.isNewRoom !== undefined && typeof data.isNewRoom !== "boolean") return "isNewRoom must be a boolean.";
  if (data.images !== undefined && (!Array.isArray(data.images) || data.images.length > 20 || data.images.some((item) => typeof item !== "string" || item.length > 2048))) return "Invalid room images.";
  if (data.amenities !== undefined && (!Array.isArray(data.amenities) || data.amenities.length > 50 || data.amenities.some((item) => typeof item !== "string" || item.length > 100))) return "Invalid room amenities.";
  for (const key of ["image", "view", "roomType", "bedType", "size"] as const) {
    const value = data[key];
    if (value !== undefined && (typeof value !== "string" || value.length > 2048)) return `Invalid ${key}.`;
  }
  return null;
}

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return Boolean(session?.user && canManagePlatform(session.user));
}

async function roomIdFrom(context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return mongoose.isValidObjectId(id) ? id : null;
}

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = await roomIdFrom(context);
  if (!id) return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  await dbConnect();
  const room = await Room.findById(id).lean();
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  return NextResponse.json(room);
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = await roomIdFrom(context);
  if (!id) return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  const data = pickFields(body);
  const error = validate(data);
  if (error) return NextResponse.json({ error }, { status: 422 });
  await dbConnect();
  try {
    const room = await Room.findByIdAndUpdate(id, data as unknown as Partial<IRoom>, { new: true, runValidators: true });
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    return NextResponse.json(room);
  } catch {
    return NextResponse.json({ error: "Failed to update room." }, { status: 400 });
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  return PUT(req, context);
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = await roomIdFrom(context);
  if (!id) return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  await dbConnect();
  const room = await Room.findByIdAndUpdate(id, { $set: { status: "inactive", isFeatured: false } }, { new: true, runValidators: true });
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
