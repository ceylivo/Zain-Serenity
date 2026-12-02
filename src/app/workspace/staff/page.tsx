"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertCircle, CheckCircle2, Loader2, Plus, RefreshCw, Save, ShieldCheck, Users } from "lucide-react";

type Tenant = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { id: string; name: string; slug: string };
type Role = "property_manager" | "booking_manager" | "payment_verifier" | "receptionist" | "housekeeping" | "analyst";
type Member = { id: string; userId: string; name: string; email: string; isVerified: boolean; role: Role | "tenant_owner"; status: "invited" | "active" | "suspended" | "revoked"; propertyIds: string[]; acceptedAt: string | null; createdAt: string };
type Invitation = { id: string; email: string; role: Role; propertyIds: string[]; expiresAt: string; createdAt: string };
type Payload = { members: Member[]; properties: Property[]; invitations?: Invitation[] };
const roles: { value: Role; label: string; detail: string }[] = [
  { value: "property_manager", label: "Property manager", detail: "Property operations and team coordination" },
  { value: "booking_manager", label: "Booking manager", detail: "Reservations, changes and cancellations" },
  { value: "payment_verifier", label: "Payment verifier", detail: "Review receipts and payment status" },
  { value: "receptionist", label: "Receptionist", detail: "Guest arrivals and booking desk" },
  { value: "housekeeping", label: "Housekeeping", detail: "Cleaning tasks and room readiness" },
  { value: "analyst", label: "Analyst", detail: "Read-only reports and property metrics" },
];
const field = "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export default function StaffPage() {
  const { status: authStatus } = useSession();
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("receptionist");
  const [propertyIds, setPropertyIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (slug: string) => {
    if (!slug) return;
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(slug)}/members`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Unable to load team access.");
      const data = body.data as Payload;
      setMembers(data.members ?? []); setProperties(data.properties ?? []); setInvitations(data.invitations ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load team access."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (authStatus === "unauthenticated") router.replace("/login?callbackUrl=/workspace/staff");
    if (authStatus !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
        const items = (Array.isArray(body.data) ? body.data : []) as Tenant[];
        if (active) {
          const owners = items.filter((item) => item.role === "tenant_owner");
          setTenants(owners); setTenantSlug(owners[0]?.tenant.slug ?? "");
          if (owners.length === 0) setLoading(false);
          else await load(owners[0].tenant.slug);
        }
      } catch (cause) { if (active) { setError(cause instanceof Error ? cause.message : "Unable to load workspaces."); setLoading(false); } }
    })();
    return () => { active = false; };
  }, [authStatus, router, load]);

  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!tenantSlug || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/members/invitations`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role, propertyIds }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Unable to add staff member.");
      setEmail(""); setNotice("Invitation email sent. The recipient must sign in or register and verify this email address before accepting.");
      await load(tenantSlug);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to add staff member."); }
    finally { setSaving(false); }
  }

  async function updateMember(member: Member, update: Partial<Pick<Member, "role" | "status" | "propertyIds">>) {
    if (!tenantSlug || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/members/${encodeURIComponent(member.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Unable to update staff access.");
      setNotice(`Access updated for ${member.name}.`);
      await load(tenantSlug);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update staff access."); }
    finally { setSaving(false); }
  }

  if (authStatus === "loading" || loading && tenants.length === 0 && !error) return <div className="flex min-h-[45vh] items-center justify-center text-slate-500"><Loader2 className="mr-2 animate-spin"/>Loading team…</div>;

  return <div className="mx-auto max-w-7xl space-y-7">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">People & permissions</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Team & access</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Give verified users the minimum access they need, scoped to the properties they work at.</p></div>
      <button type="button" onClick={() => void load(tenantSlug)} disabled={!tenantSlug || loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/>Refresh</button>
    </header>
    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={18} className="mt-0.5 shrink-0"/>{error}</div>}
    {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} className="mt-0.5 shrink-0"/>{notice}</div>}
    {tenants.length === 0 ? <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><ShieldCheck className="mx-auto text-slate-400" size={30}/><h2 className="mt-3 font-semibold text-slate-900">Owner access required</h2><p className="mt-1 text-sm text-slate-500">Only a tenant owner can manage workspace staff and permissions.</p></section> : <>
      <section className="rounded-2xl border border-slate-200 bg-white p-4"><label className="block max-w-md text-xs font-semibold uppercase tracking-wide text-slate-500">Workspace<select className={field} value={tenantSlug} onChange={(event) => { setTenantSlug(event.target.value); void load(event.target.value); }}>{tenants.map((item) => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label></section>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,.72fr)]">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-teal-700"><Users size={20}/></span><div><h2 className="font-semibold text-slate-950">Workspace members</h2><p className="text-xs text-slate-500">{members.length} account{members.length === 1 ? "" : "s"} including the owner</p></div></div>
          {loading ? <div className="py-10 text-center text-sm text-slate-500"><Loader2 className="mr-2 inline animate-spin"/>Loading members…</div> : members.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">No memberships found.</p> : <div className="space-y-3">{members.map((member) => <MemberRow key={member.id} member={member} properties={properties} saving={saving} onSave={(update) => updateMember(member, update)}/>)}</div>}
          {invitations.length > 0 && <div className="space-y-3 border-t border-slate-100 pt-4"><h3 className="text-sm font-semibold text-slate-900">Pending invitations</h3>{invitations.map((invitation) => <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm"><div><p className="font-medium text-slate-800">{invitation.email}</p><p className="text-xs text-slate-600">{invitation.role.replaceAll("_", " ")} · expires {new Date(invitation.expiresAt).toLocaleDateString()}</p></div><span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-amber-800">Pending</span></div>)}</div>}
        </div>
        <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div><h2 className="font-semibold text-slate-950">Invite a team member</h2><p className="mt-1 text-sm leading-5 text-slate-500">Send a secure seven-day invitation. The recipient can register or sign in with this email, verify the account and accept access.</p></div>
          <form onSubmit={addMember} className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">Invitation email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={field} placeholder="teammate@example.com"/></label>
            <label className="block text-sm font-medium text-slate-700">Role<select value={role} onChange={(event) => setRole(event.target.value as Role)} className={field}>{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><span className="mt-1 block text-xs text-slate-500">{roles.find((item) => item.value === role)?.detail}</span></label>
            <fieldset className="space-y-2"><legend className="text-sm font-medium text-slate-700">Property access <span className="font-normal text-slate-400">(select at least one)</span></legend>{properties.length === 0 ? <p className="text-xs text-slate-500">Create a property before assigning staff.</p> : properties.map((property) => <label key={property.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm text-slate-700"><input type="checkbox" checked={propertyIds.includes(property.id)} onChange={(event) => setPropertyIds((current) => event.target.checked ? [...current, property.id] : current.filter((id) => id !== property.id))} className="h-4 w-4 accent-teal-700"/>{property.name}</label>)}</fieldset>
            <button type="submit" disabled={saving || !tenantSlug || properties.length === 0 || propertyIds.length === 0} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>}Send invitation</button>
          </form>
        </aside>
      </section>
    </>}
  </div>;
}

function MemberRow({ member, properties, saving, onSave }: { member: Member; properties: Property[]; saving: boolean; onSave: (update: Partial<Pick<Member, "role" | "status" | "propertyIds">>) => void }) {
  const [role, setRole] = useState<Role>(member.role === "tenant_owner" ? "property_manager" : member.role);
  const [status, setStatus] = useState<Member["status"]>(member.status);
  const [propertyIds, setPropertyIds] = useState(member.propertyIds);
  const [expanded, setExpanded] = useState(false);
  const owner = member.role === "tenant_owner";
  const dirty = role !== member.role || status !== member.status || propertyIds.join(",") !== member.propertyIds.join(",");
  return <article className="rounded-xl border border-slate-200 p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{member.name}{owner ? " · Owner" : ""}</p><p className="truncate text-xs text-slate-500">{member.email}</p><div className="mt-2 flex flex-wrap gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium capitalize text-slate-600">{member.status.replaceAll("_"," ")}</span><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800">{owner ? "Full access" : roles.find((item) => item.value === member.role)?.label ?? member.role}</span>{!member.isVerified && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] text-amber-800">Unverified</span>}</div></div>{!owner && <button type="button" onClick={() => setExpanded((value) => !value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">{expanded ? "Close" : "Manage access"}</button>}</div>
    {expanded && !owner && <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Role<select value={role} onChange={(event) => setRole(event.target.value as Role)} className={field}>{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Account status<select value={status} onChange={(event) => setStatus(event.target.value as Member["status"])} className={field}><option value="active">Active</option><option value="suspended">Suspended</option><option value="revoked">Revoked</option></select></label></div>
      <fieldset className="space-y-2"><legend className="text-xs font-semibold text-slate-600">Assigned properties</legend><div className="grid gap-2 sm:grid-cols-2">{properties.map((property) => <label key={property.id} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={propertyIds.includes(property.id)} onChange={(event) => setPropertyIds((current) => event.target.checked ? [...current, property.id] : current.filter((id) => id !== property.id))} className="h-4 w-4 accent-teal-700"/>{property.name}</label>)}</div></fieldset>
      <button type="button" disabled={!dirty || saving} onClick={() => onSave({ role, status, propertyIds })} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><Save size={14}/>Save access</button>
    </div>}
  </article>;
}
