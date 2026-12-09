import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import Booking from "@/models/Booking";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import MessageConversation from "@/models/MessageConversation";
import PlatformSupportGrant from "@/models/PlatformSupportGrant";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ tenantId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const role = getPlatformRole(session.user);
  if (!role) return NextResponse.json({ error: "Platform access required." }, { status: 403 });
  const limited = await rateLimit("platform-support-read:" + session.user.id, 20, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Support access rate limit reached." }, { status: 429 });
  const { tenantId } = await context.params;
  if (!mongoose.isValidObjectId(tenantId)) return NextResponse.json({ error: "Invalid workspace identifier." }, { status: 400 });
  await dbConnect();
  let grantId: string | undefined;
  if (role !== "owner") {
    const grant = await PlatformSupportGrant.findOne({
      tenantId, grantedToUserId: new mongoose.Types.ObjectId(session.user.id),
      revokedAt: { $exists: false }, expiresAt: { $gt: new Date() },
    }).select("_id").lean();
    if (!grant) return NextResponse.json({ error: "A current owner-approved support grant is required." }, { status: 403 });
    grantId = grant._id.toString();
  }
  const tenant = await Tenant.findById(tenantId).select("name slug status createdAt defaultCurrency").lean();
  if (!tenant) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const [properties, bookings, openRequests, openHousekeeping, openMaintenance, openConversations] = await Promise.all([
    Property.find({ tenantId }).select("name slug status accommodationType address.city").sort({ createdAt: -1 }).limit(100).lean(),
    Booking.countDocuments({ tenantId }),
    GuestServiceRequest.countDocuments({ tenantId, status: { $nin: ["resolved", "closed"] } }),
    HousekeepingTask.countDocuments({ tenantId, status: { $in: ["pending", "in_progress"] } }),
    MaintenanceWorkOrder.countDocuments({ tenantId, status: { $nin: ["completed", "cancelled"] } }),
    MessageConversation.countDocuments({ tenantId, status: "open" }),
  ]);
  await AuditLog.create({
    actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: new mongoose.Types.ObjectId(tenantId),
    action: "platform.support_access.read", resourceType: "tenant_support_summary", resourceId: tenantId,
    outcome: "success", metadata: { role, grantId: grantId ?? null, readOnly: true },
  });
  return NextResponse.json({
    data: {
      tenant: { name: tenant.name, slug: tenant.slug, status: tenant.status, createdAt: tenant.createdAt, defaultCurrency: tenant.defaultCurrency },
      properties: properties.map(property => ({ id: property._id.toString(), name: property.name, slug: property.slug, status: property.status, accommodationType: property.accommodationType, city: property.address?.city })),
      counts: { bookings, openRequests, openHousekeeping, openMaintenance, openConversations },
      access: { mode: "read_only", grantId: grantId ?? null },
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
