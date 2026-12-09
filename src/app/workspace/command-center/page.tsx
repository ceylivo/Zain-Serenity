"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Activity, AlertTriangle, ArrowUpRight, ClipboardList, Loader2, Plus, RefreshCw, Wallet } from "lucide-react";

type Tenant = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type Intelligence = { periodDays: number; dailyChecklist: { code: string; priority: string; task: string; action: string; count: number; completed: boolean }[]; bookingValues: { _id: string; bookingValue: number; bookings: number }[]; paymentStates: { _id: { currency: string; status: string }; amount: number; count: number }[]; expenses: { _id: string; amount: number; entries: number }[]; leakage: { code: string; severity: string; count: number; title: string; action: string }[]; recommendations: { code: string; title: string; detail: string }[]; operations: Record<string, number> };
type Entry = { _id: string; entryType: string; category: string; description: string; amount: number; currency: string; occurredAt: string };
type Scenario = { note: string; results: { currency: string; baselineOccupancyPercent: number; projectedOccupancyPercent: number; baselineADR: number; projectedADR: number; baselineRevenue: number; projectedRevenue: number; projectedRevenueDelta: number }[]; assumptions: { rateChangePercent: number; occupancyChangePoints: number } };
type Handover = { _id: string; shiftLabel: string; shiftDate: string; summary: string; status: string; outstandingItems: { title: string; detail?: string; priority: string; completed: boolean }[]; attendanceNotes: { staffName: string; status: string; note: string; recordedAt: string }[]; updatedAt: string };

export default function WorkspaceCommandCenterPage() {
  const { status } = useSession();
  const router = useRouter();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantSlug, setTenantSlug] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [propertySlug, setPropertySlug] = useState("");
  const [intelligence, setIntelligence] = useState<Intelligence | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [entryType, setEntryType] = useState("expense");
  const [category, setCategory] = useState("Operations");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("PKR");
  const [shiftLabel, setShiftLabel] = useState("Evening shift");
  const [shiftSummary, setShiftSummary] = useState("");
  const [handoverTaskTitle, setHandoverTaskTitle] = useState("");
  const [handoverTaskPriority, setHandoverTaskPriority] = useState("normal");
  const [attendanceStaffName, setAttendanceStaffName] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState("present");
  const [attendanceNote, setAttendanceNote] = useState("");
  const [rateChangePercent, setRateChangePercent] = useState(0);
  const [occupancyChangePoints, setOccupancyChangePoints] = useState(0);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [scenarioBase, setScenarioBase] = useState("");
  const [scenarioBusy, setScenarioBusy] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/command-center");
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

  const base = useMemo(() => tenantSlug && propertySlug ? "/api/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) : "", [tenantSlug, propertySlug]);
  const selectedRole = tenants.find(item => item.tenant.slug === tenantSlug)?.role ?? "";
  const canManageFinance = selectedRole === "tenant_owner" || selectedRole === "property_manager";
  const refresh = async () => {
    if (!base) return;
    setBusy(true); setError("");
    try {
      const [i, f, h] = await Promise.all([fetch(base + "/intelligence", { cache: "no-store" }), fetch(base + "/finance", { cache: "no-store" }), fetch(base + "/handovers", { cache: "no-store" })]);
      const [ib, fb, hb] = await Promise.all([i.json(), f.json(), h.json()]);
      for (const response of [i, f, h]) if (!response.ok) throw new Error("This account may not have permission to view every command-centre module.");
      setIntelligence(ib.data as Intelligence); setEntries((fb.data?.entries || []) as Entry[]); setHandovers((hb.data || []) as Handover[]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The command centre could not be loaded."); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!base) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setBusy(true); setError("");
      try {
        const [i, f, h] = await Promise.all([fetch(base + "/intelligence", { cache: "no-store" }), fetch(base + "/finance", { cache: "no-store" }), fetch(base + "/handovers", { cache: "no-store" })]);
        const [ib, fb, hb] = await Promise.all([i.json(), f.json(), h.json()]);
        for (const response of [i, f, h]) if (!response.ok) throw new Error("This account may not have permission to view every command-centre module.");
        if (active) { setIntelligence(ib.data as Intelligence); setEntries((fb.data?.entries || []) as Entry[]); setHandovers((hb.data || []) as Handover[]); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "The command centre could not be loaded."); }
      finally { if (active) setBusy(false); }
    });
    return () => { active = false; };
  }, [base]);

  const submitEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!base) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(base + "/finance", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ entryType, category, description, amount: Number(amount), currency }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The entry could not be recorded.");
      setDescription(""); setAmount(""); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The entry could not be recorded."); }
    finally { setBusy(false); }
  };
  const submitHandover = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!base) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(base + "/handovers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shiftLabel, shiftDate: new Date().toISOString().slice(0, 10), summary: shiftSummary, outstandingItems: handoverTaskTitle.trim() ? [{ title: handoverTaskTitle.trim(), priority: handoverTaskPriority }] : [], attendanceNotes: attendanceStaffName.trim() ? [{ staffName: attendanceStaffName.trim(), status: attendanceStatus, note: attendanceNote.trim() }] : [] }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The handover could not be saved.");
      setShiftSummary(""); setHandoverTaskTitle(""); setHandoverTaskPriority("normal"); setAttendanceStaffName(""); setAttendanceStatus("present"); setAttendanceNote(""); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The handover could not be saved."); }
    finally { setBusy(false); }
  };

  const toggleHandoverItem = async (handover: Handover, itemIndex: number, completed: boolean) => {
    if (!base || busy || handover.status === "closed") return;
    setBusy(true); setError("");
    try {
      const response = await fetch(base + "/handovers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: handover._id, updatedAt: handover.updatedAt, action: completed ? "complete_item" : "reopen_item", itemIndex, completed }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The handover checklist could not be updated.");
      setHandovers(current => current.map(item => item._id === handover._id ? body.data as Handover : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The handover checklist could not be updated.");
    } finally { setBusy(false); }
  };

  const submitScenario = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!base) return;
    setScenarioBusy(true); setError("");
    try {
      const response = await fetch(base + "/intelligence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rateChangePercent, occupancyChangePoints }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "The revenue scenario could not be calculated.");
      setScenario(body.data as Scenario); setScenarioBase(base);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The revenue scenario could not be calculated."); }
    finally { setScenarioBusy(false); }
  };


  return <div className="mx-auto max-w-[1500px] space-y-8" data-workspace-canvas>
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Owner operating intelligence</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Property command centre</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">A practical daily view of revenue signals, operational blockers, manual cashbook records and shift continuity. Booking value and collected payments remain separate and currency-specific.</p></div><button type="button" onClick={() => void refresh()} disabled={busy || !base} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold disabled:opacity-50"><RefreshCw size={16} className={busy ? "animate-spin" : ""}/> Refresh data</button></header>
    <section className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--muted)]">Workspace<select value={tenantSlug} onChange={event => setTenantSlug(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{tenants.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select></label><label className="text-xs font-semibold text-[var(--muted)]">Property<select value={propertySlug} onChange={event => setPropertySlug(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}</select></label></section>
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">{error}</p>}
    {busy && !intelligence ? <div className="flex items-center gap-2 py-16 text-sm text-[var(--muted)]"><Loader2 className="animate-spin" size={18}/>Loading property intelligence…</div> : intelligence && <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{Object.entries(intelligence.operations).map(([key, value]) => <article key={key} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><p className="text-xs capitalize text-[var(--muted)]">{key.replace(/[A-Z]/g, letter => " " + letter.toLowerCase())}</p><p className="mt-3 text-3xl font-semibold tabular-nums">{value}</p></article>)}</section>
      <section className="grid gap-5 xl:grid-cols-2"><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><AlertTriangle size={18}/><h2 className="font-semibold">Profit leakage radar</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Actionable exceptions from recorded property data · not an accounting statement</p><div className="mt-5 space-y-3">{intelligence.leakage.length ? intelligence.leakage.map(item => <div key={item.code} className="rounded-xl border border-[var(--border)] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{item.title}</p><span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-bold uppercase">{item.severity} · {item.count}</span></div><p className="mt-2 text-xs leading-6 text-[var(--muted)]">{item.action}</p></div>) : <p className="rounded-xl bg-[var(--surface-muted)] p-4 text-sm">No current exceptions detected by the available checks.</p>}</div></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><Activity size={18}/><h2 className="font-semibold">Revenue coach</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Rule-based suggestions from your own data · no paid AI or market-data dependency</p><div className="mt-5 space-y-3">{intelligence.recommendations.map(item => <div key={item.code} className="rounded-xl bg-[var(--surface-muted)] p-4"><p className="text-sm font-semibold">{item.title}</p><p className="mt-2 text-xs leading-6 text-[var(--muted)]">{item.detail}</p></div>)}</div></article></section>
      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><ClipboardList size={18}/><h2 className="font-semibold">Daily operations copilot</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Deterministic checklist generated from current operational exceptions. Tasks are suggestions, not automatically assigned or marked complete.</p><div className="mt-5 space-y-3">{intelligence.dailyChecklist.length ? intelligence.dailyChecklist.map(item => <div key={item.code} className="rounded-xl border border-[var(--border)] p-4"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{item.task}</p><span className="text-[10px] font-bold uppercase text-[var(--muted)]">{item.priority} · {item.count}</span></div><p className="mt-2 text-xs leading-6 text-[var(--muted)]">{item.action}</p></div>) : <p className="rounded-xl bg-[var(--surface-muted)] p-4 text-sm">No operational exceptions are currently generating checklist items.</p>}</div></article>
        <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><Activity size={18}/><h2 className="font-semibold">Revenue scenario planner</h2></div><p className="mt-1 text-xs leading-6 text-[var(--muted)]">Simulate changes to average room rate and occupancy for the rolling 30-day window. This never changes live rates or inventory.</p><form onSubmit={submitScenario} className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-xs text-[var(--muted)]">Rate change (%)<input type="number" min="-50" max="50" step="1" value={rateChangePercent} onChange={event => setRateChangePercent(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><label className="text-xs text-[var(--muted)]">Occupancy change (percentage points)<input type="number" min="-30" max="30" step="1" value={occupancyChangePoints} onChange={event => setOccupancyChangePoints(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/></label><button disabled={scenarioBusy} className="rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50 sm:col-span-2">{scenarioBusy ? "Calculating…" : "Run scenario"}</button></form>{scenario && scenarioBase === base && <div className="mt-5 space-y-3">{scenario.results.map(item => <div key={item.currency} className="rounded-xl bg-[var(--surface-muted)] p-4"><div className="flex items-center justify-between gap-3"><p className="font-semibold">{item.currency}</p><p className="text-xs text-[var(--muted)]">Occupancy {item.baselineOccupancyPercent}% → {item.projectedOccupancyPercent}%</p></div><div className="mt-3 grid grid-cols-2 gap-3 text-xs"><div><p className="text-[var(--muted)]">Baseline revenue</p><p className="mt-1 text-sm font-semibold tabular-nums">{item.baselineRevenue.toLocaleString()}</p></div><div><p className="text-[var(--muted)]">Scenario revenue</p><p className="mt-1 text-sm font-semibold tabular-nums">{item.projectedRevenue.toLocaleString()}</p></div></div><p className="mt-2 text-xs text-[var(--muted)]">ADR {item.baselineADR.toLocaleString()} → {item.projectedADR.toLocaleString()} · Change {item.projectedRevenueDelta.toLocaleString()}</p></div>)}<p className="text-xs leading-5 text-[var(--muted)]">{scenario.note}</p></div>}</article>
      </section>
      <section className="grid gap-5 xl:grid-cols-2"><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><Wallet size={18}/><h2 className="font-semibold">Cashbook & expense ledger</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Manual records only. These entries do not mutate bookings or payment records.</p>{canManageFinance && <form onSubmit={submitEntry} className="mt-5 grid gap-3 sm:grid-cols-2"><select value={entryType} onChange={event => setEntryType(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option value="expense">Expense</option><option value="income">Other income</option><option value="cash_in">Cash received</option><option value="cash_out">Cash paid out</option></select><input value={category} onChange={event => setCategory(event.target.value)} required minLength={2} maxLength={60} aria-label="Category" placeholder="Category" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><input value={description} onChange={event => setDescription(event.target.value)} required minLength={2} maxLength={500} aria-label="Description" placeholder="What was this for?" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm sm:col-span-2"/><input type="number" value={amount} onChange={event => setAmount(event.target.value)} required max="1000000000" step={currency === "JPY" ? "1" : currency === "KWD" ? "0.001" : "0.01"} min={currency === "JPY" ? "1" : currency === "KWD" ? "0.001" : "0.01"} aria-label="Amount" placeholder="Amount" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><select value={currency} onChange={event => setCurrency(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option>PKR</option><option>USD</option><option>JPY</option><option>KWD</option></select><button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50 sm:col-span-2"><Plus size={16}/> Record entry</button></form>}<div className="mt-5 space-y-2">{entries.slice(0,8).map(entry => <div key={entry._id} className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{entry.category} · {entry.description}</p><p className="text-xs text-[var(--muted)]">{entry.entryType} · {new Date(entry.occurredAt).toLocaleDateString()}</p></div><p className="shrink-0 font-semibold tabular-nums">{entry.currency} {entry.amount.toLocaleString()}</p></div>)}</div></article>
      <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7"><div className="flex items-center gap-2"><ClipboardList size={18}/><h2 className="font-semibold">Shift handover</h2></div><p className="mt-1 text-xs text-[var(--muted)]">Keep unresolved guest, room, payment and maintenance work visible between shifts.</p><form onSubmit={submitHandover} className="mt-5 space-y-3"><input value={shiftLabel} onChange={event => setShiftLabel(event.target.value)} required minLength={2} maxLength={60} aria-label="Shift label" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><textarea value={shiftSummary} onChange={event => setShiftSummary(event.target.value)} required minLength={2} maxLength={2000} aria-label="Handover summary" placeholder="What does the next shift need to know?" rows={4} className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><div className="grid gap-2 sm:grid-cols-[1fr_auto]"><input value={handoverTaskTitle} onChange={event => setHandoverTaskTitle(event.target.value)} maxLength={120} aria-label="Outstanding task" placeholder="Optional next-shift task" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"/><select value={handoverTaskPriority} onChange={event => setHandoverTaskPriority(event.target.value)} aria-label="Task priority" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"><option value="low">Low priority</option><option value="normal">Normal priority</option><option value="high">High priority</option><option value="urgent">Urgent</option></select></div><div className="rounded-xl border border-[var(--border)] p-3"><p className="mb-2 text-xs font-semibold">Optional shift attendance note</p><div className="grid gap-2 sm:grid-cols-3"><input aria-label="Attendance staff member name" value={attendanceStaffName} onChange={event => setAttendanceStaffName(event.target.value)} maxLength={80} placeholder="Staff member name" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"/><select aria-label="Attendance status" value={attendanceStatus} onChange={event => setAttendanceStatus(event.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="leave">On leave</option></select><input aria-label="Attendance note" value={attendanceNote} onChange={event => setAttendanceNote(event.target.value)} maxLength={300} placeholder="Optional attendance note" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm"/></div></div><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50"><Plus size={16}/> Save handover</button></form><div className="mt-5 space-y-3">{handovers.slice(0,8).map(item => <div key={item._id} className="rounded-xl border border-[var(--border)] p-4"><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold">{item.shiftLabel} · {item.shiftDate}</p><span className="text-[10px] font-bold uppercase text-[var(--muted)]">{item.status}</span></div><p className="mt-2 text-sm leading-6">{item.summary}</p>{item.attendanceNotes?.length ? <div className="mt-3 rounded-lg bg-[var(--surface-muted)] p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Shift attendance notes</p>{item.attendanceNotes.map((entry,index) => <p key={index} className="mt-1 text-xs">{entry.staffName} · {entry.status.replaceAll("_"," ")}{entry.note ? ` — ${entry.note}` : ""}</p>)}</div> : null}<p className="mt-2 text-xs text-[var(--muted)]">{item.outstandingItems.filter(task => !task.completed).length} open · {item.outstandingItems.filter(task => task.completed).length} completed</p>{item.outstandingItems.map((task,index) => <label key={index} className="mt-2 flex items-start gap-2 rounded-lg bg-[var(--surface-muted)] p-3 text-xs"><input type="checkbox" checked={task.completed} disabled={busy || item.status === "closed"} onChange={event => void toggleHandoverItem(item,index,event.target.checked)} className="mt-0.5"/><span className={task.completed ? "line-through opacity-60" : ""}><strong>{task.title}</strong><span className="ml-2 uppercase text-[var(--muted)]">{task.priority}</span>{task.detail ? <span className="mt-1 block text-[var(--muted)]">{task.detail}</span> : null}</span></label>)}</div>)}</div></article></section>
      <p className="text-xs leading-6 text-[var(--muted)]">Financial ledger records are immutable and currency-separated. For formal accounting, reconciliation and daily cashier closing, verify source records and retain supporting documents. No cash balance is inferred from booking value.</p>
    </>}
    {!intelligence && !busy && <div className="rounded-2xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">Choose a workspace and property with reporting access to load the command centre.</div>}
  </div>;
}
