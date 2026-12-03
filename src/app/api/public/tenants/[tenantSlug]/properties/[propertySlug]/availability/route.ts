import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isValidDateOnly, readString } from "@/lib/inputValidation";
import RoomType from "@/models/RoomType";
import InventoryDay from "@/models/InventoryDay";
import Booking from "@/models/Booking";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };

function addDays(value: string, amount: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request, context: Context) {
  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) {
    const status = property.reason === "tenant_unavailable" ? 403 : 404;
    return NextResponse.json({ error: { code: property.reason.toUpperCase(), message: "This property is not available." } }, { status });
  }

  const url = new URL(request.url);
  const startDate = readString(url.searchParams.get("startDate"), { min: 10, max: 10 });
  const endDate = readString(url.searchParams.get("endDate"), { min: 10, max: 10 });
  if (!startDate || !endDate || !isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Valid startDate and endDate (YYYY-MM-DD) are required." } }, { status: 422 });
  }
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const endExclusive = new Date(`${addDays(endDate, 1)}T00:00:00.000Z`);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (days < 1 || days > 31) {
    return NextResponse.json({ error: { code: "INVALID_DATE_RANGE", message: "Availability ranges must contain between 1 and 31 days." } }, { status: 422 });
  }

  await dbConnect();
  const scope = { tenantId: property.tenantId, propertyId: property.propertyId };
  const [roomTypes, inventory, bookings] = await Promise.all([
    RoomType.find({ ...scope, status: "active" }).select("_id inventoryCount").lean(),
    InventoryDay.find({ ...scope, date: { $gte: startDate, $lte: endDate } })
      .select("roomTypeId date totalRooms availableRooms reservedRooms blockedRooms").lean(),
    Booking.find({
      ...scope,
      status: { $in: ["pending", "confirmed", "checked_in"] },
      checkIn: { $lt: endExclusive },
      checkOut: { $gt: start },
    }).select("roomTypeId checkIn checkOut").lean(),
  ]);

  const inventoryByKey = new Map(inventory.map((item) => [`${item.roomTypeId.toString()}:${item.date}`, item]));
  const dates = Array.from({ length: days }, (_, index) => addDays(startDate, index));
  const data = roomTypes.map((roomType) => {
    const nightly = dates.map((date) => {
      const day = inventoryByKey.get(`${roomType._id.toString()}:${date}`);
      const totalRooms = day?.totalRooms ?? roomType.inventoryCount;
      const reservedRooms = Math.max(
        day?.reservedRooms ?? 0,
        bookings.filter((booking) =>
          booking.roomTypeId?.toString() === roomType._id.toString() &&
          booking.checkIn.toISOString().slice(0, 10) <= date &&
          booking.checkOut.toISOString().slice(0, 10) > date
        ).length
      );
      const blockedRooms = day?.blockedRooms ?? 0;
      const inventoryConsistent = !day || (
        [day.totalRooms, day.availableRooms, day.reservedRooms, day.blockedRooms].every(Number.isSafeInteger) &&
        day.totalRooms >= 0 &&
        day.availableRooms >= 0 &&
        day.reservedRooms >= 0 &&
        day.blockedRooms >= 0 &&
        Number.isSafeInteger(day.availableRooms + day.reservedRooms + day.blockedRooms) &&
        day.availableRooms + day.reservedRooms + day.blockedRooms <= day.totalRooms
      );
      return {
        date,
        inventoryConsistent,
        availableRooms: inventoryConsistent ? Math.max(0, Math.min(
          day?.availableRooms ?? totalRooms,
          totalRooms - reservedRooms - blockedRooms
        )) : 0,
      };
    });
    return {
      roomTypeId: roomType._id.toString(),
      available: nightly.every((night) => night.inventoryConsistent && night.availableRooms > 0),
      minimumAvailable: Math.min(...nightly.map((night) => night.availableRooms)),
      nights: nightly,
    };
  });
  return NextResponse.json({ data: { startDate, endDate, roomTypes: data } }, {
    headers: { "Cache-Control": "no-store" },
  });
}
