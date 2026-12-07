import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  }
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  let input: unknown;
  try { input = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }
  const body = input as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (body.role !== undefined) {
    if (body.role !== "admin" && body.role !== "customer") {
      return NextResponse.json({ error: "Invalid legacy account role." }, { status: 422 });
    }
    update.role = body.role;
  }
  if (body.isVerified !== undefined) {
    if (typeof body.isVerified !== "boolean") {
      return NextResponse.json({ error: "isVerified must be a boolean." }, { status: 422 });
    }
    update.isVerified = body.isVerified;
  }
  if (!Object.keys(update).length) {
    return NextResponse.json({ error: "No supported user fields were supplied." }, { status: 422 });
  }
  await dbConnect();
  const updateOperation: Record<string, unknown> = { $set: update };
  if (body.isVerified === false) updateOperation.$inc = { tokenVersion: 1 };
  const user = await User.findByIdAndUpdate(id, updateOperation, {
    new: true, runValidators: true,
  }).select("_id name email role platformRole isVerified createdAt");
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  return NextResponse.json(user);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  }
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (session.user.id === id) {
    return NextResponse.json({ error: "You cannot delete your own platform-owner account." }, { status: 409 });
  }
  await dbConnect();
  const user = await User.findById(id).select("_id");
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  // Preserve historical booking/payment/membership references and revoke sessions.
  await User.updateOne(
    { _id: user._id },
    {
      $set: { isVerified: false },
      $inc: { tokenVersion: 1 },
      $unset: { verificationToken: 1, verificationTokenExpiry: 1, resetToken: 1, resetTokenExpiry: 1 },
    },
  );
  return NextResponse.json({ success: true, deactivated: true });
}
