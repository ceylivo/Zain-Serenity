import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import Booking from "@/models/Booking";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import MessageConversation from "@/models/MessageConversation";
import PlatformSupportGrant from "@/models/PlatformSupportGrant";
import AuditLog from "@/models/AuditLog";

export const metadata = { title: "Read-only workspace support | Platform control", robots: { index: false, follow: false } };

export default async function PlatformSupportTenantPage({ params }: { params: Promise<{ tenantId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) redirect("/login?callbackUrl=/platform");
  const role = getPlatformRole(session.user);
  if (!role) redirect("/login?callbackUrl=/platform");
  const { tenantId } = await params;
  if (!mongoose.isValidObjectId(tenantId)) notFound();
  await dbConnect();
  const limited = await rateLimit("platform-support-read:" + session.user.id, 20, 60_000);
  if (!limited.ok) notFound();
  let grantId: string | null = null;
  if (role !== "owner") {
    const grant = await PlatformSupportGrant.findOne({
      tenantId, grantedToUserId: new mongoose.Types.ObjectId(session.user.id),
      revokedAt: { $exists: false }, expiresAt: { $gt: new Date() },
    }).select("_id").lean();
    if (!grant) notFound();
    grantId = grant._id.toString();
  }
  const tenant = await Tenant.findById(tenantId).select("name slug status createdAt defaultCurrency").lean();
  if (!tenant) notFound();
  const [properties, bookings, openRequests, openHousekeeping, openMaintenance, openConversations] = await Promise.all([
    Property.find({ tenantId }).select("name slug status accommodationType address.city").sort({ createdAt: -1 }).limit(100).lean(),
    Booking.countDocuments({ tenantId }),
    GuestServiceRequest.countDocuments({ tenantId, status: { $nin: ["resolved", "closed"] } }),
    HousekeepingTask.countDocuments({ tenantId, status: { $in: ["open", "in_progress"] } }),
    MaintenanceWorkOrder.countDocuments({ tenantId, status: { $nin: ["completed", "cancelled"] } }),
    MessageConversation.countDocuments({ tenantId, status: "open" }),
  ]);
  await AuditLog.create({
    actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: new mongoose.Types.ObjectId(tenantId),
    action: "platform.support_access.read", resourceType: "tenant_support_summary", resourceId: tenantId,
    outcome: "success", metadata: { role, grantId, readOnly: true, surface: "page" },
  });
  const cards = [{ label: "Bookings", value: bookings }, { label: "Open guest requests", value: openRequests }, { label: "Open housekeeping tasks", value: openHousekeeping }, { label: "Open maintenance work orders", value: openMaintenance }, { label: "Open conversations", value: openConversations }];
  return <div className="space-y-7"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Read-only support session</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{tenant.name}</h1><p className="mt-2 text-sm text-[var(--muted)]">/{tenant.slug} · {tenant.status} · {tenant.defaultCurrency} · {properties.length} properties shown</p><p className="mt-2 text-xs text-[var(--muted)]">Every view is audited. No guest contact data, payment receipts, private notes or mutation controls are exposed.</p></div><Link href="/platform/support" className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold">Back to support grants</Link></header><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{cards.map(card=><article key={card.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs text-[var(--muted)]">{card.label}</p><p className="mt-2 text-3xl font-semibold tabular-nums">{card.value.toLocaleString()}</p></article>)}</section><section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"><div className="border-b border-[var(--border)] px-5 py-4"><h2 className="font-semibold">Workspace properties</h2></div><div className="divide-y divide-[var(--border)]">{properties.map(property=><div key={property._id.toString()} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="font-semibold">{property.name}</p><p className="mt-1 text-xs text-[var(--muted)]">{property.address?.city ?? "Location not set"} · {property.accommodationType ?? "guesthouse"}</p></div><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold capitalize">{property.status}</span></div>)}</div></section></div>;
}
