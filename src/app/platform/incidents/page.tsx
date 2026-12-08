"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertTriangle, Loader2, Plus, RefreshCw, ShieldAlert } from "lucide-react";

type Incident = { _id: string; title: string; description: string; affectedService: string; severity: "low" | "medium" | "high" | "critical"; status: "investigating" | "identified" | "monitoring" | "resolved"; updates: { body: string; createdAt: string }[]; createdAt: string; updatedAt: string };
const statusOptions = ["investigating", "identified", "monitoring", "resolved"];
export default function PlatformIncidentsPage() {
  const { status: sessionStatus } = useSession();
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [affectedService, setAffectedService] = useState("platform");
  const [severity, setSeverity] = useState("medium");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/platform/incidents", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Incidents could not be loaded.");
      setIncidents((body.data || []) as Incident[]); setCanManage(Boolean(body.canManage));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Incidents could not be loaded."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (sessionStatus === "unauthenticated") router.replace("/login?callbackUrl=/platform/incidents");
    if (sessionStatus !== "authenticated") return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const response = await fetch("/api/platform/incidents", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || "Incidents could not be loaded.");
        if (active) { setIncidents((body.data || []) as Incident[]); setCanManage(Boolean(body.canManage)); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Incidents could not be loaded."); }
    });
    return () => { active = false; };
  }, [sessionStatus, router]);

  const createIncident = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/platform/incidents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, description, affectedService, severity }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Incident could not be opened.");
      setTitle(""); setDescription(""); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Incident could not be opened."); }
    finally { setBusy(false); }
  };
  const updateIncident = async (incident: Incident, nextStatus: string) => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/platform/incidents", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: incident._id, status: nextStatus, note: notes[incident._id] || "", expectedUpdatedAt: incident.updatedAt }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Incident update failed. Refresh and retry.");
      setNotes(current => ({ ...current, [incident._id]: "" })); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Incident update failed."); }
    finally { setBusy(false); }
  };

  return <main className="space-y-7" data-platform-canvas>
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Platform reliability</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Incident management</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">Record service incidents, communicate status changes and keep an append-only timeline. This is an internal incident register, not automated monitoring or an on-call paging service.</p></div><button type="button" onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold"><RefreshCw size={16} className={busy ? "animate-spin" : ""}/> Refresh</button></header>
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p>}
    {canManage && <form onSubmit={createIncident} className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-2"><div className="sm:col-span-2"><h2 className="font-semibold">Open an incident</h2><p className="mt-1 text-xs text-[var(--muted)]">Only the platform owner can create or update incident records.</p></div><input value={title} onChange={event => setTitle(event.target.value)} required minLength={4} maxLength={120} placeholder="Incident title" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><input value={affectedService} onChange={event => setAffectedService(event.target.value)} required minLength={2} maxLength={80} placeholder="Affected service" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><textarea value={description} onChange={event => setDescription(event.target.value)} required minLength={10} maxLength={3000} rows={3} placeholder="Impact, scope and known symptoms (do not include secrets or guest PII)" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm sm:col-span-2"/><div className="flex flex-wrap items-center gap-3"><select value={severity} onChange={event => setSeverity(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)]"><Plus size={16}/> Open incident</button></div></form>}
    <section className="space-y-4">{incidents.map(incident => <article key={incident._id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="rounded-xl bg-[var(--surface-muted)] p-2 text-[var(--accent-strong)]"><AlertTriangle size={18}/></span><div><h2 className="font-semibold">{incident.title}</h2><p className="mt-1 text-xs text-[var(--muted)]">{incident.affectedService} · {incident.createdAt.slice(0,10)}</p></div></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-[10px] font-bold uppercase">{incident.severity}</span><span className="rounded-full border border-[var(--border)] px-3 py-1 text-[10px] font-bold uppercase">{incident.status}</span></div></div><p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{incident.description}</p><div className="mt-5 border-t border-[var(--border)] pt-4"><p className="text-xs font-semibold">Incident timeline</p><ol className="mt-3 space-y-2">{incident.updates.slice(-6).reverse().map((update, index) => <li key={index} className="flex gap-3 text-xs"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-[var(--accent-strong)]"/><span className="leading-5">{update.body} <span className="text-[var(--muted)]">· {update.createdAt.slice(0,16).replace("T"," ")}</span></span></li>)}</ol></div>{canManage && incident.status !== "resolved" && <div className="mt-5 flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row"><input value={notes[incident._id] || ""} onChange={event => setNotes(current => ({ ...current, [incident._id]: event.target.value }))} maxLength={1000} placeholder="Add an update note (optional)" className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"/><select value={incident.status} onChange={event => void updateIncident(incident, event.target.value)} disabled={busy} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">{statusOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></div>}</article>)}{!incidents.length && <div className="rounded-2xl border border-dashed border-[var(--border)] p-12 text-center text-sm text-[var(--muted)]"><ShieldAlert className="mx-auto mb-3" size={24}/>No incidents have been recorded.</div>}</section>
    <p className="text-xs leading-6 text-[var(--muted)]">The incident timeline is append-only at the application layer and retains the latest 50 updates per incident. Do not enter passwords, API keys, payment credentials or personal guest information.</p>
  </main>;
}
