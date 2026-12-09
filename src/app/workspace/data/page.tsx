import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Membership from "@/models/Membership";
import Tenant from "@/models/Tenant";

export const metadata = { title: "Workspace data export | Zain Serenity", robots: { index: false, follow: false } };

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
  return <div className="mx-auto max-w-4xl space-y-7"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Privacy & portability</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Workspace data export</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">Download a structured JSON copy of the operational data for a workspace you own. Exports are rate-limited, audited, private/no-store and bounded to 5,000 records per collection and 20 MB per download.</p></header><div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><h2 className="font-semibold">Included data</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Properties, rooms, rates, inventory, bookings, payments and refunds, finance records, team memberships, guest service requests, housekeeping, maintenance, conversations, reviews, guest CRM, promotions and property guide content.</p><p className="mt-3 text-xs leading-5 text-[var(--muted)]">Passwords, authentication tokens, session secrets, payment provider credentials, private receipt files/URLs and property Wi-Fi passwords are excluded. Large workspaces that exceed the safety limits require a managed export request.</p></div><section className="space-y-3"><h2 className="text-lg font-semibold">Workspaces you own</h2>{tenants.length ? tenants.map(tenant=><article key={tenant.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{tenant.name}</p><p className="mt-1 text-xs text-[var(--muted)]">/{tenant.slug} · {tenant.status}</p></div><Link href={"/api/tenants/"+encodeURIComponent(tenant.slug)+"/export"} className="inline-flex w-fit rounded-full bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-fg)]">Download JSON export</Link></article>) : <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted)]">No active owner memberships were found.</p>}</section></div>;
}
