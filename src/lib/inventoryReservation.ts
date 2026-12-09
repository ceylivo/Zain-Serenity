import "server-only";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import InventoryDay from "@/models/InventoryDay";
import RoomType from "@/models/RoomType";
import Booking from "@/models/Booking";
import Membership from "@/models/Membership";
import Notification from "@/models/Notification";
import RatePlan from "@/models/RatePlan";
import RateCalendarOverride from "@/models/RateCalendarOverride";
import Promotion from "@/models/Promotion";
import PromotionRedemption from "@/models/PromotionRedemption";
import { calculatePromotionDiscount } from "@/lib/promotionPricing";
import { fromMinorUnits, normalizeMoney, percentageOfMinorUnits, toMinorUnits } from "@/lib/money";
import { getDateKeyInTimeZone } from "@/lib/propertyTime";

export class InventoryReservationError extends Error {
  constructor(message: string, public readonly code: "INVALID_STAY" | "ROOM_TYPE_UNAVAILABLE" | "RATE_PLAN_UNAVAILABLE" | "INSUFFICIENT_INVENTORY" | "INVENTORY_INCONSISTENT" | "TRANSACTION_UNAVAILABLE" | "RESERVATION_FAILED" | "PROMOTION_INVALID" | "PROMOTION_LIMIT_REACHED") {
    super(message);
    this.name = "InventoryReservationError";
  }
}
export interface CreateInventoryBookingInput {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  userId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: Date;
  checkOut: Date;
  timezone: string;
  guests: number;
  children: number;
  specialRequests?: string;
  promotionCode?: string;
  bookingSource?: "online" | "walk_in" | "phone" | "whatsapp" | "other_channel";
  guestContact?: { name: string; email?: string; phone?: string };
  createdByUserId?: string;
}
function dateKey(date: Date): string { return date.toISOString().slice(0, 10); }
function getNights(start: Date, end: Date): string[] {
  const days: string[] = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  while (cursor.getTime() < last) { days.push(dateKey(cursor)); cursor.setUTCDate(cursor.getUTCDate() + 1); }
  return days;
}

export async function createInventoryBooking(input: CreateInventoryBookingInput) {
  if (!mongoose.isValidObjectId(input.userId) || !mongoose.isValidObjectId(input.roomTypeId) || !mongoose.isValidObjectId(input.ratePlanId) ||
      !Number.isInteger(input.guests) || input.guests < 1 || !Number.isInteger(input.children) || input.children < 0 ||
      !Number.isFinite(input.checkIn.getTime()) || !Number.isFinite(input.checkOut.getTime()) || input.checkOut <= input.checkIn) {
    throw new InventoryReservationError("The requested stay or guest details are invalid.", "INVALID_STAY");
  }
  let propertyToday: string;
  try {
    propertyToday = getDateKeyInTimeZone(new Date(), input.timezone);
  } catch {
    throw new InventoryReservationError("The property time zone is invalid.", "INVALID_STAY");
  }
  if (dateKey(input.checkIn) < propertyToday) {
    throw new InventoryReservationError("Check-in must be today or a future date in the property time zone.", "INVALID_STAY");
  }

  const nights = getNights(input.checkIn, input.checkOut);
  if (nights.length < 1 || nights.length > 90) throw new InventoryReservationError("Stays must be between 1 and 90 nights.", "INVALID_STAY");

  await dbConnect();
  const roomTypeId = new mongoose.Types.ObjectId(input.roomTypeId);
  const ratePlanId = new mongoose.Types.ObjectId(input.ratePlanId);
  const roomType = await RoomType.findOne({ _id: roomTypeId, tenantId: input.tenantId, propertyId: input.propertyId, status: "active" }).lean();
  if (!roomType) throw new InventoryReservationError("Room type is not available.", "ROOM_TYPE_UNAVAILABLE");
  if (input.guests > roomType.maxAdults || input.children > roomType.maxChildren) {
    throw new InventoryReservationError("Guest count exceeds this room type's occupancy limit.", "INVALID_STAY");
  }
  const rate = await RatePlan.findOne({ _id: ratePlanId, tenantId: input.tenantId, propertyId: input.propertyId, roomTypeId, isActive: true }).lean();
  if (!rate || nights.length < rate.minimumNights || (rate.maximumNights && nights.length > rate.maximumNights)) {
    throw new InventoryReservationError("Rate plan is unavailable for these dates.", "RATE_PLAN_UNAVAILABLE");
  }
  const normalizedPromotionCode = input.promotionCode?.trim().toUpperCase() ?? "";
  if (normalizedPromotionCode && !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(normalizedPromotionCode)) {
    throw new InventoryReservationError("Promotion code is invalid.", "PROMOTION_INVALID");
  }
  const promotion = normalizedPromotionCode
    ? await Promotion.findOne({
        tenantId: input.tenantId, propertyId: input.propertyId, code: normalizedPromotionCode,
        status: "active", startsAt: { $lte: new Date() }, endsAt: { $gt: new Date() },
      }).lean()
    : null;
  if (normalizedPromotionCode && !promotion) {
    throw new InventoryReservationError("This promotion code is invalid or no longer active.", "PROMOTION_INVALID");
  }
  if (promotion && (
    promotion.currency !== rate.currency ||
    (promotion.roomTypeIds.length > 0 && !promotion.roomTypeIds.some((id) => id.equals(roomTypeId))) ||
    (promotion.ratePlanIds.length > 0 && !promotion.ratePlanIds.some((id) => id.equals(ratePlanId))) ||
    (promotion.usageLimit !== undefined && promotion.redemptionCount >= promotion.usageLimit)
  )) {
    throw new InventoryReservationError("This promotion is not available for the selected stay.", promotion.usageLimit !== undefined && promotion.redemptionCount >= promotion.usageLimit ? "PROMOTION_LIMIT_REACHED" : "PROMOTION_INVALID");
  }

  let subtotal: number;
  let taxes: number;
  let discount: number;
  let total: number;
  let nightlyRates: { date: string; amount: number }[] = [];
  try {
    const baseNightlyMinor = toMinorUnits(rate.nightlyRate, rate.currency);
    if (baseNightlyMinor < 0) throw new RangeError("Nightly rate cannot be negative.");
    const overrides = await RateCalendarOverride.find({
      tenantId: input.tenantId, propertyId: input.propertyId, ratePlanId, date: { $in: nights },
    }).select("date nightlyRateMinor currency").lean();
    const overrideByDate = new Map(overrides.map(item => [item.date, item]));
    const nightlyAmounts = nights.map(date => {
      const override = overrideByDate.get(date);
      if (override && override.currency !== rate.currency) throw new RangeError("Rate calendar currency no longer matches the rate plan.");
      return { date, amountMinor: override?.nightlyRateMinor ?? baseNightlyMinor };
    });
    const subtotalMinor = nightlyAmounts.reduce((sum, item) => sum + item.amountMinor, 0);
    if (!Number.isSafeInteger(subtotalMinor) || nightlyAmounts.some(item => !Number.isSafeInteger(item.amountMinor) || item.amountMinor < 0)) throw new RangeError("Stay amount exceeds the safe calculation range.");
    nightlyRates = nightlyAmounts.map(item => ({ date: item.date, amount: fromMinorUnits(item.amountMinor, rate.currency) }));
    const promotionPrice = promotion
      ? calculatePromotionDiscount(subtotalMinor, {
          discountType: promotion.discountType, value: promotion.value,
          maxDiscount: promotion.maxDiscount, minimumSubtotal: promotion.minimumSubtotal,
          currency: rate.currency,
        })
      : { discountMinor: 0, taxableSubtotalMinor: subtotalMinor, discount: 0 };
    const taxMinor = percentageOfMinorUnits(promotionPrice.taxableSubtotalMinor, rate.taxRatePercent);
    if (!Number.isSafeInteger(taxMinor)) throw new RangeError("Tax amount exceeds the safe calculation range.");
    subtotal = normalizeMoney(fromMinorUnits(subtotalMinor, rate.currency), rate.currency);
    discount = fromMinorUnits(promotionPrice.discountMinor, rate.currency);
    taxes = fromMinorUnits(taxMinor, rate.currency);
    total = fromMinorUnits(promotionPrice.taxableSubtotalMinor + taxMinor, rate.currency);
    if (total <= 0) throw new RangeError("Promotion cannot reduce a reservation to a zero-value stay.");
  } catch (error) {
    if (promotion && error instanceof RangeError) {
      throw new InventoryReservationError("Promotion does not apply to this booking amount.", "PROMOTION_INVALID");
    }
    throw new InventoryReservationError("Rate plan amount or currency precision is invalid.", "RATE_PLAN_UNAVAILABLE");
  }

  // Materialize each inventory day before opening the transaction. The unique
  // tenant/property/roomType/date index resolves concurrent first-booking upserts.
  for (const date of nights) {
    try {
      await InventoryDay.updateOne(
        { tenantId: input.tenantId, propertyId: input.propertyId, roomTypeId, date },
        { $setOnInsert: {
          tenantId: input.tenantId, propertyId: input.propertyId, roomTypeId, date,
          totalRooms: roomType.inventoryCount, availableRooms: roomType.inventoryCount,
          reservedRooms: 0, blockedRooms: 0,
        } },
        { upsert: true }
      );
    } catch (error) {
      if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) {
        throw error;
      }
    }
  }

  const session = await mongoose.startSession();
  let bookingId: mongoose.Types.ObjectId | null = null;

  try {
    await session.withTransaction(async () => {
      if (promotion) {
        const now = new Date();
        const claimedPromotion = await Promotion.findOneAndUpdate({
          _id: promotion._id, tenantId: input.tenantId, propertyId: input.propertyId,
          status: "active", startsAt: { $lte: now }, endsAt: { $gt: now },
          $or: [
            { usageLimit: { $exists: false } },
            { $expr: { $lt: ["$redemptionCount", "$usageLimit"] } },
          ],
        }, { $inc: { redemptionCount: 1 } }, { new: true, session });
        if (!claimedPromotion) {
          throw new InventoryReservationError("This promotion has reached its redemption limit or expired.", "PROMOTION_LIMIT_REACHED");
        }
      }
      for (const date of nights) {
        const claimed = await InventoryDay.findOneAndUpdate(
          {
            tenantId: input.tenantId, propertyId: input.propertyId, roomTypeId, date,
            availableRooms: { $gt: 0 },
            $expr: {
              $lte: [
                { $add: ["$availableRooms", "$reservedRooms", "$blockedRooms"] },
                "$totalRooms",
              ],
            },
          },
          { $inc: { availableRooms: -1, reservedRooms: 1 } },
          { new: true, session }
        );
        if (!claimed) {
          const current = await InventoryDay.findOne({
            tenantId: input.tenantId, propertyId: input.propertyId, roomTypeId, date,
          }).session(session).lean();
          if (!current ||
              ![current.totalRooms, current.availableRooms, current.reservedRooms, current.blockedRooms].every(Number.isSafeInteger) ||
              !Number.isSafeInteger(current.availableRooms + current.reservedRooms + current.blockedRooms) ||
              current.totalRooms < 0 || current.availableRooms < 0 || current.reservedRooms < 0 ||
              current.blockedRooms < 0 ||
              current.availableRooms + current.reservedRooms + current.blockedRooms > current.totalRooms) {
            throw new InventoryReservationError("Inventory counters are missing or inconsistent; reservation was rolled back.", "INVENTORY_INCONSISTENT");
          }
          throw new InventoryReservationError("No inventory remains for one or more selected nights.", "INSUFFICIENT_INVENTORY");
        }
      }

      const [booking] = await Booking.create([{
        tenantId: input.tenantId, propertyId: input.propertyId, userId: input.userId,
        roomId: roomTypeId.toString(), roomTypeId, ratePlanId,
        checkIn: input.checkIn, checkOut: input.checkOut, guests: input.guests, children: input.children,
        specialRequests: input.specialRequests ?? "", bookingSource: input.bookingSource ?? "online", guestContact: input.guestContact, createdByUserId: input.createdByUserId ? new mongoose.Types.ObjectId(input.createdByUserId) : undefined, totalPrice: total, currency: rate.currency,
        pricing: { nights: nights.length, subtotal, taxes, discount, total, nightlyRates },
        promotionId: promotion?._id,
        promotionCode: promotion?.code,
        paymentStatus: "unpaid", status: "pending",
      }], { session });
      if (promotion) {
        await PromotionRedemption.create([{
          tenantId: input.tenantId, propertyId: input.propertyId, promotionId: promotion._id,
          bookingId: booking._id, userId: new mongoose.Types.ObjectId(input.userId),
          code: promotion.code, currency: rate.currency, discountAmount: discount,
        }], { session });
      }

      const staffRecipients = await Membership.find({
        tenantId: input.tenantId,
        status: "active",
        $or: [
          { role: "tenant_owner" },
          { role: { $in: ["property_manager", "booking_manager", "receptionist"] }, propertyIds: input.propertyId },
        ],
      }).select("userId").session(session).lean();
      const recipientIds = new Map(staffRecipients.map((member) => [member.userId.toString(), member.userId]));
      recipientIds.set(input.userId, new mongoose.Types.ObjectId(input.userId));
      const notifications = [...recipientIds.entries()].map(([recipientId, userId]) => {
        const isGuest = recipientId === input.userId;
        return {
          recipientUserId: userId,
          tenantId: input.tenantId,
          propertyId: input.propertyId,
          type: "booking_created" as const,
          title: isGuest ? "Your booking is reserved" : "New booking received",
          body: isGuest
            ? "Your stay has been reserved. Review your booking and payment options."
            : `A new reservation was created for ${nights.length} night(s).`,
          href: isGuest ? "/my-bookings" : "/workspace/bookings",
          dedupeKey: `booking.created:${booking._id.toString()}`,
        };
      });
      await Notification.create(notifications, { session });
      bookingId = booking._id;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });

    if (!bookingId) throw new InventoryReservationError("Reservation was not created.", "RESERVATION_FAILED");
    return await Booking.findById(bookingId).lean();
  } catch (error) {
    if (error instanceof InventoryReservationError) throw error;
    const message = error instanceof Error ? error.message : "";
    if (/Transaction numbers are only allowed|replica set|mongos|does not support transactions/i.test(message)) {
      throw new InventoryReservationError("Booking is unavailable because the database does not support safe inventory transactions.", "TRANSACTION_UNAVAILABLE");
    }
    throw new InventoryReservationError("Unable to reserve inventory. Please retry.", "RESERVATION_FAILED");
  } finally {
    await session.endSession();
  }
}
