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
  return NextResponse.json({ data: { periodDays: 30, bookingValues, paymentStates, expenses, leakage, recommendations, operations: { confirmedUnpaid, pendingProofs, openHousekeeping, overdueMaintenance, openRequests } } }, { headers: { "Cache-Control": "private, no-store" } });
}
