"use client";

import { useState } from "react";

type Profile = { legalName?: string; taxRegistrationLabel?: string; taxRegistrationNumber?: string; taxJurisdiction?: string; invoicePrefix?: string; footerNote?: string };
type PropertyOption = { id: string; name: string; slug: string; tenantName: string; tenantSlug: string; currency: string; invoiceProfile: Profile };

function Editor({ property }: { property: PropertyOption }) {
  const [profile, setProfile] = useState<Profile>({ invoicePrefix: "ZS", ...property.invoiceProfile });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function save() {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/tenants/" + encodeURIComponent(property.tenantSlug) + "/properties/" + encodeURIComponent(property.slug) + "/invoice-profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? body.error ?? "Invoice profile could not be saved.");
      setProfile({ invoicePrefix: "ZS", ...body.data });
      setNotice("Invoice identity saved. New booking statements will use these details.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invoice profile could not be saved."); }
    finally { setBusy(false); }
  }
  const update = (key: keyof Profile, value: string) => setProfile(current => ({ ...current, [key]: value }));
  return <article className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
    <header><h2 className="text-lg font-semibold">{property.name}</h2><p className="mt-1 text-xs text-[var(--muted)]">{property.tenantName} · /{property.slug} · {property.currency}</p></header>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium">Legal business / invoice name<input value={profile.legalName ?? ""} onChange={event => update("legalName",event.target.value)} maxLength={160} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label>
      <label className="text-sm font-medium">Invoice prefix<input value={profile.invoicePrefix ?? "ZS"} onChange={event => update("invoicePrefix",event.target.value.toUpperCase())} minLength={2} maxLength={12} pattern="[A-Z0-9-]{2,12}" className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label>
      <label className="text-sm font-medium">Tax registration label<input value={profile.taxRegistrationLabel ?? ""} onChange={event => update("taxRegistrationLabel",event.target.value)} maxLength={60} placeholder="e.g. NTN, GST, VAT" className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label>
      <label className="text-sm font-medium">Tax registration number<input value={profile.taxRegistrationNumber ?? ""} onChange={event => update("taxRegistrationNumber",event.target.value)} maxLength={80} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label>
      <label className="text-sm font-medium sm:col-span-2">Tax jurisdiction<input value={profile.taxJurisdiction ?? ""} onChange={event => update("taxJurisdiction",event.target.value)} maxLength={100} placeholder="e.g. Pakistan · Sindh" className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label>
      <label className="text-sm font-medium sm:col-span-2">Invoice footer note<textarea value={profile.footerNote ?? ""} onChange={event => update("footerNote",event.target.value)} maxLength={500} rows={3} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="Optional property-specific payment or tax note."/></label>
    </div>
    <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy} onClick={() => void save()} className="rounded-full bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{busy ? "Saving…" : "Save invoice identity"}</button>{error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}{notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}</div>
  </article>;
}

export default function PropertyInvoiceProfileEditor({ properties }: { properties: PropertyOption[] }) {
  return <div className="space-y-5">{properties.map(property => <Editor key={property.id} property={property}/>)}</div>;
}
