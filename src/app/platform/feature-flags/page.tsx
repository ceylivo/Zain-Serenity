"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, Plus, RefreshCw, ShieldCheck } from "lucide-react";

type FeatureFlag = { id: string; key: string; description: string; enabled: boolean; rolloutPercentage: number; tenantAllowlist: string[]; updatedAt: string };
type Api = { data?: FeatureFlag[]; error?: { message?: string } };

export default function PlatformFeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/platform/feature-flags", { cache: "no-store" });
      const body = await response.json() as Api;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load feature flags.");
      setFlags(Array.isArray(body.data) ? body.data : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load feature flags."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true); setError("");
      try {
        const response = await fetch("/api/platform/feature-flags", { cache: "no-store" });
        const body = await response.json() as Api;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load feature flags.");
        if (active) setFlags(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load feature flags."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  async function update(flag: FeatureFlag, patch: Partial<Pick<FeatureFlag, "enabled" | "rolloutPercentage">>) {
    setBusy(flag.key); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/feature-flags", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: flag.key, ...patch }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "Unable to update feature flag.");
      setNotice(flag.key + " updated."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update feature flag."); }
    finally { setBusy(""); }
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("create"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/feature-flags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, description }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "Unable to create feature flag.");
      setKey(""); setDescription(""); setNotice("Feature flag created disabled by default."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create feature flag."); }
    finally { setBusy(""); }
  }

  return <div className="mx-auto max-w-6xl space-y-7">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Controlled delivery</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Feature rollout manager</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Create guarded releases, enable a capability for selected tenants, or gradually expand deterministic percentage rollouts. New flags start disabled.</p></div><button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button></header>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <form onSubmit={create} className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
      <label className="text-xs font-semibold text-[var(--muted)]">Flag key<input required minLength={3} maxLength={80} pattern="[a-z][a-z0-9-]*" value={key} onChange={event => setKey(event.target.value)} placeholder="stay-companion-v2" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      <label className="text-xs font-semibold text-[var(--muted)]">Purpose and release notes<input required minLength={8} maxLength={500} value={description} onChange={event => setDescription(event.target.value)} placeholder="Enable the new guest companion experience..." className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      <button disabled={busy==="create"} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50"><Plus size={15}/>Create disabled flag</button>
    </form>
    <section className="space-y-3">{loading ? <p className="p-8 text-center text-sm text-[var(--muted)]">Loading rollout configuration…</p> : flags.length === 0 ? <div className="rounded-2xl border border-dashed border-[var(--border)] p-12 text-center"><Flag className="mx-auto mb-3 text-[var(--muted)]"/><p className="font-semibold">No feature flags configured</p><p className="mt-1 text-sm text-[var(--muted)]">Create the first flag above. It will remain off until explicitly enabled.</p></div> : flags.map(flag => <article key={flag.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><code className="text-sm font-bold">{flag.key}</code><span className={"rounded-full px-2.5 py-1 text-[10px] font-bold " + (flag.enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")}>{flag.enabled ? "Enabled" : "Disabled"}</span></div><p className="mt-2 text-sm text-[var(--muted)]">{flag.description}</p><p className="mt-2 text-xs text-[var(--muted)]">{flag.tenantAllowlist.length} tenant overrides · updated {new Date(flag.updatedAt).toLocaleString()}</p></div><button disabled={Boolean(busy)} onClick={() => void update(flag, { enabled: !flag.enabled })} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy===flag.key ? "Saving…" : flag.enabled ? "Disable" : "Enable"}</button></div><div className="mt-5 flex flex-wrap items-center gap-3"><label className="text-xs font-semibold text-[var(--muted)]">Gradual rollout <select value={flag.rolloutPercentage} disabled={Boolean(busy)} onChange={event => void update(flag, { rolloutPercentage: Number(event.target.value) })} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]">{[0,1,5,10,25,50,75,100].map(value=><option key={value} value={value}>{value}%</option>)}</select></label><span className="inline-flex items-center gap-1 text-xs text-[var(--muted)]"><ShieldCheck size={14}/>Stable tenant cohort</span></div></article>)}</section>
  </div>;
}
