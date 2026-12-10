"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { Inbox, MessageCircle, Send, RefreshCw, Search, UserRound, Clock3, Loader2, Plus, Pencil, Archive } from "lucide-react";

type Membership = { id: string; role: string; tenant: { name: string; slug: string } };
type Property = { _id: string; name: string; slug: string };
type Message = { id: string; senderRole: "guest" | "staff"; senderUserId: string; body: string; createdAt: string; readAtGuest?: string | null; readAtStaff?: string | null };
type MessageMetrics = { days: number; sampleSize: number; averageMinutes: number | null; medianMinutes: number | null; withinOneHourPercent: number | null; daily: { date: string; count: number; averageMinutes: number }[] };
type Conversation = { id: string; subject: string; status: "open" | "closed"; bookingId: string | null; guestUserId: string; guestName: string; lastMessageAt: string; unreadCount: number; messages: Message[]; assignedTo?: string | null; internalNotes?: { body: string; createdBy: string; createdAt: string }[]; lastRespondedAt?: string | null; firstResponseMinutes?: number | null };
type Assignee = { id: string; name: string; email: string; role: string };
type QuickReplyTemplate = { _id: string; title: string; body: string; updatedAt: string };
type Api<T> = { data?: T; error?: { message?: string }; capabilities?: { staff: boolean; canReply: boolean } };

function WorkspaceMessagesContent() {
  const { status } = useSession();
  const { t, locale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTenantSlug = searchParams.get("tenantSlug") ?? "";
  const requestedPropertySlug = searchParams.get("propertySlug") ?? "";
  const requestedConversationId = searchParams.get("conversationId") ?? "";
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [quickReplyTemplates, setQuickReplyTemplates] = useState<QuickReplyTemplate[]>([]);
  const [templateTitle, setTemplateTitle] = useState("");
  const [templateBody, setTemplateBody] = useState("");
  const [editingTemplateId, setEditingTemplateId] = useState("");
  const [editingTemplateUpdatedAt, setEditingTemplateUpdatedAt] = useState("");
  const [templateBusy, setTemplateBusy] = useState(false);
  const [internalNoteDraft, setInternalNoteDraft] = useState("");
  const [tenantSlug, setTenantSlug] = useState("");
  const [propertySlug, setPropertySlug] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [metrics, setMetrics] = useState<MessageMetrics | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const membership = useMemo(() => memberships.find(item => item.tenant.slug === tenantSlug), [memberships, tenantSlug]);
  const selected = conversations.find(item => item.id === selectedId) ?? conversations[0];
  const selectedUnreadCount = selected?.unreadCount ?? 0;
  const averageResponse = metrics?.averageMinutes ?? null;
  const withinHour = metrics?.withinOneHourPercent ?? null;
  const quickReplies = [
    { id: "default-1", title: "Acknowledgement", body: "Thank you for contacting us. We are checking the details and will update you shortly." },
    { id: "default-2", title: "Booking review", body: "Your booking details are being reviewed. We will confirm the next steps shortly." },
    { id: "default-3", title: "Arrival time", body: "Please share your expected arrival time so our team can prepare for your check-in." },
    { id: "default-4", title: "Follow-up", body: "Thank you for your patience. Please let us know if there is anything else we can help with." },
    ...quickReplyTemplates.map(item => ({ id: item._id, title: item.title, body: item.body })),
  ];
  const canManageTemplates = membership?.role === "tenant_owner" || membership?.role === "property_manager";
  const visible = conversations.filter(item => !query || item.guestName.toLowerCase().includes(query.toLowerCase()) || item.subject.toLowerCase().includes(query.toLowerCase()));

  const endpoint = tenantSlug && propertySlug ? `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/messages` : "";
  const loadMetrics = useCallback(async () => {
    if (!endpoint) return;
    try {
      const response = await fetch(endpoint + "/metrics?days=30", { cache: "no-store" });
      const body = await response.json() as Api<MessageMetrics>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load response-time analytics.");
      setMetrics(body.data ?? null);
    } catch { setMetrics(null); }
  }, [endpoint]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadMetrics(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadMetrics]);

  const load = useCallback(async () => {
    if (!endpoint) return;
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const body = await response.json() as Api<Conversation[]>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load guest messages.");
      setConversations(Array.isArray(body.data) ? body.data : []);
      setSelectedId(current => body.data?.some(item => item.id === current) ? current : body.data?.some(item => item.id === requestedConversationId) ? requestedConversationId : body.data?.[0]?.id ?? "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load guest messages."); }
  }, [endpoint, requestedConversationId]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/workspace/messages");
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/tenants", { cache: "no-store" });
        const body = await response.json() as Api<Membership[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load workspaces.");
        if (active) {
          const allowed = (Array.isArray(body.data) ? body.data : []).filter(item => ["tenant_owner", "property_manager", "booking_manager", "receptionist"].includes(item.role));
          setMemberships(allowed);
          const preferred = allowed.find(item => item.tenant.slug === requestedTenantSlug) ?? allowed[0];
          if (preferred) setTenantSlug(preferred.tenant.slug);
        }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load workspaces."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [status, router, requestedTenantSlug]);

  useEffect(() => {
    if (!tenantSlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties`, { cache: "no-store" });
        const body = await response.json() as Api<Property[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load properties.");
        if (active) { const rows = Array.isArray(body.data) ? body.data : []; setProperties(rows); setPropertySlug(rows.find(item => item.slug === requestedPropertySlug)?.slug ?? rows[0]?.slug ?? ""); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load properties."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, requestedPropertySlug]);

  useEffect(() => {
    if (!tenantSlug || !propertySlug) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/operations/assignees`, { cache: "no-store" });
        const body = await response.json() as Api<Assignee[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load staff assignments.");
        if (active) setAssignees(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load staff assignments."); }
    })();
    return () => { active = false; };
  }, [tenantSlug, propertySlug]);

  useEffect(() => {
    if (!endpoint) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const body = await response.json() as Api<Conversation[]>;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load guest messages.");
        if (active) {
          const rows = Array.isArray(body.data) ? body.data : [];
          setConversations(rows);
          setSelectedId(current => rows.some(item => item.id === current) ? current : rows.some(item => item.id === requestedConversationId) ? requestedConversationId : rows[0]?.id ?? "");
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load guest messages.");
      }
    })();
    return () => { active = false; };
  }, [endpoint, requestedConversationId]);
  const loadQuickReplyTemplates = useCallback(async () => {
    if (!endpoint) return;
    try {
      const response = await fetch(endpoint + "/quick-replies", { cache: "no-store" });
      const body = await response.json() as Api<QuickReplyTemplate[]>;
      if (!response.ok) throw new Error(body.error?.message || t("messages.templateLoadError"));
      setQuickReplyTemplates(Array.isArray(body.data) ? body.data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("messages.templateLoadError"));
    }
  }, [endpoint, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadQuickReplyTemplates(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadQuickReplyTemplates]);

  useEffect(() => {
    if (!endpoint || !selectedId || selectedUnreadCount === 0) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: selectedId, action: "mark_read" }),
        });
        if (!response.ok || !active) return;
        const readAt = new Date().toISOString();
        setConversations(current => current.map(conversation => conversation.id === selectedId
          ? { ...conversation, unreadCount: 0, messages: conversation.messages.map(message => message.senderRole === "guest" ? { ...message, readAtStaff: readAt } : message) }
          : conversation));
      } catch { /* Read receipts are non-blocking; the next inbox refresh retries. */ }
    })();
    return () => { active = false; };
  }, [endpoint, selectedId, selectedUnreadCount]);
  useEffect(() => { if (!endpoint) return; const timer = window.setInterval(() => void load(), 20000); return () => window.clearInterval(timer); }, [endpoint, load]);

  async function saveQuickReplyTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!endpoint || !canManageTemplates || templateBusy || !templateTitle.trim() || !templateBody.trim()) return;
    setTemplateBusy(true); setError(""); setNotice("");
    try {
      const editing = Boolean(editingTemplateId);
      const response = await fetch(endpoint + "/quick-replies", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editingTemplateId, updatedAt: editingTemplateUpdatedAt } : {}),
          title: templateTitle.trim(), body: templateBody.trim(),
        }),
      });
      const body = await response.json() as Api<QuickReplyTemplate>;
      if (!response.ok) throw new Error(body.error?.message || "Template could not be saved.");
      setTemplateTitle(""); setTemplateBody(""); setEditingTemplateId(""); setEditingTemplateUpdatedAt("");
      setNotice(t("messages.templateSaved"));
      await loadQuickReplyTemplates();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Template could not be saved."); }
    finally { setTemplateBusy(false); }
  }

  async function archiveQuickReplyTemplate(item: QuickReplyTemplate) {
    if (!endpoint || !canManageTemplates || templateBusy) return;
    setTemplateBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint + "/quick-replies", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item._id, updatedAt: item.updatedAt, active: false }),
      });
      const body = await response.json() as Api<QuickReplyTemplate>;
      if (!response.ok) throw new Error(body.error?.message || "Template could not be archived.");
      if (editingTemplateId === item._id) { setTemplateTitle(""); setTemplateBody(""); setEditingTemplateId(""); setEditingTemplateUpdatedAt(""); }
      setNotice(t("messages.templateArchived"));
      await loadQuickReplyTemplates();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Template could not be archived."); }
    finally { setTemplateBusy(false); }
  }

  function editQuickReplyTemplate(item: QuickReplyTemplate) {
    setEditingTemplateId(item._id); setEditingTemplateUpdatedAt(item.updatedAt);
    setTemplateTitle(item.title); setTemplateBody(item.body);
  }

  async function send() {
    if (!selected || selected.status === "closed" || !draft.trim() || sending) return;
    setSending(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected.id, message: draft.trim() }) });
      const body = await response.json() as Api<unknown>;
      if (!response.ok) throw new Error(body.error?.message || "Message could not be sent.");
      setDraft(""); setNotice("Reply sent."); await load(); await loadMetrics();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Message could not be sent."); }
    finally { setSending(false); }
  }

  async function assignConversation(assignedTo: string) {
    if (!selected || !endpoint) return;
    setStatusBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected.id, action: "assign", assignedTo: assignedTo || null }) });
      const body = await response.json() as Api<{ assignedTo: string | null }>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to assign conversation.");
      setConversations(current => current.map(item => item.id === selected.id ? { ...item, assignedTo: body.data?.assignedTo ?? null } : item));
      setNotice("Conversation assignment updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to assign conversation."); }
    finally { setStatusBusy(false); }
  }

  async function addInternalNote() {
    if (!selected || !internalNoteDraft.trim() || !endpoint) return;
    setStatusBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected.id, action: "internal_note", note: internalNoteDraft.trim() }) });
      const body = await response.json() as Api<unknown>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to save internal note.");
      setInternalNoteDraft("");
      setNotice("Internal note saved for staff.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save internal note."); }
    finally { setStatusBusy(false); }
  }

  async function changeConversationStatus() {
    if (!selected || statusBusy) return;
    setStatusBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected.id, status: selected.status === "open" ? "closed" : "open" }) });
      const body = await response.json() as Api<unknown>;
      if (!response.ok) throw new Error(body.error?.message || "Unable to update conversation status.");
      setNotice(selected.status === "open" ? "Conversation closed." : "Conversation reopened.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update conversation status."); }
    finally { setStatusBusy(false); }
  }

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 animate-spin" size={18}/>Loading inbox…</div>;

  return <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Guest relationships</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Messages</h1><p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">One place for pre-booking questions and conversations with confirmed guests.</p></div>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Workspace" value={tenantSlug} onChange={event => setTenantSlug(event.target.value)} className="min-w-40 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">{memberships.map(item => <option key={item.id} value={item.tenant.slug}>{item.tenant.name}</option>)}</select>
        <select aria-label="Property" value={propertySlug} onChange={event => setPropertySlug(event.target.value)} className="min-w-40 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">{properties.map(item => <option key={item._id} value={item.slug}>{item.name}</option>)}</select>
        <button type="button" onClick={() => void load()} className="zs-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-semibold"><RefreshCw size={15}/>Refresh</button>
      </div>
    </header>
    {membership ? <section className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Conversations</p><p className="mt-1 text-2xl font-semibold tabular-nums">{conversations.length}</p></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Unread guest messages</p><p className="mt-1 text-2xl font-semibold tabular-nums">{conversations.reduce((sum,item) => sum + item.unreadCount,0)}</p></article><article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">Average first response · 30 days</p><p className="mt-1 text-2xl font-semibold tabular-nums">{averageResponse === null ? "—" : averageResponse < 60 ? `${averageResponse} min` : `${Math.floor(averageResponse / 60)}h ${averageResponse % 60}m`}</p><p className="mt-1 text-[10px] text-[var(--muted)]">Median {metrics?.medianMinutes ?? "—"} min · Within 1h {withinHour === null ? "—" : `${withinHour}%`} · {metrics?.sampleSize ?? 0} threads</p></article></section> : null}
    {error ? <p role="alert" className="rounded-xl border border-rose-300/50 bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
    {notice ? <p role="status" className="rounded-xl border border-emerald-300/50 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    {!membership ? <div className="zs-glass rounded-3xl p-8 text-center"><Inbox className="mx-auto text-[var(--accent-strong)]" size={30}/><h2 className="mt-3 text-lg font-semibold">No messaging workspace access</h2><p className="mt-2 text-sm text-[var(--muted)]">Ask your workspace owner to grant a booking or property operations role.</p></div> :
    <div className="grid min-h-[620px] gap-4 xl:grid-cols-[minmax(280px,.72fr)_minmax(0,1.6fr)]">
      <aside className="zs-glass flex min-h-0 flex-col overflow-hidden rounded-3xl">
        <div className="border-b border-[var(--border)] p-4"><div className="flex items-center justify-between"><h2 className="font-semibold">Inbox</h2><span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold">{conversations.length}</span></div><label className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3"><Search size={15} className="text-[var(--muted)]"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search guests…" className="min-w-0 flex-1 border-0 bg-transparent py-2.5 text-sm outline-none"/></label></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {visible.length ? visible.map(item => <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} className={`mb-1 w-full rounded-2xl p-3 text-left transition ${selected?.id === item.id ? "bg-[var(--surface-muted)] ring-1 ring-[var(--accent)]/40" : "hover:bg-[var(--surface-muted)]"}`}>
            <div className="flex items-start gap-3"><span className="rounded-xl bg-[var(--surface)] p-2 text-[var(--accent-strong)]"><UserRound size={17}/></span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold">{item.guestName}</span><span className="flex shrink-0 items-center gap-2"><span className="text-[10px] text-[var(--muted)]">{new Date(item.lastMessageAt).toLocaleDateString(locale === "ur" ? "ur-PK" : "en-US")}</span>{item.unreadCount > 0 ? <span className="rounded-full bg-[var(--accent-strong)] px-2 py-0.5 text-[10px] font-bold text-white">{item.unreadCount}</span> : null}</span></span><span className="mt-1 block truncate text-xs text-[var(--muted)]">{item.messages[item.messages.length - 1]?.body ?? item.subject}</span><span className="mt-2 inline-flex items-center gap-1 text-[10px] text-[var(--muted)]"><Clock3 size={11}/>{item.bookingId ? "Booking linked" : "Pre-booking enquiry"}</span></span></div>
          </button>) : <div className="px-4 py-12 text-center text-sm text-[var(--muted)]"><MessageCircle className="mx-auto mb-3 opacity-50" size={25}/>No conversations yet</div>}
        </div>
      </aside>
      <section className="zs-glass flex min-h-[620px] flex-col overflow-hidden rounded-3xl">
        {selected ? <>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-[var(--surface-muted)] p-2.5 text-[var(--accent-strong)]"><UserRound size={18}/></span><div className="min-w-0"><h2 className="truncate font-semibold">{selected.guestName}</h2><p className="text-xs text-[var(--muted)]">{selected.subject} · {selected.bookingId ? "Booking linked" : "Pre-booking"}</p></div></div><div className="flex items-center gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-[10px] font-semibold uppercase tracking-wide">{selected.status}</span><button type="button" onClick={() => void changeConversationStatus()} disabled={statusBusy} className="rounded-xl border border-[var(--border)] px-3 py-2 text-[10px] font-semibold text-[var(--accent-strong)] disabled:opacity-50">{statusBusy ? "Saving…" : selected.status === "open" ? "Close thread" : "Reopen thread"}</button></div></div>
          <div className="grid gap-3 border-b border-[var(--border)] p-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[var(--muted)]">Assigned staff
              <select aria-label="Assigned staff" disabled={statusBusy} value={selected.assignedTo ?? ""} onChange={event => void assignConversation(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--foreground)]">
                <option value="">Unassigned inbox</option>{assignees.map(member => <option key={member.id} value={member.id}>{member.name} · {member.role.replaceAll("_"," ")}</option>)}
              </select>
            </label>
            <div className="text-xs text-[var(--muted)]"><p className="font-semibold">Response tracking</p><p className="mt-2">{selected.lastRespondedAt ? `Last staff response: ${new Date(selected.lastRespondedAt).toLocaleString(locale === "ur" ? "ur-PK" : "en-US")}` : "No staff response recorded yet."}</p></div>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {selected.messages.map(message => <div key={message.id} className={`flex ${message.senderRole === "staff" ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${message.senderRole === "staff" ? "bg-[var(--accent-strong)] text-white" : "bg-[var(--surface-muted)] text-[var(--foreground)]"}`}><p className="whitespace-pre-wrap text-sm leading-6">{message.body}</p><p className={`mt-2 text-[10px] ${message.senderRole === "staff" ? "text-white/70" : "text-[var(--muted)]"}`}>{message.senderRole === "staff" ? "Your team" : selected.guestName} · {new Date(message.createdAt).toLocaleString(locale === "ur" ? "ur-PK" : "en-US")} {message.senderRole === "staff" && message.readAtGuest ? `· ${t("messages.seenByGuest")}` : ""}</p></div></div>)}
          </div>
          <div className="border-t border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
            <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Staff-only internal notes</h3><span className="text-[10px] text-[var(--muted)]">{selected.internalNotes?.length ?? 0} notes</span></div>
            <div className="mb-3 space-y-2">{(selected.internalNotes ?? []).slice(-3).map((note,index) => <div key={index} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"><p className="whitespace-pre-wrap text-xs">{note.body}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{new Date(note.createdAt).toLocaleString(locale === "ur" ? "ur-PK" : "en-US")}</p></div>)}</div>
            <div className="flex gap-2"><input value={internalNoteDraft} onChange={event => setInternalNoteDraft(event.target.value)} maxLength={1000} placeholder="Add a private staff note…" className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"/><button type="button" onClick={() => void addInternalNote()} disabled={!internalNoteDraft.trim() || statusBusy} className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold disabled:opacity-50">Save note</button></div>
          </div>
          <div className="border-t border-[var(--border)] px-4 pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">{t("messages.quickReplyTemplates")}</p>
            <div className="flex flex-wrap gap-2">{quickReplies.map(reply => <button key={reply.id} type="button" aria-label={reply.title} onClick={() => setDraft(reply.body)} disabled={selected.status === "closed"} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--muted)] hover:bg-[var(--surface-muted)]">{reply.title}</button>)}</div>
            {canManageTemplates && <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <p className="mb-2 text-xs font-semibold">{editingTemplateId ? t("messages.templateEdit") : t("messages.templateAdd")}</p>
              <form onSubmit={saveQuickReplyTemplate} className="grid gap-2">
                <input value={templateTitle} onChange={event=>setTemplateTitle(event.target.value)} maxLength={60} required placeholder={t("messages.templateTitle")} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"/>
                <textarea value={templateBody} onChange={event=>setTemplateBody(event.target.value)} maxLength={600} required rows={2} placeholder={t("messages.templateBody")} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"/>
                <div className="flex flex-wrap gap-2"><button type="submit" disabled={templateBusy||!templateTitle.trim()||!templateBody.trim()} className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-strong)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Plus size={13}/>{t("messages.templateSave")}</button>
                  {editingTemplateId && <button type="button" onClick={()=>{setEditingTemplateId("");setEditingTemplateUpdatedAt("");setTemplateTitle("");setTemplateBody("");}} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">{t("messages.templateCancel")}</button>}</div>
              </form>
              {quickReplyTemplates.map(item=><div key={item._id} className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2"><span className="min-w-0 truncate text-xs">{item.title}</span><span className="flex shrink-0 gap-1"><button type="button" aria-label={t("messages.templateEdit")} onClick={()=>editQuickReplyTemplate(item)} className="rounded-md border border-[var(--border)] p-1.5"><Pencil size={12}/></button><button type="button" aria-label={t("messages.templateArchive")} onClick={()=>void archiveQuickReplyTemplate(item)} className="rounded-md border border-[var(--border)] p-1.5"><Archive size={12}/></button></span></div>)}
            </div>}
          </div>
          <form onSubmit={event => { event.preventDefault(); void send(); }} className="border-t border-[var(--border)] p-4 sm:p-5"><div className="flex items-end gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2"><textarea value={draft} onChange={event => setDraft(event.target.value)} rows={2} maxLength={2000} placeholder={selected.status === "closed" ? "Reopen this conversation to reply…" : "Write a helpful reply…"} className="max-h-36 min-h-12 flex-1 resize-y border-0 bg-transparent px-2 py-2 text-sm outline-none"/><button type="submit" disabled={!draft.trim() || sending || selected.status === "closed"} className="zs-interactive mb-1 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">{sending ? <Loader2 className="animate-spin" size={15}/> : <Send size={15}/>}Send</button></div><p className="mt-2 text-[10px] text-[var(--muted)]">Keep guest communication on-platform. Never request card details or passwords in messages.</p></form>
        </> : <div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><MessageCircle size={34} className="text-[var(--accent-strong)]"/><h2 className="mt-4 text-lg font-semibold">Your guest conversations</h2><p className="mt-2 max-w-sm text-sm text-[var(--muted)]">New enquiries and guest replies for this property will appear here.</p></div>}
      </section>
    </div>}
  </div>;
}

export default function WorkspaceMessagesPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading guest messages…</main>}>
      <WorkspaceMessagesContent />
    </Suspense>
  );
}
