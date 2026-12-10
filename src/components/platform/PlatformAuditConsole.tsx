"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Download, RefreshCw, ShieldCheck } from "lucide-react";

type AuditRecord = {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: "success" | "denied" | "failure";
  createdAt: string;
  actorUserId: string;
  tenantId: string;
  propertyId: string;
  requestId: string;
};
type AuditResponse = {
  data: AuditRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number; hasPrevious: boolean; hasNext: boolean };
  summary: { success: number; denied: number; failure: number; total: number };
  exportLimit: number;
};

const dateValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
};

export default function PlatformAuditConsole() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [outcome, setOutcome] = useState("");
  const [action, setAction] = useState("");
  const [resourceType, setResourceType] = useState("");
  const [from, setFrom] = useState(() => dateValue(new Date(Date.now() - 7 * 86400000)));
  const [to, setTo] = useState(() => dateValue(new Date()));
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: "50" });
    if (outcome) params.set("outcome", outcome);
    if (action.trim()) params.set("action", action.trim());
    if (resourceType.trim()) params.set("resourceType", resourceType.trim());
    if (from) params.set("from", new Date(from + "T00:00:00").toISOString());
    if (to) params.set("to", new Date(to + "T23:59:59.999").toISOString());
    return params.toString();
  }, [page, outcome, action, resourceType, from, to]);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/platform/operations/audit?" + query, { cache: "no-store", signal });
      const body = await response.json() as AuditResponse | { error?: string };
      if (!response.ok) throw new Error("error" in body ? body.error || "Audit records could not be loaded." : "Audit records could not be loaded.");
      setData(body as AuditResponse);
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Audit records could not be loaded.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  function resetFilters() {
    setOutcome("");
    setAction("");
    setResourceType("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const params = new URLSearchParams(query);
      params.delete("page");
      params.delete("limit");
      params.set("format", "csv");
      const response = await fetch("/api/platform/operations/audit?" + params.toString(), { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json() as { error?: string };
        throw new Error(body.error || "Audit export failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "zain-serenity-audit-export.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Audit export failed.");
    } finally {
      setExporting(false);
    }
  }

  const summary = data?.summary;
  const pagination = data?.pagination;

  return <div className="space-y-6">
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: "Matching events", value: summary?.total ?? "—" },
        { label: "Successful actions", value: summary?.success ?? "—" },
        { label: "Denied actions", value: summary?.denied ?? "—" },
        { label: "Failed actions", value: summary?.failure ?? "—" },
      ].map((item) => <article key={item.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <p className="text-xs font-semibold text-[var(--muted)]">{item.label}</p>
        <p className="mt-3 text-2xl font-semibold tabular-nums">{typeof item.value === "number" ? new Intl.NumberFormat().format(item.value) : item.value}</p>
      </article>)}
    </section>

    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-[var(--accent-strong)]"/><h2 className="font-semibold">Audit search & export</h2></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""}/>Refresh</button>
          <button type="button" onClick={() => void exportCsv()} disabled={exporting || !data?.pagination.total} className="inline-flex items-center gap-2 rounded-full bg-[var(--action-bg)] px-4 py-2 text-xs font-semibold text-[var(--action-fg)] disabled:opacity-50"><Download size={14}/>{exporting ? "Preparing…" : "Export CSV (up to 5,000)"}</button>
        </div>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="text-xs font-semibold text-[var(--muted)]">Outcome<select value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1); }} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="">All outcomes</option><option value="success">Success</option><option value="denied">Denied</option><option value="failure">Failure</option></select></label>
        <label className="text-xs font-semibold text-[var(--muted)]">Action contains<input value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} maxLength={120} placeholder="e.g. booking.cancel" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm font-normal text-[var(--foreground)]"/></label>
        <label className="text-xs font-semibold text-[var(--muted)]">Resource type<input value={resourceType} onChange={(event) => { setResourceType(event.target.value); setPage(1); }} maxLength={80} placeholder="e.g. payment" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm font-normal text-[var(--foreground)]"/></label>
        <label className="text-xs font-semibold text-[var(--muted)]">From<input type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1); }} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
        <label className="text-xs font-semibold text-[var(--muted)]">To<input type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">Filters are applied server-side. Network addresses and user-agent fingerprints are intentionally excluded from this general-purpose view.</p><button type="button" onClick={resetFilters} className="text-xs font-semibold text-[var(--accent-strong)]">Clear filters</button></div>
    </section>

    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p>}
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4"><div className="flex items-center gap-2"><Activity size={17}/><h2 className="font-semibold">Event ledger</h2></div><span className="text-xs text-[var(--muted)]">{pagination ? "Page " + pagination.page + " of " + pagination.totalPages + " · " + pagination.total + " events" : "Loading…"}</span></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-[var(--surface-muted)] text-[11px] uppercase tracking-wide text-[var(--muted)]"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">Outcome</th><th className="px-4 py-3">Actor / scope</th><th className="px-4 py-3">Request ID</th></tr></thead>
          <tbody className="divide-y divide-[var(--border)]">
            {data?.data.map((record) => <tr key={record.id} className="align-top">
              <td className="whitespace-nowrap px-4 py-4 text-xs text-[var(--muted)]">{new Date(record.createdAt).toLocaleString()}</td>
              <td className="px-4 py-4"><p className="font-semibold">{record.action}</p><p className="mt-1 text-[11px] text-[var(--muted)]">{record.id.slice(-8)}</p></td>
              <td className="px-4 py-4"><p>{record.resourceType}</p><p className="mt-1 max-w-40 truncate text-[11px] text-[var(--muted)]">{record.resourceId || "—"}</p></td>
              <td className="px-4 py-4"><span className={"rounded-full px-2.5 py-1 text-[11px] font-semibold " + (record.outcome === "success" ? "bg-emerald-500/10 text-emerald-700" : record.outcome === "denied" ? "bg-amber-500/10 text-amber-700" : "bg-red-500/10 text-red-700")}>{record.outcome}</span></td>
              <td className="px-4 py-4 text-[11px] text-[var(--muted)]"><p>Actor: {record.actorUserId ? record.actorUserId.slice(-8) : "system / unknown"}</p><p className="mt-1">Tenant: {record.tenantId ? record.tenantId.slice(-8) : "—"}</p><p className="mt-1">Property: {record.propertyId ? record.propertyId.slice(-8) : "—"}</p></td>
              <td className="px-4 py-4 text-[11px] text-[var(--muted)]">{record.requestId || "—"}</td>
            </tr>)}
            {!loading && !data?.data.length && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-[var(--muted)]">No audit events match these filters.</td></tr>}
            {loading && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-[var(--muted)]">Loading audit records…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-4"><p className="text-xs text-[var(--muted)]">Immutable event history · newest first</p><div className="flex gap-2"><button type="button" disabled={!pagination?.hasPrevious || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-40"><ChevronLeft size={14}/>Previous</button><button type="button" disabled={!pagination?.hasNext || loading} onClick={() => setPage((value) => value + 1)} className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-40">Next<ChevronRight size={14}/></button></div></div>
    </section>
  </div>;
}
