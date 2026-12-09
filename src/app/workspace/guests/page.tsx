"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2, RefreshCw, Search, Star, UserRound } from "lucide-react";

type Tenant = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type Guest = { id: string; name: string; email: string; bookingCount: number; firstStay: string; lastStay: string; lastBookingAt: string; bookingValueByCurrency: Record<string, number>; label: "standard" | "repeat" | "vip"; internalNotes: { body: string; createdAt: string }[]; conversationCount: number; lastMessageAt: string | null; reviewCount: number; averageRating: number | null; preferences: { bedType: string; floor: string; arrivalNotes: string }; marketingConsent: boolean; marketingConsentAt: string | null };

export default function WorkspaceGuestsPage() {
  const { status } = useSession();
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [propertySlug, setPropertySlug] = useState("");
  const [guests, setGuests] = useState<Guest[]>([]);
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/guests");
    if (status !== "authenticated") return;
    void fetch("/api/tenants", { cache: "no-store" }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Workspaces could not be loaded.");
      const items = (body.data || []) as Tenant[];
      setTenants(items);
      if (items[0]) setTenantSlug(items[0].tenant.slug);
    }).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load workspaces."));
  }, [status, router]);

  useEffect(() => {
    if (!tenantSlug) return;
    void fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties", { cache: "no-store" }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Properties could not be loaded.");
      const items = (body.data || []) as Property[];
      setProperties(items);
      if (items[0]) setPropertySlug(items[0].slug);
    }).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load properties."));
  }, [tenantSlug]);

  const endpoint = useMemo(() => tenantSlug && propertySlug ? "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/guests" : "", [tenantSlug, propertySlug]);
  const loadGuests = async () => {
    if (!endpoint) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint + "?q=" + encodeURIComponent(query), { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Guest CRM could not be loaded.");
      setGuests((body.data || []) as Guest[]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest CRM could not be loaded."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!endpoint) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const response = await fetch(endpoint + "?q=" + encodeURIComponent(query), { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || "Guest CRM could not be loaded.");
        if (active) setGuests((body.data || []) as Guest[]);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Guest CRM could not be loaded."); }
    });
    return () => { active = false; };
  }, [endpoint, query]);

  const updateGuest = async (guest: Guest, values: { label?: string; note?: string }) => {
    if (!endpoint) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guestUserId: guest.id, ...values }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Guest profile could not be updated.");
      await loadGuests();
      setDrafts(current => ({ ...current, [guest.id]: "" }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest profile could not be updated."); }
    finally { setBusy(false); }
  };

  return <main className="mx-auto max-w-[1400px] space-y-8" data-workspace-canvas>
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Guest relationships</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Guest CRM</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">A property-scoped view of repeat stays, guest conversations, verified reviews and staff-only notes. Booking value is kept separate by currency.</p></div><button type="button" onClick={() => void loadGuests()} disabled={busy || !endpoint} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold"><RefreshCw size={16} className={busy ? "animate-spin" : ""}/> Refresh</button></header>
    <section className="grid gap-3 sm:grid-cols-3"><label className="text-xs font-semibold text-[var(--muted)] sm:col-span-1">Workspace<select value={tenantSlug} onChange={event => setTenantSlug(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{tenants.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label><label className="text-xs font-semibold text-[var(--muted)]">Property<select value={propertySlug} onChange={event => setPropertySlug(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label><label className="text-xs font-semibold text-[var(--muted)]">Search guests<div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or email" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></div></label></section>
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p>}
    {busy && !guests.length ? <div className="flex items-center gap-2 py-12 text-sm text-[var(--muted)]"><Loader2 size={18} className="animate-spin"/>Loading guest history…</div> : <section className="grid gap-4 lg:grid-cols-2">{guests.map(guest => <article key={guest.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--surface-muted)]"><UserRound size={18}/></span><div className="min-w-0"><h2 className="truncate font-semibold">{guest.name}</h2><p className="truncate text-xs text-[var(--muted)]">{guest.email || "No email on record"}</p></div></div><select value={guest.label} onChange={event => void updateGuest(guest, { label: event.target.value })} aria-label={"Guest label for " + guest.name} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-xs"><option value="standard">Standard</option><option value="repeat">Repeat guest</option><option value="vip">VIP</option></select></div><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"><div><p className="text-xs text-[var(--muted)]">Stays</p><p className="mt-1 text-xl font-semibold tabular-nums">{guest.bookingCount}</p></div><div><p className="text-xs text-[var(--muted)]">Conversations</p><p className="mt-1 text-xl font-semibold tabular-nums">{guest.conversationCount}</p></div><div><p className="text-xs text-[var(--muted)]">Reviews</p><p className="mt-1 text-xl font-semibold tabular-nums">{guest.reviewCount}</p></div><div><p className="text-xs text-[var(--muted)]">Rating</p><p className="mt-1 flex items-center gap-1 text-xl font-semibold tabular-nums">{guest.averageRating ? guest.averageRating.toFixed(1) : "—"}{guest.averageRating && <Star size={13} fill="currentColor"/>}</p></div></div><p className="mt-4 text-xs text-[var(--muted)]">Latest stay end: {new Date(guest.lastStay).toLocaleDateString()}</p><div className="mt-3 rounded-xl bg-[var(--surface-muted)] p-3"><p className="text-xs font-semibold">Guest-selected stay preferences</p><p className="mt-1 text-xs text-[var(--muted)]">Bed: {guest.preferences?.bedType ?? "any"} · Floor: {guest.preferences?.floor ?? "any"}</p>{guest.preferences?.arrivalNotes ? <p className="mt-2 text-xs leading-5 text-[var(--muted)]">Arrival notes: {guest.preferences.arrivalNotes}</p> : null}<p className="mt-2 text-xs font-semibold">{guest.marketingConsent ? "Marketing consent: opted in" : "Marketing consent: not granted"}</p>{guest.marketingConsentAt ? <p className="mt-1 text-[10px] text-[var(--muted)]">Consent choice recorded {new Date(guest.marketingConsentAt).toLocaleString()}</p> : null}</div><div className="mt-3 flex flex-wrap gap-2">{Object.entries(guest.bookingValueByCurrency).map(([code, value]) => <span key={code} className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs">{code} {value.toLocaleString()}</span>)}</div><div className="mt-5 border-t border-[var(--border)] pt-4"><p className="text-xs font-semibold">Staff-only notes</p>{guest.internalNotes.slice(-3).map((note, index) => <p key={index} className="mt-2 text-xs leading-5 text-[var(--muted)]">{note.body}</p>)}<form onSubmit={event => { event.preventDefault(); void updateGuest(guest, { note: drafts[guest.id] || "" }); }} className="mt-3 flex gap-2"><input value={drafts[guest.id] || ""} onChange={event => setDrafts(current => ({ ...current, [guest.id]: event.target.value }))} required minLength={2} maxLength={500} placeholder="Add an internal note…" className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"/><button disabled={busy} className="rounded-xl border border-[var(--border)] px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Add note</button></form></div></article>)}{!guests.length && <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)] lg:col-span-2">No guest booking history matched this search.</div>}</section>}
    <p className="text-xs leading-6 text-[var(--muted)]">Guest records are visible only to property owners and managers. Notes are internal operational notes: do not record passwords, payment-card details, government identifiers or sensitive personal information.</p>
  </main>;
}
