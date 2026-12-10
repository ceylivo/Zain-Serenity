"use client";

import { useState } from "react";
import Link from "next/link";

type Option = { id: string; name: string; slug?: string; email?: string };
type Grant = {
  id: string;
  tenant: Option;
  grantedTo: Option;
  grantedBy?: Option;
  reason: string;
  expiresAt: string;
  revokedAt?: string | null;
  revocationReason?: "owner_revoked" | "expired" | null;
  createdAt: string;
  active: boolean;
};

export default function PlatformSupportConsole({ tenants, maintainers, initialGrants }: { tenants: Option[]; maintainers: Option[]; initialGrants: Grant[] }) {
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [grantedToUserId, setGrantedToUserId] = useState(maintainers[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [grants, setGrants] = useState(initialGrants);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function createGrant() {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/support-grants", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, grantedToUserId, reason, durationMinutes: Number(durationMinutes) }),
      });
      const body = await response.json();
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? body.error ?? "Support grant could not be created.");
      const created = body.data as { id: string; tenant: Option; grantedTo: Option; expiresAt: string; createdAt: string };
      setGrants(current => [{ id: created.id, tenant: created.tenant, grantedTo: created.grantedTo, reason, expiresAt: created.expiresAt, createdAt: created.createdAt, active: true }, ...current].slice(0, 50));
      setNotice("Read-only support access granted. The maintainer's access expires automatically.");
      setReason("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Support grant could not be created.");
    } finally { setBusy(false); }
  }

  async function revoke(grantId: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/support-grants/" + grantId, { method: "PATCH" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Support grant could not be revoked.");
      setGrants(current => current.map(grant => grant.id === grantId ? { ...grant, active: false, revokedAt: new Date().toISOString() } : grant));
      setNotice("Support access revoked immediately.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Support grant could not be revoked.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-7">
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div><h2 className="text-lg font-semibold">Grant temporary support access</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">Only platform maintainers can receive access. It is read-only, workspace-scoped, audited on every access and automatically expires after at most four hours. This does not impersonate an owner or grant booking/payment mutation rights.</p></div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium">Workspace<select value={tenantId} onChange={event => setTenantId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" required><option value="">Choose workspace</option>{tenants.map(item => <option key={item.id} value={item.id}>{item.name} · {item.slug}</option>)}</select></label>
        <label className="text-sm font-medium">Platform maintainer<select value={grantedToUserId} onChange={event => setGrantedToUserId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" required><option value="">Choose maintainer</option>{maintainers.map(item => <option key={item.id} value={item.id}>{item.name} · {item.email}</option>)}</select></label>
        <label className="text-sm font-medium">Duration<select value={durationMinutes} onChange={event => setDurationMinutes(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="120">2 hours</option><option value="240">4 hours (maximum)</option></select></label>
        <label className="text-sm font-medium md:col-span-2">Support reason<textarea value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={500} rows={3} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="Describe the support request, scope and why temporary access is necessary." required /></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={busy || !tenantId || !grantedToUserId || reason.trim().length < 10} onClick={() => void createGrant()} className="rounded-full bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{busy ? "Saving…" : "Grant read-only access"}</button><span className="text-xs text-[var(--muted)]">Every grant and revocation creates an audit record.</span></div>
      {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p> : null}
    </section>
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-5 py-4"><h2 className="font-semibold">Recent support grants</h2><p className="mt-1 text-xs text-[var(--muted)]">The latest 50 grants, including expired and revoked records.</p></div>
      <div className="divide-y divide-[var(--border)]">{grants.length ? grants.map(grant => {
        const active = grant.active && !grant.revokedAt;
        return <div key={grant.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0"><p className="font-semibold">{grant.tenant?.name ?? "Workspace"} <span className="font-normal text-[var(--muted)]">→</span> {grant.grantedTo?.name ?? "Maintainer"}</p><p className="mt-1 text-xs text-[var(--muted)]">{grant.grantedTo?.email} · {grant.reason}</p><p className="mt-1 text-xs text-[var(--muted)]">Expires {new Date(grant.expiresAt).toLocaleString()} · Granted {new Date(grant.createdAt).toLocaleString()}</p></div>
          <div className="flex items-center gap-3"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold">{active ? "Active · read only" : grant.revocationReason === "expired" ? "Expired" : grant.revokedAt ? "Revoked" : "Expired"}</span>{active ? <><Link href={"/platform/support/" + grant.tenant.id} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold">Open read-only view</Link><button type="button" disabled={busy} onClick={() => void revoke(grant.id)} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-50">Revoke now</button></> : null}</div>
        </div>;
      }) : <p className="px-5 py-8 text-sm text-[var(--muted)]">No support grants have been issued.</p>}</div>
    </section>
  </div>;
}
