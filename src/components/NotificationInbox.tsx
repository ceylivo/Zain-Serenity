"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { Bell, CheckCheck, Loader2, RefreshCw } from "lucide-react";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  readAt?: string | null;
  createdAt: string;
};
type ApiBody = { data?: NotificationItem[]; unreadCount?: number; error?: { message?: string } };

export default function NotificationInbox() {
  const { status: authStatus } = useSession();
  const router = useRouter();
  const { t, locale } = useLocale();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const load = async (mode: "all" | "unread" = filter) => {
    setError("");
    const response = await fetch(`/api/notifications?limit=100${mode === "unread" ? "&unread=true" : ""}`, { cache: "no-store" });
    const body = await response.json() as ApiBody;
    if (!response.ok) throw new Error(t("notifications.loadError"));
    setItems(Array.isArray(body.data) ? body.data : []);
    setUnreadCount(body.unreadCount ?? 0);
  };

  useEffect(() => {
    if (authStatus === "unauthenticated") { router.replace("/login?callbackUrl=/notifications"); return; }
    if (authStatus !== "authenticated") return;
    let active = true;
    fetch("/api/notifications?limit=100", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as ApiBody;
        if (!response.ok) throw new Error(t("notifications.loadError"));
        if (active) {
          setItems(Array.isArray(body.data) ? body.data : []);
          setUnreadCount(body.unreadCount ?? 0);
        }
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : t("notifications.loadError")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authStatus, router, t]);

  const markRead = async (id: string) => {
    const response = await fetch(`/api/notifications/${encodeURIComponent(id)}`, { method: "PATCH" });
    if (!response.ok) throw new Error(t("notifications.updateError"));
    setItems((current) => filter === "unread" ? current.filter((item) => item.id !== id) : current.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
    setUnreadCount((current) => Math.max(0, current - 1));
  };

  const markAllRead = async () => {
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/notifications", { method: "PATCH" });
      if (!response.ok) throw new Error(t("notifications.updateError"));
      const readAt = new Date().toISOString();
      setItems((current) => filter === "unread" ? [] : current.map((item) => ({ ...item, readAt: item.readAt ?? readAt })));
      setUnreadCount(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("notifications.updateError"));
    } finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">{t("notifications.eyebrow")}</p><h1 className="mt-1 text-3xl font-bold text-slate-950">{t("notifications.title")}</h1><p className="mt-2 text-sm text-slate-600">{t("notifications.description")}</p></div>
          <div className="flex items-center gap-2"><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-800">{unreadCount} {t("notifications.unread")}</span><button type="button" onClick={() => void markAllRead()} disabled={saving || unreadCount === 0} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">{saving ? <Loader2 size={15} className="animate-spin"/> : <CheckCheck size={15} />}{t("notifications.markAll")}</button></div>
        </header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
        <div className="flex items-center justify-between">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1"><button type="button" onClick={() => { setFilter("all"); void load("all").catch((cause) => setError(cause instanceof Error ? cause.message : t("notifications.loadError"))); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${filter === "all" ? "bg-indigo-700 text-white" : "text-slate-600"}`}>{t("notifications.all")}</button><button type="button" onClick={() => { setFilter("unread"); void load("unread").catch((cause) => setError(cause instanceof Error ? cause.message : t("notifications.loadError"))); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${filter === "unread" ? "bg-indigo-700 text-white" : "text-slate-600"}`}>{t("notifications.unreadFilter")}</button></div>
          <button type="button" onClick={() => void load().catch((cause) => setError(cause instanceof Error ? cause.message : t("notifications.loadError")))} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600"><RefreshCw size={15}/>{t("notifications.refresh")}</button>
        </div>
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500"><Loader2 className="mx-auto mb-2 animate-spin"/>{t("notifications.loading")}</div> : items.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Bell className="mx-auto mb-3 text-slate-400" size={30}/><h2 className="font-semibold text-slate-900">{t("notifications.emptyTitle")}</h2><p className="mt-1 text-sm text-slate-500">{t("notifications.emptyBody")}</p></div> : <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {items.map((item) => <article key={item.id} className={`flex gap-3 p-4 sm:p-5 ${item.readAt ? "" : "bg-indigo-50/50"}`}>
            <div className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.readAt ? "bg-slate-200" : "bg-indigo-600"}`} aria-label={item.readAt ? "Read" : "Unread"}/>
            <div className="min-w-0 flex-1"><p className="font-semibold text-slate-950">{item.type === "booking_created" ? (item.href === "/my-bookings" ? t("notifications.guestBookingTitle") : t("notifications.staffBookingTitle")) : item.type === "message_received" ? t("notifications.messageTitle") : item.type === "payment_updated" ? t("notifications.paymentTitle") : item.type === "payment_proof_submitted" ? t("notifications.paymentProofTitle") : item.type === "review_reminder" ? t("notifications.reviewReminderTitle") : item.type === "stay_arrival_reminder" ? t("notifications.arrivalReminderTitle") : item.type === "stay_checkout_reminder" ? t("notifications.checkoutReminderTitle") : item.title}</p><p className="mt-1 text-sm leading-6 text-slate-600">{item.type === "booking_created" ? (item.href === "/my-bookings" ? t("notifications.guestBookingBody") : t("notifications.staffBookingBody")) : item.type === "message_received" ? t("notifications.messageBody") : item.type === "payment_updated" ? t("notifications.paymentBody") : item.type === "payment_proof_submitted" ? t("notifications.paymentProofBody") : item.type === "review_reminder" ? t("notifications.reviewReminderBody") : item.type === "stay_arrival_reminder" ? t("notifications.arrivalReminderBody") : item.type === "stay_checkout_reminder" ? t("notifications.checkoutReminderBody") : item.body}</p><p className="mt-2 text-xs text-slate-400">{new Date(item.createdAt).toLocaleString(locale === "ur" ? "ur-PK" : "en-US")}</p></div>
            <Link href={item.href} onClick={() => { if (!item.readAt) void markRead(item.id).catch((cause) => setError(cause instanceof Error ? cause.message : t("notifications.updateError"))); }} className="shrink-0 self-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">{t("notifications.open")}</Link>
          </article>)}
        </div>}
      </div>
    </main>
  );
}
