import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import Tenant from "@/models/Tenant";
import Membership from "@/models/Membership";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import PhysicalRoom from "@/models/PhysicalRoom";
import RatePlan from "@/models/RatePlan";
import InventoryDay from "@/models/InventoryDay";
import InventoryBlock from "@/models/InventoryBlock";
import Booking from "@/models/Booking";
import Payment from "@/models/Payment";
import Refund from "@/models/Refund";
import FinancialEntry from "@/models/FinancialEntry";
import CashierClose from "@/models/CashierClose";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import MessageConversation from "@/models/MessageConversation";
import ConversationMessage from "@/models/ConversationMessage";
import ShiftHandover from "@/models/ShiftHandover";
import PropertyReview from "@/models/PropertyReview";
import GuestCRMProfile from "@/models/GuestCRMProfile";
import Promotion from "@/models/Promotion";
import PromotionRedemption from "@/models/PromotionRedemption";
import PropertyGuide from "@/models/PropertyGuide";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
const MAX_RECORDS_PER_COLLECTION = 5000;
const MAX_EXPORT_BYTES = 20 * 1024 * 1024;

export async function GET(_request: Request, context: { params: Promise<{ tenantSlug: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { tenantSlug } = await context.params;
  await dbConnect();
  const tenant = await Tenant.findOne({ slug: tenantSlug }).select("_id name slug status defaultLocale defaultCurrency createdAt updatedAt").lean();
  if (!tenant) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const membership = await Membership.findOne({ tenantId: tenant._id, userId: new mongoose.Types.ObjectId(session.user.id), status: "active", role: "tenant_owner" }).select("_id").lean();
  if (!membership) return NextResponse.json({ error: "Only an active workspace owner can export tenant data." }, { status: 403 });
  const limited = await rateLimit("tenant-data-export:" + tenant._id.toString() + ":" + session.user.id, 2, 24 * 60 * 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Workspace export limit reached. Try again tomorrow." }, { status: 429 });

  const filter = { tenantId: tenant._id };
  const [properties, memberships, roomTypes, physicalRooms, ratePlans, inventoryDays, inventoryBlocks, bookings, payments, refunds, financialEntries, cashierCloses, guestRequests, housekeepingTasks, maintenanceOrders, conversations, messages, handovers, reviews, guestProfiles, promotions, promotionRedemptions, propertyGuides, auditLogs] = await Promise.all([
    Property.find(filter).select("name slug description accommodationType status timezone locale currency address checkInTime checkOutTime invoiceProfile.legalName invoiceProfile.taxRegistrationLabel invoiceProfile.taxRegistrationNumber invoiceProfile.taxJurisdiction invoiceProfile.invoicePrefix invoiceProfile.footerNote createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    Membership.find(filter).select("userId role status propertyIds invitedBy acceptedAt createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    RoomType.find(filter).select("propertyId name slug description baseNightlyRate currency maxAdults maxChildren inventoryCount amenities images status createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    PhysicalRoom.find(filter).select("propertyId roomTypeId roomNumber floor status notes createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    RatePlan.find(filter).select("propertyId roomTypeId name code description currency nightlyRate taxRatePercent isRefundable isActive minimumNights maximumNights createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    InventoryDay.find(filter).select("propertyId roomTypeId date totalRooms availableRooms reservedRooms blockedRooms createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    InventoryBlock.find(filter).select("propertyId roomTypeId startDate endDate reason originalQuantity remainingQuantity releasedQuantity status createdBy createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    Booking.find(filter).select("propertyId roomTypeId physicalRoomId ratePlanId promotionId promotionCode userId checkIn checkOut guests children totalPrice currency pricing paymentStatus status specialRequests bookingSource guestContact createdByUserId createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    Payment.find(filter).select("propertyId bookingId userId method status isActive amount refundReservedAmount currency reference submittedAt verifiedAt verifiedBy failureReason createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    Refund.find(filter).select("propertyId bookingId paymentId requestedBy reviewedBy completedBy amount currency reason status externalReference reviewNote requestedAt reviewedAt completedAt createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    FinancialEntry.find(filter).select("propertyId entryType category description amount currency paymentMethod reference occurredAt createdBy createdAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    CashierClose.find(filter).select("propertyId shiftDate shiftLabel currency minorUnitDigits openingFloatMinor cashInMinor cashOutMinor expectedClosingMinor countedClosingMinor varianceMinor notes closedBy closedAt createdAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    GuestServiceRequest.find(filter).select("propertyId bookingId guestUserId category title description requestedChanges status assignedTo statusHistory createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    HousekeepingTask.find(filter).select("propertyId physicalRoomId title description status assignedTo dueAt createdBy completedAt inspectionChecklist inspectionNotes inspectionApprovedBy inspectionApprovedAt statusHistory createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    MaintenanceWorkOrder.find(filter).select("propertyId physicalRoomId title description category estimatedCostMinor actualCostMinor costCurrency issueFingerprint repeatIssueCount relatedWorkOrderIds resolutionNotes resolutionApprovedAt resolutionApprovedBy status priority assignedTo createdBy createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    MessageConversation.find(filter).select("propertyId guestUserId bookingId subject status lastMessageAt lastMessagePreview assignedTo internalNotes lastRespondedAt firstStaffResponseAt createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    ConversationMessage.find(filter).select("propertyId conversationId senderUserId senderRole body readAtGuest readAtStaff createdAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    ShiftHandover.find(filter).select("propertyId shiftLabel shiftDate summary outstandingItems attendanceNotes status createdBy acknowledgedBy acknowledgedAt closedBy closedAt createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    PropertyReview.find(filter).select("propertyId bookingId userId rating title comment verifiedStay status moderatedBy moderatedAt createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    GuestCRMProfile.find(filter).select("propertyId guestUserId label preferences marketingConsent marketingConsentAt marketingConsentSource internalNotes updatedBy createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    Promotion.find(filter).select("propertyId name code description discountType discountValue currency startsAt endsAt usageLimit usageCount isActive createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    PromotionRedemption.find(filter).select("propertyId promotionId bookingId userId code discountAmount currency redeemedAt createdAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    PropertyGuide.find(filter).select("propertyId wifiName arrivalInstructions houseRules checkoutSteps emergencyContact facilityHours localRecommendations createdAt updatedAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
    AuditLog.find(filter).select("propertyId actorUserId action resourceType resourceId outcome requestId createdAt").limit(MAX_RECORDS_PER_COLLECTION + 1).lean(),
  ]);
  const datasets = { properties, memberships, roomTypes, physicalRooms, ratePlans, inventoryDays, inventoryBlocks, bookings, payments, refunds, financialEntries, cashierCloses, guestRequests, housekeepingTasks, maintenanceOrders, conversations, messages, handovers, reviews, guestProfiles, promotions, promotionRedemptions, propertyGuides, auditLogs };
  const counts = Object.fromEntries(Object.entries(datasets).map(([key, rows]) => [key, rows.length]));
  const oversized = Object.entries(counts).filter(([, count]) => count > MAX_RECORDS_PER_COLLECTION).map(([key]) => key);
  if (oversized.length) return NextResponse.json({ error: "Export exceeds the safe per-collection limit. Contact platform support for a managed export.", oversizedCollections: oversized }, { status: 413 });
  const exportedAt = new Date().toISOString();
  const payload = {
    schemaVersion: 1,
    product: "Zain Serenity",
    exportedAt,
    workspace: tenant,
    counts,
    data: datasets,
    exclusions: ["Passwords, authentication tokens, session secrets, payment provider credentials, private payment receipt files/URLs, property Wi-Fi passwords, audit IP addresses, user agents and free-form audit metadata are intentionally excluded."],
  };
  const serialized = JSON.stringify(payload, null, 2);
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > MAX_EXPORT_BYTES) return NextResponse.json({ error: "Export exceeds the 20 MB download limit. Contact platform support for a managed export.", bytes }, { status: 413 });
  await AuditLog.create({
    actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: tenant._id,
    action: "tenant.data_export.created", resourceType: "tenant_data_export", resourceId: tenant._id.toString(),
    outcome: "success", metadata: { counts, bytes, schemaVersion: 1 },
  });
  const filename = "zain-serenity-" + tenant.slug.replace(/[^a-z0-9-]/g, "") + "-export-" + exportedAt.slice(0, 10) + ".json";
  return new Response(serialized, { status: 200, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": "attachment; filename=\"" + filename + "\"",
    "Content-Length": String(bytes),
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
  } });
}
