import mongoose from "mongoose";
import dbConnect from "./dbConnect";
import Booking from "@/models/Booking";

export async function isRoomAvailable(
  roomId: string,
  checkIn: Date,
  checkOut: Date,
  session?: mongoose.ClientSession
): Promise<boolean> {
  await dbConnect();
  let query = Booking.findOne({
    roomId,
    status: { $ne: "cancelled" },
    checkIn: { $lt: checkOut },
    checkOut: { $gt: checkIn },
  });
  if (session) query = query.session(session);
  const overlappingBooking = await query;
  return !overlappingBooking;
}
