import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import Booking from "@/models/Booking";
import PlatformEvent from "@/models/PlatformEvent";
import GuestServiceRequest from "@/models/GuestServiceRequest";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import MessageConversation from "@/models/MessageConversation";
import { Gauge, ShieldAlert, ShieldCheck, Activity, Building2, CalendarDays } from "lucide-react";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const format = (value: number) => new Intl.NumberFormat("en").format(value);
type CountRow = { _id: unknown; count: number };
function countMap(rows: CountRow[]) { return new Map(rows.map(row => [String(row._id), row.count])); }

export default async function PlatformUsagePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || getPlatformRole(session.user) !== "owner") redirect("/platform");
  await dbConnect();
  const since = { $dateSubtract: { startDate: "$$NOW", unit: "day", amount: 30 } };
  const tenants = await Tenant.find({ status: { $ne: "archived" } })
    .select("name slug status createdAt").sort({ createdAt: -1 }).limit(200).lean();
  const ids = tenants.map(tenant => tenant._id);
  const [properties, bookings, events, guestRequests, housekeeping, maintenance, conversations] = await Promise.all([
    Property.aggregate([{ $match: { tenantId: { $in: ids } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    Booking.aggregate([{ $match: { tenantId: { $in: ids }, status: { $nin: ["cancelled", "no_show"] }, $expr: { $gte: ["$createdAt", since] } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    PlatformEvent.aggregate([{ $match: { tenantId: { $in: ids }, $expr: { $gte: ["$createdAt", since] } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    GuestServiceRequest.aggregate([{ $match: { tenantId: { $in: ids }, status: { $in: ["open", "in_progress"] } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    HousekeepingTask.aggregate([{ $match: { tenantId: { $in: ids }, status: { $in: ["open", "in_progress"] } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    MaintenanceWorkOrder.aggregate([{ $match: { tenantId: { $in: ids }, status: { $in: ["open", "in_progress", "blocked"] } } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
    MessageConversation.aggregate([{ $match: { tenantId: { $in: ids }, status: "open" } }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }]),
  ]);
  const maps = [properties, bookings, events, guestRequests, housekeeping, maintenance, conversations].map(countMap);
  const rows = tenants.map(tenant => {
    const id = tenant._id.toString();
    const [propertyCount, bookingCount, eventCount, requestCount, housekeepingCount, maintenanceCount, conversationCount] = maps.map(map => map.get(id) ?? 0);
    const openWork = requestCount + housekeepingCount + maintenanceCount + conversationCount;
    const reasons = [
      propertyCount > 10 ? "More than 10 properties" : "",
      bookingCount > 500 ? "More than 500 bookings in 30 days" : "",
      eventCount > 10000 ? "More than 10,000 platform events in 30 days" : "",
      openWork > 100 ? "More than 100 open operational items" : "",
    ].filter(Boolean);
    return { id, name: tenant.name, slug: tenant.slug, status: tenant.status, propertyCount, bookingCount, eventCount, requestCount, housekeepingCount, maintenanceCount, conversationCount, openWork, reasons };
  });
  const attention = rows.filter(row => row.reasons.length > 0).length;
  const totals = rows.reduce((acc, row) => ({
    properties: acc.properties + row.propertyCount,
    bookings: acc.bookings + row.bookingCount,
    events: acc.events + row.eventCount,
    openWork: acc.openWork + row.openWork,
  }), { properties: 0, bookings: 0, events: 0, openWork: 0 });

  return <main className="space-y-8" data-platform-canvas>
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Zero-budget operations</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Platform usage guard</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">Tenant-level workload indicators to help the platform owner spot unusually high activity before it threatens shared free-tier capacity.</p></div><span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold"><Gauge size={15}/> {rows.length} workspaces monitored</span></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{label:"Workspaces monitored",value:rows.length,icon:Building2},{label:"Needs review",value:attention,icon:ShieldAlert},{label:"Bookings · 30 days",value:totals.bookings,icon:CalendarDays},{label:"Platform events · 30 days",value:totals.events,icon:Activity}].map(card=><article key={card.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex items-center justify-between"><p className="text-xs font-semibold text-[var(--muted)]">{card.label}</p><card.icon size={17} className="text-[var(--accent-strong)]"/></div><p className="mt-4 text-3xl font-semibold tabular-nums">{format(card.value)}</p></article>)}</section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-3"><ShieldCheck size={20} className="text-[var(--accent-strong)]"/><div><h2 className="font-semibold">Advisory guardrails</h2><p className="text-xs text-[var(--muted)]">Review signals only · no automatic suspension, throttling or data deletion</p></div></div><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{name:"Properties per workspace",limit:"10"},{name:"Bookings created · 30 days",limit:"500"},{name:"Platform events · 30 days",limit:"10,000"},{name:"Open operational items",limit:"100"}].map(item=><div key={item.name} className="rounded-xl bg-[var(--surface-muted)] p-4"><p className="text-xs text-[var(--muted)]">{item.name}</p><p className="mt-2 text-xl font-semibold tabular-nums">{item.limit}</p><p className="mt-1 text-[10px] text-[var(--muted)]">Review threshold</p></div>)}</div><p className="mt-4 text-xs leading-6 text-[var(--muted)]">These are initial product guardrails, not measured Cloudflare CPU, request, memory, MongoDB storage or media bandwidth quotas. They must be calibrated against real deployment telemetry before enforcement.</p></section>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Workspace workload</h2>{rows.map(row=><article key={row.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{row.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{row.slug} · {row.status}</p></div><span className={row.reasons.length ? "rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700" : "rounded-full border border-emerald-500/30 bg-emerald-500/5 px-3 py-1.5 text-xs font-semibold text-emerald-700"}>{row.reasons.length ? "Review recommended" : "Within guardrails"}</span></div><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">{[{label:"Properties",value:row.propertyCount},{label:"Bookings · 30d",value:row.bookingCount},{label:"Events · 30d",value:row.eventCount},{label:"Guest requests",value:row.requestCount},{label:"Housekeeping",value:row.housekeepingCount},{label:"Maintenance",value:row.maintenanceCount},{label:"Open conversations",value:row.conversationCount}].map(metric=><div key={metric.label} className="rounded-xl bg-[var(--surface-muted)] p-3"><p className="text-[10px] text-[var(--muted)]">{metric.label}</p><p className="mt-1 text-lg font-semibold tabular-nums">{format(metric.value)}</p></div>)}</div>{row.reasons.length>0 && <p className="mt-3 text-xs leading-5 text-amber-700">{row.reasons.join(" · ")}</p>}</article>)}{!rows.length && <p className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">No active workspaces to monitor.</p>}</section>
    <p className="text-xs leading-6 text-[var(--muted)]">Counts are bounded to the latest 200 non-archived workspaces and use tenant-scoped aggregation. This page intentionally reports application workload only; it does not claim to read Cloudflare or MongoDB provider billing/usage APIs.</p>
  </main>;
}
