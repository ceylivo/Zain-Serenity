"use client";

import { useEffect, useState } from "react";
import { Activity, Clock3, Eye, Radio, RefreshCw } from "lucide-react";

type Pulse = { windowMinutes: number; activeVisitors: number; activeSessions: number; activePages: { path: string; sessions: number }[]; refreshedAt: string; locationPrecision: string };

export default function PlatformLivePulse() {
  const [data, setData] = useState<Pulse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const load = async () => {
      try {
        const response = await fetch("/api/platform/live", { cache: "no-store" });
        const body = await response.json() as Pulse | { error?: string };
        if (!response.ok) throw new Error("error" in body ? body.error || "Live activity is unavailable." : "Live activity is unavailable.");
        if (active) { setData(body as Pulse); setError(""); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Live activity is unavailable.");
      } finally { if (active) setLoading(false); }
    };
    void load();
    timer = setInterval(() => void load(), 30_000);
    return () => { active = false; if (timer) clearInterval(timer); };
  }, []);

  return <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-strong)]"><Radio size={14}/> LIVE · LAST 5 MINUTES</p><h2 className="mt-2 text-xl font-semibold">Visitor pulse</h2><p className="mt-1 text-sm text-[var(--muted)]">Recent anonymous sessions and the public pages they are viewing.</p></div>
      <span className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--muted)]"><RefreshCw size={13} className={loading ? "animate-spin" : ""}/> Refreshes every 30 seconds</span>
    </div>
    {error ? <p role="status" className="mt-5 text-sm text-[var(--muted)]">{error}</p> : <div className="mt-6 grid gap-5 lg:grid-cols-[.7fr_1.3fr]">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[var(--surface-muted)] p-5"><Activity size={18} className="text-[var(--accent-strong)]"/><p className="mt-3 text-3xl font-semibold tabular-nums">{data?.activeVisitors ?? "—"}</p><p className="mt-1 text-xs text-[var(--muted)]">Active visitors</p></div>
        <div className="rounded-2xl bg-[var(--surface-muted)] p-5"><Eye size={18} className="text-[var(--accent-strong)]"/><p className="mt-3 text-3xl font-semibold tabular-nums">{data?.activeSessions ?? "—"}</p><p className="mt-1 text-xs text-[var(--muted)]">Active sessions</p></div>
      </div>
      <div className="min-w-0"><div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--muted)]"><Clock3 size={14}/> Most recently active public pages</div>{data?.activePages.length ? <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">{data.activePages.map(page=><div key={page.path} className="flex items-center justify-between gap-3 px-4 py-3"><span className="min-w-0 truncate text-sm font-medium">{page.path}</span><span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs tabular-nums">{page.sessions} sessions</span></div>)}</div> : <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted)]">No visitor sessions recorded in the last five minutes.</div>}</div>
    </div>}
    <p className="mt-5 text-[11px] leading-5 text-[var(--muted)]">This is near-real-time activity based on anonymous browser/session identifiers, not a live camera or identity tracker. Precise visitor locations are not collected, so no geographic location is inferred or displayed.</p>
  </section>;
}
