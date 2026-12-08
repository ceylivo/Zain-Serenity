import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import { sumMinorUnits, fromMinorUnits } from "@/lib/money";
import { writeAuditLog } from "@/lib/writeAuditLog";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import BookingGroup from "@/models/BookingGroup";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });
class GroupError extends Error { constructor(readonly code: string, message: string, readonly status: number) { super(message); } }

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "booking:update" });
  if (!access.ok) return fail("FORBIDDEN", "Booking update permission is required.", access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403);
  if (!["tenant_owner", "property_manager", "booking_manager"].includes(access.role)) return fail("FORBIDDEN", "Only owners, property managers and booking managers can group reservations.", 403);
  if (!access.propertyId) return fail("PROPERTY_REQUIRED", "A property context is required.", 400);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body) || !Array.isArray(body.bookingIds) || body.bookingIds.length < 2 || body.bookingIds.length > 20) {
    return fail("INVALID_GROUP", "Select between 2 and 20 bookings to create a group reservation.", 422);
  }
  const rawIds: unknown[] = body.bookingIds;
  const parsedIds = rawIds.map(value => typeof value === "string" ? value : null);
  if (parsedIds.some(value => value === null || !mongoose.isValidObjectId(value))) return fail("INVALID_GROUP", "Every booking reference must be a valid booking ID.", 422);
  const uniqueIds = [...new Set((parsedIds as string[]).map(value => value.toLowerCase()))];
  if (uniqueIds.length !== rawIds.length) return fail("DUPLICATE_BOOKINGS", "A booking can only appear once in a group.", 422);
  await dbConnect();
  const transaction = await mongoose.startSession();
  let result: Record<string, unknown> | null = null;
  try {
    await transaction.withTransaction(async () => {
      const ids = uniqueIds.map(value => new mongoose.Types.ObjectId(value));
      const bookings = await Booking.find({
        _id: { $in: ids }, tenantId: access.tenantId, propertyId: access.propertyId,
        status: { $in: ["pending", "confirmed", "checked_in"] },
        groupId: { $exists: false }, groupReference: { $exists: false },
      }).session(transaction).lean();
      if (bookings.length !== ids.length) throw new GroupError("BOOKING_SELECTION_CHANGED", "One or more selected bookings are unavailable, already grouped or outside this property.", 409);
      const first = bookings[0];
      if (!first) throw new GroupError("INVALID_GROUP", "Select at least two eligible bookings.", 422);
      const checkInTime = new Date(first.checkIn).getTime();
      const checkOutTime = new Date(first.checkOut).getTime();
      const currency = first.currency?.toUpperCase();
      if (!currency || !/^[A-Z]{3}$/.test(currency)) throw new GroupError("CURRENCY_REQUIRED", "All selected bookings must have an explicit supported currency.", 422);
      const sameGroup = bookings.every(item =>
        item.userId === first.userId &&
        new Date(item.checkIn).getTime() === checkInTime &&
        new Date(item.checkOut).getTime() === checkOutTime &&
        item.currency?.toUpperCase() === currency
      );
      if (!sameGroup) throw new GroupError("GROUP_MISMATCH", "Bookings must belong to the same guest, have identical stay dates and use the same currency.", 422);
      let totalMinor: number;
      try { totalMinor = sumMinorUnits(bookings.map(item => item.totalPrice), currency); }
      catch { throw new GroupError("INVALID_GROUP_TOTAL", "The selected booking totals cannot be combined at this currency's precision.", 422); }
      const groupReference = "GRP-" + randomBytes(6).toString("hex").toUpperCase();
      const [created] = await BookingGroup.create([{
        tenantId: access.tenantId, propertyId: access.propertyId,
        groupReference, guestUserId: first.userId, bookingIds: ids,
        checkIn: first.checkIn, checkOut: first.checkOut, currency,
        totalPrice: fromMinorUnits(totalMinor, currency),
        guests: bookings.reduce((sum, item) => sum + item.guests, 0),
        children: bookings.reduce((sum, item) => sum + (item.children ?? 0), 0),
        status: "active", createdByUserId: new mongoose.Types.ObjectId(session.user.id),
      }], { session: transaction });
      if (!created) throw new GroupError("GROUP_CREATE_FAILED", "The group reservation could not be created.", 500);
      const updated = await Booking.updateMany(
        { _id: { $in: ids }, tenantId: access.tenantId, propertyId: access.propertyId, groupId: { $exists: false }, groupReference: { $exists: false } },
        { $set: { groupId: created._id, groupReference } },
        { session: transaction },
      );
      if (updated.modifiedCount !== ids.length) throw new GroupError("BOOKING_SELECTION_CHANGED", "The booking selection changed during group creation. Nothing was grouped.", 409);
      await writeAuditLog({
        tenantId: access.tenantId, propertyId: access.propertyId,
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "booking.group_created", resourceType: "booking_group", resourceId: created._id.toString(),
        outcome: "success", metadata: { groupReference, bookingCount: ids.length, currency, totalMinor },
      }, { session: transaction, required: true });
      result = {
        id: created._id.toString(), groupReference, bookingCount: ids.length,
        checkIn: first.checkIn, checkOut: first.checkOut, currency,
        totalPrice: fromMinorUnits(totalMinor, currency),
        guests: bookings.reduce((sum, item) => sum + item.guests, 0),
        children: bookings.reduce((sum, item) => sum + (item.children ?? 0), 0),
      };
    });
  } catch (error) {
    if (error instanceof GroupError) return fail(error.code, error.message, error.status);
    if (isRecord(error) && error.code === 11000) return fail("GROUP_REFERENCE_CONFLICT", "A group reference conflict occurred. Please retry.", 409);
    console.error("Group reservation transaction failed", error);
    return fail("GROUP_CREATE_FAILED", "The group reservation could not be created.", 500);
  } finally {
    await transaction.endSession();
  }
  if (!result) return fail("GROUP_CREATE_FAILED", "The group reservation could not be created.", 500);
  return NextResponse.json({ data: result }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
