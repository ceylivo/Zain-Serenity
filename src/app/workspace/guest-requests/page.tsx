"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Headset, RefreshCw } from "lucide-react";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type GuestRequest = { id: string; bookingId: string; category: string; title: string; description: string; requestedChanges?: { kind: string; checkIn?: string; checkOut?: string; guests?: number; children?: number; roomPreference?: string; reason?: string } | null; latestStaffNote?: string | null; status: string; assignedTo: string | null; createdAt: string };
type Api<T> = { data?: T; error?: { message?: string } };

export default function GuestRequestsPage() {
  const { status } = useSession();
  const router = useRouter();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [requests, setRequests] = useState<GuestRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const selectedTenant = useMemo(() => memberships.find(item => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/login?callbackUrl=/workspace/guest-requests"); return; }
    if (status !== "authenticated") return;
    let active = true;
    void fetch("/api/tenants", { cache: "no-store" }).then(async response => {
      const body = await response.json() as Api<Membership[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
      if (active) { const items = Array.isArray(body.data) ? body.data : []; setMemberships(items); setTenantSlug(items[0]?.tenant.slug || ""); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties", { cache: "no-store" }).then(async response => {
      const body = await response.json() as Api<Property[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load properties.");
      if (active) { const items = Array.isArray(body.data) ? body.data : []; setProperties(items); setPropertySlug(items[0]?.slug || ""); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); });
    return () => { active = false; };
  }, [tenantSlug]);

  const load = useCallback(async () => {
    if (!tenantSlug || !propertySlug) return;
    setLoading(true); setError("");
    try {
      const url = "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/guest-requests";
      const response = await fetch(url, { cache: "no-store" });
      const body = await response.json() as Api<GuestRequest[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load guest requests.");
      setRequests(Array.isArray(body.data) ? body.data : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load guest requests."); }
    finally { setLoading(false); }
  }, [tenantSlug, propertySlug]);
  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      setLoading(true); setError("");
      try {
        const url = "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/guest-requests";
        const response = await fetch(url, { cache: "no-store" });
        const body = await response.json() as Api<GuestRequest[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load guest requests.");
        if (active) setRequests(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load guest requests."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug]);

  async function changeStatus(item: GuestRequest, next: string) {
    if (["resolved", "closed"].includes(next) && (noteDrafts[item.id] ?? "").trim().length < 2) {
      setError("Add a response note of at least 2 characters before resolving or closing this request.");
      return;
    }
    setBusy(item.id); setError("");
    try {
      const url = "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/guest-requests";
      const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: item.id, status: next, note: noteDrafts[item.id] || "" }) });
      const body = await response.json() as Api<unknown>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to update request.");
      setNoteDrafts(current => ({ ...current, [item.id]: "" }));
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update request."); }
    finally { setBusy(""); }
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Guest experience</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Guest service desk</h1><p className="mt-2 text-sm text-[var(--muted)]">Turn guest requests into accountable property work. Updates are visible to the booking guest.</p></div><button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button></header>
    <section className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--muted)]">Workspace<select value={tenantSlug} onChange={event => { setRequests([]); setProperties([]); setPropertySlug(""); setTenantSlug(event.target.value); }} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]">{memberships.map(item=><option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label><label className="text-xs font-semibold text-[var(--muted)]">Property<select value={propertySlug} onChange={event => { setRequests([]); setPropertySlug(event.target.value); }} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]">{properties.map(item=><option key={item._id} value={item.slug}>{item.name}</option>)}</select></label></section>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {loading ? <p className="p-10 text-center text-sm text-[var(--muted)]">Loading guest requests…</p> : requests.length === 0 ? <div className="rounded-2xl border border-dashed border-[var(--border)] p-12 text-center"><Headset className="mx-auto mb-3 text-[var(--muted)]"/><p className="font-semibold">No guest requests</p><p className="mt-1 text-sm text-[var(--muted)]">New requests from active bookings will appear here.</p></div> : <section className="space-y-3">{requests.map(item=><article key={item.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-bold uppercase">{item.category.replaceAll("_"," ")}</span><span className="text-xs text-[var(--muted)]">{new Date(item.createdAt).toLocaleString()}</span></div><h2 className="mt-3 text-lg font-semibold">{item.title}</h2><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.description || "No additional details provided."}</p><p className="mt-3 text-xs text-[var(--muted)]">Booking reference: {item.bookingId.slice(-8).toUpperCase()}</p>{item.requestedChanges && <div className="mt-3 rounded-xl bg-[var(--surface-muted)] p-3 text-sm"><p className="font-semibold">{item.requestedChanges.kind.replaceAll("_"," ")}</p>{item.requestedChanges.checkIn && <p className="mt-1 text-xs text-[var(--muted)]">Requested stay: {new Date(item.requestedChanges.checkIn).toLocaleDateString()} – {new Date(item.requestedChanges.checkOut || "").toLocaleDateString()}</p>}{item.requestedChanges.guests && <p className="mt-1 text-xs text-[var(--muted)]">Guests: {item.requestedChanges.guests} adults · {item.requestedChanges.children || 0} children</p>}{item.requestedChanges.roomPreference && <p className="mt-1 text-xs text-[var(--muted)]">Room preference: {item.requestedChanges.roomPreference}</p>}{item.requestedChanges.reason && <p className="mt-1 text-xs text-[var(--muted)]">Reason: {item.requestedChanges.reason}</p>}</div>}{item.latestStaffNote && <p className="mt-2 text-xs text-[var(--muted)]">Last response: {item.latestStaffNote}</p>}<label className="mt-3 block text-xs font-semibold text-[var(--muted)]">Response note (visible to guest)<textarea maxLength={500} rows={2} value={noteDrafts[item.id] || ""} onChange={event=>setNoteDrafts(current=>({...current,[item.id]:event.target.value}))} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)]"/></label></div><label className="text-xs font-semibold text-[var(--muted)]">Status<select value={item.status} disabled={busy===item.id || item.status==="closed"} onChange={event => void changeStatus(item,event.target.value)} className="mt-1 block rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]">{["open","in_progress","resolved","closed"].map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label></div></article>)}</section>}
    <p className="text-xs text-[var(--muted)]">{selectedTenant ? "Workspace: " + selectedTenant.tenant.name + " · " : ""}Requests are scoped to the selected tenant and property. Guest identities are represented by account IDs rather than exposing private profile details.</p>
  </div>;
}
