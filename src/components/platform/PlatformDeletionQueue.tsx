"use client";

import { useState } from "react";

type DeletionCase = { id: string; tenant: { id: string; name: string; slug: string; status: string }; requestedBy: { name: string; email: string }; reason: string; status: string; createdAt: string; reviewNote?: string | null };

export default function PlatformDeletionQueue({ initialRequests }: { initialRequests: DeletionCase[] }) {
  const [requests, setRequests] = useState(initialRequests);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function decide(record: DeletionCase, decision: "approve" | "reject") {
    if (busyId || (notes[record.id] ?? "").trim().length < 20) return;
    setBusyId(record.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/platform/deletion-requests/" + record.id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewNote: notes[record.id] }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? body.error ?? "Deletion request could not be reviewed.");
      setRequests(current => current.map(item => item.id === record.id ? { ...item, status: body.data.status, reviewNote: notes[record.id], tenant: decision === "approve" ? { ...item.tenant, status: "archived" } : item.tenant } : item));
      setNotice(decision === "approve" ? "Workspace archived. No tenant data was physically erased; legal retention review remains required." : "Deletion request rejected; workspace status is unchanged.");
      setNotes(current => ({ ...current, [record.id]: "" }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Deletion request could not be reviewed."); }
    finally { setBusyId(""); }
  }

  return <div className="space-y-4">{error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}{notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}{requests.length ? requests.map(record=><article key={record.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{record.tenant?.name ?? "Deleted workspace"} <span className="font-normal text-[var(--muted)]">/{record.tenant?.slug}</span></p><p className="mt-1 text-xs text-[var(--muted)]">Requested by {record.requestedBy?.name} · {record.requestedBy?.email} · {new Date(record.createdAt).toLocaleString()}</p></div><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold capitalize">{record.status}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{record.reason}</p>{record.reviewNote ? <p className="mt-3 rounded-lg bg-[var(--surface-muted)] p-3 text-xs leading-5">Review note: {record.reviewNote}</p> : null}{record.status === "requested" ? <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4"><label className="block text-xs font-semibold text-[var(--muted)]">Review note (minimum 20 characters)<textarea value={notes[record.id] ?? ""} onChange={event => setNotes(current => ({ ...current, [record.id]: event.target.value }))} rows={3} maxLength={1000} className="mt-1.5 block w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]"/></label><div className="flex flex-wrap gap-2"><button type="button" disabled={busyId === record.id || (notes[record.id] ?? "").trim().length < 20} onClick={() => void decide(record, "approve")} className="rounded-full bg-[var(--action-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--action-fg)] disabled:opacity-50">Approve & archive workspace</button><button type="button" disabled={busyId === record.id || (notes[record.id] ?? "").trim().length < 20} onClick={() => void decide(record, "reject")} className="rounded-full border border-[var(--border)] px-4 py-2.5 text-xs font-semibold disabled:opacity-50">Reject request</button></div><p className="text-xs leading-5 text-[var(--muted)]">Approval archives the tenant and disables its properties. It does not delete retained financial, audit or guest records.</p></div> : null}</article>) : <p className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">No tenant deletion requests have been submitted.</p>}</div>;
}
