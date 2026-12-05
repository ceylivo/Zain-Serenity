"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { MessageCircle, Send, Loader2, UserRound, ArrowUpRight } from "lucide-react";

type Message = { id: string; senderRole: "guest" | "staff"; body: string; createdAt: string; readAtGuest?: string | null; readAtStaff?: string | null };
type Conversation = { id: string; subject: string; status: "open" | "closed"; messages: Message[] };
type ResponseBody = { data?: Conversation[]; error?: { message?: string } };

export default function GuestPropertyMessaging({ tenantSlug, propertySlug, locale = "en" }: { tenantSlug: string; propertySlug: string; locale?: "en" | "ur" }) {
  const { status } = useSession();
  const searchParams = useSearchParams();
  const bookingId = searchParams.get("bookingId") ?? "";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conversationId, setConversationId] = useState("");
  const urdu = locale === "ur";
  const endpoint = `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/messages`;
  const active = conversations.find(item => item.id === conversationId) ?? conversations[0];

  const load = useCallback(async () => {
    if (status !== "authenticated") return;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const body = await response.json() as ResponseBody;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load messages.");
      const rows = Array.isArray(body.data) ? body.data : [];
      setConversations(rows);
      setConversationId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load messages."); }
    finally { setLoading(false); }
  }, [endpoint, status]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const body = await response.json() as ResponseBody;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load messages.");
        if (active) {
          const rows = Array.isArray(body.data) ? body.data : [];
          setConversations(rows);
          setConversationId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? "");
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load messages.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [endpoint, status]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(active ? { conversationId: active.id } : {}), ...(!active && bookingId ? { bookingId } : {}), message: draft.trim(), subject: "Property enquiry" }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "Message could not be sent.");
      setDraft(""); setNotice(urdu ? "آپ کا پیغام پراپرٹی کو بھیج دیا گیا ہے۔" : "Your message has been sent to the property.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Message could not be sent."); }
    finally { setSending(false); }
  }

  return <section className="zs-glass overflow-hidden rounded-3xl">
    <div className="flex items-center gap-3 border-b border-[var(--border)] p-5 sm:p-6"><span className="rounded-2xl bg-[var(--surface-muted)] p-3 text-[var(--accent-strong)]"><MessageCircle size={20}/></span><div><h2 className="font-semibold tracking-tight">{urdu ? "میزبان سے بات کریں" : "Talk to your host"}</h2><p className="mt-1 text-xs text-[var(--muted)]">{urdu ? "بکنگ سے پہلے سوال پوچھیں یا اپنے قیام کے بارے میں رابطہ رکھیں۔" : "Ask a question before booking or keep the conversation going after your stay is reserved."}</p></div></div>
    {status === "unauthenticated" ? <div className="flex flex-wrap items-center justify-between gap-3 p-5"><p className="text-sm text-[var(--muted)]">{urdu ? "میزبان کو پیغام بھیجنے کے لیے سائن اِن کریں۔" : "Sign in to send a private message to this property."}</p><Link href={`/login?callbackUrl=${encodeURIComponent(`/properties/${tenantSlug}/${propertySlug}`)}`} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-4 py-2.5 text-xs font-semibold text-white">{urdu ? "سائن اِن" : "Sign in"}<ArrowUpRight size={14}/></Link></div> :
    status === "loading" || loading ? <div className="p-6 text-sm text-[var(--muted)]"><Loader2 className="mr-2 inline animate-spin" size={15}/>{urdu ? "پیغامات لوڈ ہو رہے ہیں…" : "Loading your conversation…"}</div> :
    <div className="space-y-4 p-5 sm:p-6">
      {active?.messages?.length ? <div className="max-h-64 space-y-3 overflow-y-auto rounded-2xl bg-[var(--surface-muted)] p-3 sm:p-4">{active.messages.slice(-12).map(message => <div key={message.id} className={`flex ${message.senderRole === "guest" ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${message.senderRole === "guest" ? "bg-[var(--accent-strong)] text-white" : "bg-[var(--surface)] text-[var(--foreground)]"}`}><p className="whitespace-pre-wrap text-sm leading-6">{message.body}</p><p className={`mt-1 text-[10px] ${message.senderRole === "guest" ? "text-white/70" : "text-[var(--muted)]"}`}>{message.senderRole === "guest" ? (urdu ? "آپ" : "You") : (urdu ? "میزبان" : "Property team")} · {new Date(message.createdAt).toLocaleString(urdu ? "ur-PK" : "en-US")} {message.senderRole === "guest" && message.readAtStaff ? `· ${urdu ? "پراپرٹی ٹیم نے دیکھ لیا" : "Seen by property team"}` : ""}</p></div></div>)}</div> : <div className="rounded-2xl bg-[var(--surface-muted)] px-4 py-5 text-center"><UserRound className="mx-auto text-[var(--accent-strong)]" size={22}/><p className="mt-2 text-sm font-semibold">{urdu ? "اپنی گفتگو شروع کریں" : "Start a private conversation"}</p><p className="mt-1 text-xs text-[var(--muted)]">{urdu ? "آپ کی گفتگو صرف آپ اور پراپرٹی ٹیم دیکھ سکتے ہیں۔" : "Only you and the property team can see this conversation."}</p></div>}
      {error ? <p role="alert" className="text-xs text-rose-600">{error}</p> : null}{notice ? <p role="status" className="text-xs text-emerald-700">{notice}</p> : null}
      <form onSubmit={send} className="flex items-end gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2"><textarea value={draft} onChange={event => setDraft(event.target.value)} rows={2} maxLength={2000} placeholder={urdu ? "اپنا پیغام لکھیں…" : "Ask about rooms, availability or your upcoming stay…"} className="min-h-12 flex-1 resize-y border-0 bg-transparent px-2 py-2 text-sm outline-none"/><button type="submit" disabled={!draft.trim() || sending || active?.status === "closed"} className="zs-interactive inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-3 text-xs font-semibold text-white disabled:opacity-40">{sending ? <Loader2 size={14} className="animate-spin"/> : <Send size={14}/>}<span className="hidden sm:inline">{urdu ? "بھیجیں" : "Send"}</span></button></form>
      <p className="text-[10px] leading-4 text-[var(--muted)]">{urdu ? "ادائیگی کی تفصیلات، پاس ورڈ یا حساس معلومات پیغام میں نہ بھیجیں۔" : "For your safety, never share card details, passwords or other sensitive information in chat."}</p>
    </div>}
  </section>;
}
