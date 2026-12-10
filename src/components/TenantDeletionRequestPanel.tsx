"use client";

import { useState } from "react";

type RequestRecord = { id: string; status: string; reason: string; createdAt: string; reviewNote?: string | null };

export default function TenantDeletionRequestPanel({ tenantSlug, initialRequest }: { tenantSlug: string; initialRequest: RequestRecord | null }) {
  const [record, setRecord] = useState(initialRequest);
  const [confirmationSlug, setConfirmationSlug] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit() {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/deletion-request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmationSlug, reason }),
      });
      const body = await response.json();
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? body.error ?? "Deletion review request could not be submitted.");
      setRecord({ id: body.data.id, status: body.data.status, reason, createdAt: new Date().toISOString() });
      setConfirmationSlug(""); setReason("");
      setNotice("Deletion review request submitted. The workspace remains active until a platform owner reviews it.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Deletion review request could not be submitted."); }
    finally { setBusy(false); }
  }

  async function cancel() {
    if (!record || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/tenants/" + encodeURIComponent(tenantSlug) + "/deletion-request/" + record.id, { method: "PATCH" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Deletion request could not be cancelled.");
      setRecord(current => current ? { ...current, status: "cancelled" } : current);
      setNotice("Pending deletion request cancelled.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Deletion request could not be cancelled."); }
    finally { setBusy(false); }
  }

  const canRequest = !record || ["rejected", "cancelled"].includes(record.status);
  return <section className="rounded-2xl border border-amber-300/60 bg-[var(--surface)] p-5 sm:p-6">
    <h2 className="text-lg font-semibold">Request workspace deletion review</h2>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">This is a controlled review request, not an immediate delete button. If approved, the platform archives the workspace and disables its listings/access. Financial and audit records remain retained until a separate lawful erasure process confirms what can be deleted.</p>
    {record && !canRequest ? <div className="mt-4 rounded-xl bg-[var(--surface-muted)] p-4"><p className="text-sm font-semibold capitalize">Request status: {record.status}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{record.reason}</p>{record.reviewNote ? <p className="mt-2 text-xs leading-5 text-[var(--muted)]">Platform review: {record.reviewNote}</p> : null}{record.status === "requested" ? <button type="button" disabled={busy} onClick={() => void cancel()} className="mt-3 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold disabled:opacity-50">Cancel pending request</button> : null}</div> : <div className="mt-4 grid gap-3"><label className="text-sm font-medium">Type the exact workspace slug: {tenantSlug}<input value={confirmationSlug} onChange={event => setConfirmationSlug(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" autoComplete="off"/></label><label className="text-sm font-medium">Reason for deletion<textarea value={reason} onChange={event => setReason(event.target.value)} minLength={20} maxLength={1000} rows={3} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3"/></label><button type="button" disabled={busy || confirmationSlug !== tenantSlug || reason.trim().length < 20} onClick={() => void submit()} className="w-fit rounded-full border border-amber-500/60 px-5 py-3 text-sm font-semibold disabled:opacity-50">{busy ? "Submitting…" : "Submit deletion review request"}</button></div>}
    {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : null}
    {notice ? <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p> : null}
  </section>;
}
