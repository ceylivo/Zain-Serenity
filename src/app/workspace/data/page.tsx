import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Membership from "@/models/Membership";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";
import "@/models/Tenant";
import TenantDeletionRequestPanel from "@/components/TenantDeletionRequestPanel";

export const metadata = { title: "Workspace data & lifecycle | Zain Serenity", robots: { index: false, follow: false } };

export default async function WorkspaceDataPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login?callbackUrl=/workspace/data");
  await dbConnect();
  const memberships = await Membership.find({ userId: session.user.id, role: "tenant_owner", status: "active" })
    .select("tenantId").populate("tenantId", "name slug status").sort({ createdAt: -1 }).limit(100).lean();
  const tenants = memberships.map(membership => {
    const tenant = membership.tenantId as unknown as { _id: { toString(): string }; name: string; slug: string; status: string } | null;
    return tenant ? { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug, status: tenant.status } : null;
  }).filter((tenant): tenant is { id: string; name: string; slug: string; status: string } => Boolean(tenant));
  const tenantIds = tenants.map(tenant => tenant.id);
  const requests = tenantIds.length ? await TenantDeletionRequest.find({ tenantId: { $in: tenantIds } }).sort({ createdAt: -1 }).limit(200).lean() : [];
  const latestRequestByTenant = new Map<string, typeof requests[number]>();
  for (const request of requests) if (!latestRequestByTenant.has(request.tenantId.toString())) latestRequestByTenant.set(request.tenantId.toString(), request);
  return <div className="mx-auto max-w-4xl space-y-7"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Privacy & portability</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Workspace data & lifecycle</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">Export a structured JSON copy of the operational data for a workspace you own, or request a reviewed archive/deletion process.</p></header><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="font-semibold">Included export data</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Properties, rooms, rates, inventory, bookings, payments and refunds, finance records, team memberships, guest service requests, housekeeping, maintenance, conversations, reviews, guest CRM, promotions, property guide content and scoped audit history.</p><p className="mt-3 text-xs leading-5 text-[var(--muted)]">Exports are rate-limited, audited, private/no-store and bounded to 5,000 records per collection and 20 MB. Passwords, authentication tokens, session secrets, payment provider credentials, private receipt files/URLs and property Wi-Fi passwords, audit IP addresses, user agents and free-form audit metadata are excluded.</p></div><section className="space-y-4"><h2 className="text-lg font-semibold">Workspaces you own</h2>{tenants.length ? tenants.map(tenant=><article key={tenant.id} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{tenant.name}</p><p className="mt-1 text-xs text-[var(--muted)]">/{tenant.slug} · {tenant.status}</p></div><Link href={"/api/tenants/"+encodeURIComponent(tenant.slug)+"/export"} className="inline-flex w-fit rounded-full bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-fg)]">Download JSON export</Link></div><TenantDeletionRequestPanel tenantSlug={tenant.slug} initialRequest={(()=>{const item=latestRequestByTenant.get(tenant.id);return item?{id:item._id.toString(),status:item.status,reason:item.reason,createdAt:item.createdAt.toISOString(),reviewNote:item.reviewNote??null}:null;})()}/></article>) : <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted)]">No active owner memberships were found.</p>}</section></div>;
}
