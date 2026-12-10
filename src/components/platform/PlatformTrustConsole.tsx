"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Option = { id: string; name: string; slug?: string; email?: string };
type Note = { body: string; createdAt: string; actorName?: string };
type TrustCase = {
  id: string; tenant: Option; property?: Option | null; caseType: string; subject: string; summary: string;
  severity: string; status: string; assignedTo?: Option | null; revision: number; createdAt: string; internalNotes: Note[];
};

const statusOptions = ["open", "investigating", "awaiting_response", "resolved", "dismissed"];
const severityOptions = ["low", "medium", "high", "critical"];

export default function PlatformTrustConsole({ tenants, staff, initialCases, canManage }: { tenants: Option[]; staff: Option[]; initialCases: TrustCase[]; canManage: boolean }) {
  const router = useRouter();
  const [cases, setCases] = useState(initialCases);
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [caseType, setCaseType] = useState("workspace_review");
  const [severity, setSeverity] = useState("medium");
  const [subject, setSubject] = useState("");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [noteByCase, setNoteByCase] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function createCase() {
    if (!canManage || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/trust-cases", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId, caseType, severity, subject, summary }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? body.error ?? "Trust case could not be created.");
      setNotice("Trust case opened and audit record created.");
      setSubject(""); setSummary("");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Trust case could not be created."); }
    finally { setBusy(false); }
  }

  async function updateCase(record: TrustCase, patch: Record<string, unknown>) {
    if (!canManage || busyId) return;
    setBusyId(record.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/trust-cases/" + record.id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: record.revision, ...patch }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? body.error ?? "Trust case could not be updated.");
      const noteCreatedAt = typeof patch.note === "string" ? new Date().toISOString() : null;
      setCases(current => current.map(item => item.id === record.id ? { ...item, revision: body.data.revision, status: body.data.status, severity: body.data.severity, assignedTo: patch.assignedToUserId !== undefined ? staff.find(person => person.id === patch.assignedToUserId) ?? null : item.assignedTo, internalNotes: typeof patch.note === "string" ? [...item.internalNotes, { body: patch.note, createdAt: noteCreatedAt ?? "", actorName: "You" }] : item.internalNotes } : item));
      setNotice("Trust case updated and audited.");
      if (patch.note) setNoteByCase(current => ({ ...current, [record.id]: "" }));
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Trust case could not be updated."); }
    finally { setBusyId(""); }
  }

  return <div className="space-y-7">
    {canManage ? <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Open a trust or dispute case</h2>
      <p className="mt-1 text-sm leading-6 text-[var(--muted)]">Use this register for workspace reviews, guest disputes, payment disputes and abuse reports. Keep guest payment credentials and unnecessary personal data out of internal case notes.</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium">Workspace<select value={tenantId} onChange={event => setTenantId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3">{tenants.map(item => <option key={item.id} value={item.id}>{item.name} · {item.slug}</option>)}</select></label>
        <label className="text-sm font-medium">Case type<select value={caseType} onChange={event => setCaseType(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"><option value="workspace_review">Workspace review</option><option value="guest_dispute">Guest dispute</option><option value="payment_dispute">Payment dispute</option><option value="abuse_report">Abuse report</option></select></label>
        <label className="text-sm font-medium">Severity<select value={severity} onChange={event => setSeverity(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3">{severityOptions.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="text-sm font-medium md:col-span-2">Subject<input value={subject} onChange={event => setSubject(event.target.value)} minLength={4} maxLength={160} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" required /></label>
        <label className="text-sm font-medium md:col-span-2">Internal case summary<textarea value={summary} onChange={event => setSummary(event.target.value)} minLength={10} maxLength={3000} rows={4} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" required /></label>
      </div>
      <button type="button" disabled={busy || !tenantId || subject.trim().length < 4 || summary.trim().length < 10} onClick={() => void createCase()} className="mt-4 rounded-full bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{busy ? "Saving…" : "Open trust case"}</button>
    </section> : <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">Maintainer view is read-only. Case creation and mutation are reserved for platform owners.</p>}
    {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}
    <section className="space-y-3">
      <div><h2 className="text-xl font-semibold">Trust case queue</h2><p className="mt-1 text-sm text-[var(--muted)]">Sorted by severity and newest activity. Internal case records are visible only to platform staff.</p></div>
      {cases.length ? cases.map(record => <article key={record.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{record.caseType.replaceAll("_", " ")} · {record.tenant?.name}</p><h3 className="mt-1 text-lg font-semibold">{record.subject}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{record.summary}</p><p className="mt-2 text-xs text-[var(--muted)]">Opened {new Date(record.createdAt).toLocaleString()} · Revision {record.revision}</p></div><div className="flex gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold capitalize">{record.severity}</span><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold capitalize">{record.status.replaceAll("_", " ")}</span></div></div>
        {canManage ? <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-4 md:grid-cols-3">
          <label className="text-xs font-semibold text-[var(--muted)]">Status<select disabled={busyId === record.id} value={record.status} onChange={event => void updateCase(record, { status: event.target.value })} className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]">{statusOptions.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">Severity<select disabled={busyId === record.id} value={record.severity} onChange={event => void updateCase(record, { severity: event.target.value })} className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]">{severityOptions.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">Assigned platform staff<select disabled={busyId === record.id} value={record.assignedTo?.id ?? ""} onChange={event => void updateCase(record, { assignedToUserId: event.target.value })} className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="">Unassigned</option>{staff.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)] md:col-span-3">Internal note<textarea value={noteByCase[record.id] ?? ""} onChange={event => setNoteByCase(current => ({ ...current, [record.id]: event.target.value }))} rows={2} maxLength={1200} className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]" placeholder="Internal-only investigation note…" /></label>
          <button type="button" disabled={busyId === record.id || (noteByCase[record.id] ?? "").trim().length < 2} onClick={() => void updateCase(record, { note: noteByCase[record.id] })} className="w-fit rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold disabled:opacity-50 md:col-span-3">Add internal note</button>
        </div> : null}
        {record.internalNotes?.length ? <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-3"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Internal notes</p>{record.internalNotes.slice(-3).map((note,index) => <p key={index} className="rounded-lg bg-[var(--surface-muted)] p-3 text-xs leading-5"><span className="font-semibold">{note.actorName ?? "Platform staff"}</span> · {new Date(note.createdAt).toLocaleString()}<br/>{note.body}</p>)}</div> : null}
      </article>) : <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">No trust cases recorded.</div>}
    </section>
  </div>;
}
