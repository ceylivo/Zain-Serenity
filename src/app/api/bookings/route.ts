import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Room from "@/models/Room";
import User from "@/models/User";
import { isRoomAvailable } from "@/lib/checkAvailability";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const { roomId, checkIn, checkOut, guests, children, specialRequests } = input;
  if (typeof roomId !== "string" || !mongoose.isValidObjectId(roomId) ||
      typeof checkIn !== "string" || typeof checkOut !== "string" ||
      !Number.isInteger(guests) || (guests as number) < 1 || (guests as number) > 50 ||
      (children !== undefined && (!Number.isInteger(children) || (children as number) < 0 || (children as number) > 50)) ||
      (specialRequests !== undefined && (typeof specialRequests !== "string" || specialRequests.length > 2000))) {
    return NextResponse.json({ error: "Invalid booking details." }, { status: 400 });
  }

  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
      start < today || end <= start ||
      start.toISOString().slice(0, 10) !== checkIn.slice(0, 10) ||
      end.toISOString().slice(0, 10) !== checkOut.slice(0, 10)) {
    return NextResponse.json({ error: "Please select valid future check-in and check-out dates." }, { status: 400 });
  }

  await dbConnect();
  const [room, user] = await Promise.all([
    Room.findOne({ _id: roomId, status: "active" }).lean(),
    User.findById(session.user.id).select("_id").lean(),
  ]);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!room) return NextResponse.json({ error: "Room not available." }, { status: 404 });
  const sessionDb = await mongoose.startSession();
  const bookingResult: { value: Record<string, unknown> | null } = { value: null };
  try {
    await sessionDb.withTransaction(async () => {
      // Serialize all legacy bookings for this room. Concurrent requests write the
      // same room document, forcing one transaction to retry against fresh inventory.
      const lockedRoom = await Room.findOneAndUpdate(
        { _id: roomId, status: "active" },
        { $inc: { bookingLockVersion: 1 } },
        { new: true, session: sessionDb }
      );
      if (!lockedRoom) throw new Error("ROOM_UNAVAILABLE");
      if ((guests as number) > lockedRoom.capacity) throw new Error("GUEST_CAPACITY_EXCEEDED");
      if (!Number.isFinite(lockedRoom.price) || lockedRoom.price <= 0) throw new Error("ROOM_PRICE_INVALID");

      const nights = Math.round((Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) -
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) / 86_400_000);
      if (!Number.isInteger(nights) || nights < 1 || nights > 365) throw new Error("INVALID_STAY_LENGTH");

      const discountPercent = Number.isFinite(lockedRoom.discount) ? Math.min(100, Math.max(0, lockedRoom.discount ?? 0)) : 0;
      const nightlyMinor = Math.round(lockedRoom.price * 100 * (1 - discountPercent / 100));
      const totalMinor = nightlyMinor * nights;
      if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) throw new Error("INVALID_BOOKING_AMOUNT");

      const available = await isRoomAvailable(roomId, start, end, sessionDb);
      if (!available) throw new Error("ROOM_DATE_CONFLICT");

      const [created] = await Booking.create([{
        userId: session.user.id,
        roomId,
        checkIn: start,
        checkOut: end,
        guests: guests as number,
        children: (children ?? 0) as number,
        totalPrice: totalMinor / 100,
        specialRequests: typeof specialRequests === "string" ? specialRequests.trim() : "",
      }], { session: sessionDb });
      bookingResult.value = created.toObject() as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "ROOM_UNAVAILABLE") return NextResponse.json({ error: "Room not available." }, { status: 404 });
    if (message === "GUEST_CAPACITY_EXCEEDED") return NextResponse.json({ error: "Guest count exceeds this room's capacity." }, { status: 400 });
    if (message === "ROOM_PRICE_INVALID" || message === "INVALID_BOOKING_AMOUNT") return NextResponse.json({ error: "This room cannot currently be booked." }, { status: 409 });
    if (message === "INVALID_STAY_LENGTH") return NextResponse.json({ error: "Stay must be between 1 and 365 nights." }, { status: 400 });
    if (message === "ROOM_DATE_CONFLICT") return NextResponse.json({ error: "Room not available for selected dates." }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "Room not available for selected dates." }, { status: 409 });
    }
    throw error;
  } finally {
    await sessionDb.endSession();
  }
  if (!bookingResult.value) return NextResponse.json({ error: "Unable to create booking." }, { status: 409 });

  return NextResponse.json(bookingResult.value, { status: 201 });
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();

  if (session.user.role === "admin") {
    // This legacy endpoint is not tenant-contextualized. Keep it restricted to legacy\n    // bookings without a tenant so platform-wide reads cannot expose SaaS tenant data.\n    const allBookings = await Booking.find({ tenantId: null }).sort({ createdAt: -1 }).limit(500).lean();
    const roomIds: string[] = [...new Set(allBookings.map((b) => b.roomId))];
    const userIds: string[] = [...new Set(allBookings.map((b) => b.userId))];
    const rooms = await Room.find({ _id: { $in: roomIds } }, "name").lean();
    const users = await User.find({ _id: { $in: userIds } }, "email").lean();
    const roomMap: Record<string, string> = {};
    rooms.forEach((r) => (roomMap[r._id.toString()] = r.name));
    const userMap: Record<string, string> = {};
    users.forEach((u) => (userMap[u._id.toString()] = u.email));
    return NextResponse.json(allBookings.map((b) => ({
      ...b,
      roomName: roomMap[b.roomId] || "Deleted Room",
      userEmail: userMap[b.userId] || "Unknown User",
    })));
  }

  const userBookings = await Booking.find({ userId: session.user.id })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const roomIds: string[] = [...new Set(userBookings.map((b) => b.roomId))];
  const rooms = await Room.find({ _id: { $in: roomIds } }, "name").lean();
  const roomMap: Record<string, string> = {};
  rooms.forEach((r) => (roomMap[r._id.toString()] = r.name));
  return NextResponse.json(userBookings.map((b) => ({
    ...b,
    roomName: roomMap[b.roomId] || "Deleted Room",
  })));
}
