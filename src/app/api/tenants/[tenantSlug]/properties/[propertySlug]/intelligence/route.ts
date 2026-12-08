import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Payment from "@/models/Payment";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import FinancialEntry from "@/models/FinancialEntry";
import RoomType from "@/models/RoomType";
import { isRecord } from "@/lib/inputValidation";
import { fromMinorUnits, toMinorUnits } from "@/lib/money";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: { message: "Authentication required." } }, { status: 401 });
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "report:read" });
  if (!access.ok) return NextResponse.json({ error: { message: "You do not have access to this property intelligence report." } }, { status: access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403 });
  await dbConnect();
  const since = new Date(Date.now() - 30 * 86_400_000);
  const scope = { tenantId: access.tenantId, propertyId: access.propertyId };
  const [bookingValues, paymentStates, confirmedUnpaid, openHousekeeping, overdueMaintenance, openRequests, expenses] = await Promise.all([
    Booking.aggregate([{ $match: { ...scope, createdAt: { $gte: since }, status: { $nin: ["cancelled", "no_show"] } } }, { $group: { _id: "$currency", bookingValue: { $sum: "$totalPrice" }, bookings: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Payment.aggregate([{ $match: scope }, { $group: { _id: { currency: "$currency", status: "$status" }, amount: { $sum: "$amount" }, count: { $sum: 1 } } }]),
    Booking.countDocuments({ ...scope, status: "confirmed", paymentStatus: { $in: ["unpaid", "pending", "partially_paid"] } }),
    HousekeepingTask.countDocuments({ ...scope, status: { $in: ["open", "in_progress"] } }),
    MaintenanceWorkOrder.countDocuments({ ...scope, status: { $in: ["open", "in_progress", "blocked"] }, dueAt: { $lt: new Date() } }),
    GuestServiceRequest.countDocuments({ ...scope, status: { $in: ["open", "in_progress"] } }),
    FinancialEntry.aggregate([{ $match: { ...scope, entryType: "expense", occurredAt: { $gte: since } } }, { $group: { _id: "$currency", amount: { $sum: "$amount" }, entries: { $sum: 1 } } }]),
  ]);
  const leakage = [];
  if (confirmedUnpaid) leakage.push({ code: "CONFIRMED_UNPAID", severity: "high", count: confirmedUnpaid, title: "Confirmed bookings with outstanding balances", action: "Review the payment queue and contact guests using the approved property workflow." });
  const pendingProofs = paymentStates.filter((item: { _id: { status: string } }) => item._id.status === "pending_verification").reduce((sum: number, item: { count: number }) => sum + item.count, 0);
  if (pendingProofs) leakage.push({ code: "PAYMENT_PROOFS", severity: "medium", count: pendingProofs, title: "Payment proofs awaiting verification", action: "Review submitted receipts and record the verification decision." });
  if (overdueMaintenance) leakage.push({ code: "OVERDUE_MAINTENANCE", severity: "high", count: overdueMaintenance, title: "Overdue maintenance work orders", action: "Assign an owner and update the room availability impact." });
  if (openHousekeeping) leakage.push({ code: "HOUSEKEEPING_BACKLOG", severity: "medium", count: openHousekeeping, title: "Rooms awaiting housekeeping", action: "Balance assignments and confirm inspection before marking rooms ready." });
  if (openRequests) leakage.push({ code: "GUEST_REQUESTS", severity: "medium", count: openRequests, title: "Guest requests still open", action: "Review the guest service desk and send a status update." });
  const recommendations = [];
  if (bookingValues.length) recommendations.push({ code: "REVIEW_RATE_MIX", title: "Review booking value by currency", detail: "Compare booking volume and value separately for each currency before changing room rates." });
  if (confirmedUnpaid) recommendations.push({ code: "COLLECTION_FOLLOW_UP", title: "Improve collection follow-up", detail: "Resolve confirmed reservations with outstanding balances using the property's configured manual payment methods." });
  if (openHousekeeping || overdueMaintenance) recommendations.push({ code: "ROOM_TURNOVER", title: "Protect sellable room inventory", detail: "Prioritize rooms with upcoming arrivals, overdue cleaning and maintenance dependencies." });
  if (!recommendations.length) recommendations.push({ code: "DATA_BASELINE", title: "Build a reliable operating baseline", detail: "As more bookings and operational records are recorded, this page will surface property-specific trends." });
  const dailyChecklist = leakage.map(item => ({ code: item.code, priority: item.severity, task: item.title, action: item.action, count: item.count, completed: false }));
  return NextResponse.json({ data: { periodDays: 30, bookingValues, paymentStates, expenses, leakage, recommendations, dailyChecklist, operations: { confirmedUnpaid, pendingProofs, openHousekeeping, overdueMaintenance, openRequests } } }, { headers: { "Cache-Control": "private, no-store" } });
}


export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: { message: "Authentication required." } }, { status: 401 });
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "report:read" });
  if (!access.ok) return NextResponse.json({ error: { message: "You do not have access to this property scenario planner." } }, { status: access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: { message: "Request body must be valid JSON." } }, { status: 400 }); }
  if (!isRecord(body)) return NextResponse.json({ error: { message: "A JSON object is required." } }, { status: 422 });
  const rateChangePercent = Number(body.rateChangePercent);
  const occupancyChangePoints = Number(body.occupancyChangePoints);
  if (!Number.isFinite(rateChangePercent) || rateChangePercent < -50 || rateChangePercent > 50 ||
      !Number.isFinite(occupancyChangePoints) || occupancyChangePoints < -30 || occupancyChangePoints > 30) {
    return NextResponse.json({ error: { message: "Rate change must be between -50% and +50%; occupancy change must be between -30 and +30 percentage points." } }, { status: 422 });
  }
  await dbConnect();
  const periodDays = 30;
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - periodDays * 86_400_000);
  const scope = { tenantId: access.tenantId, propertyId: access.propertyId };
  const [roomTypes, bookings] = await Promise.all([
    RoomType.find({ ...scope, status: "active", inventoryCount: { $gt: 0 } }).select("inventoryCount baseNightlyRate currency").lean(),
    Booking.find({ ...scope, status: { $nin: ["cancelled", "no_show"] }, checkIn: { $lt: periodEnd }, checkOut: { $gt: periodStart } }).select("checkIn checkOut totalPrice currency").limit(5000).lean(),
  ]);
  const capacityByCurrency = new Map<string, { rooms: number; weightedRate: number }>();
  for (const room of roomTypes) {
    const currency = String(room.currency || "PKR").toUpperCase();
    const current = capacityByCurrency.get(currency) || { rooms: 0, weightedRate: 0 };
    current.rooms += room.inventoryCount;
    current.weightedRate += room.baseNightlyRate * room.inventoryCount;
    capacityByCurrency.set(currency, current);
  }
  if (!capacityByCurrency.size) return NextResponse.json({ error: { message: "Add active room types with inventory before running a revenue scenario." } }, { status: 409 });
  const actualByCurrency = new Map<string, { roomNights: number; revenue: number; bookings: number }>();
  for (const booking of bookings) {
    const checkIn = new Date(booking.checkIn).getTime();
    const checkOut = new Date(booking.checkOut).getTime();
    const overlapStart = Math.max(checkIn, periodStart.getTime());
    const overlapEnd = Math.min(checkOut, periodEnd.getTime());
    const overlapNights = Math.max(0, Math.ceil((overlapEnd - overlapStart) / 86_400_000));
    const totalNights = Math.max(1, Math.ceil((checkOut - checkIn) / 86_400_000));
    if (!overlapNights) continue;
    const currency = String(booking.currency || "PKR").toUpperCase();
    const current = actualByCurrency.get(currency) || { roomNights: 0, revenue: 0, bookings: 0 };
    current.roomNights += overlapNights;
    current.revenue += (Number(booking.totalPrice) / totalNights) * overlapNights;
    current.bookings += 1;
    actualByCurrency.set(currency, current);
  }
  const results: { currency: string; availableRooms: number; capacityRoomNights: number; bookedRoomNights: number; baselineOccupancyPercent: number; projectedOccupancyPercent: number; baselineADR: number; projectedADR: number; baselineRevenue: number; projectedRevenue: number; projectedRevenueDelta: number; observedBookings: number }[] = [];
  for (const [currency, capacity] of capacityByCurrency.entries()) {
    const actual = actualByCurrency.get(currency) || { roomNights: 0, revenue: 0, bookings: 0 };
    const capacityRoomNights = capacity.rooms * periodDays;
    const baseOccupancy = Math.min(100, actual.roomNights / capacityRoomNights * 100);
    const projectedOccupancy = Math.min(100, Math.max(0, baseOccupancy + occupancyChangePoints));
    const baselineADR = actual.roomNights > 0 ? actual.revenue / actual.roomNights : capacity.weightedRate / Math.max(1, capacity.rooms);
    const projectedADR = Math.max(0, baselineADR * (1 + rateChangePercent / 100));
    const projectedRoomNights = capacityRoomNights * projectedOccupancy / 100;
    const projectedRevenue = projectedRoomNights * projectedADR;
    const round = (value: number) => fromMinorUnits(toMinorUnits(value, currency), currency);
    results.push({
      currency, availableRooms: capacity.rooms, capacityRoomNights, bookedRoomNights: actual.roomNights,
      baselineOccupancyPercent: Math.round(baseOccupancy * 10) / 10,
      projectedOccupancyPercent: Math.round(projectedOccupancy * 10) / 10,
      baselineADR: round(baselineADR), projectedADR: round(projectedADR),
      baselineRevenue: round(actual.revenue), projectedRevenue: round(projectedRevenue),
      projectedRevenueDelta: round(projectedRevenue - actual.revenue), observedBookings: actual.bookings,
    });
  }
  return NextResponse.json({
    data: { periodDays, periodStart: periodStart.toISOString(), periodEnd: periodEnd.toISOString(), assumptions: { rateChangePercent, occupancyChangePoints }, results, sampleTruncated: bookings.length === 5000, note: "Illustrative scenario only. It assumes fixed room capacity, applies the selected occupancy and ADR changes directly, and does not model demand elasticity, seasonality, channel commissions, taxes, cancellations or future events. It is not a forecast or an automatic pricing change." },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
