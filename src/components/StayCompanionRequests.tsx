"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { Headset, Send, RefreshCw } from "lucide-react";

type GuestRequest = { id: string; category: string; title: string; description: string; status: string; createdAt: string };
type Api = { data?: GuestRequest[]; error?: { message?: string } };

export default function StayCompanionRequests({ bookingId }: { bookingId: string }) {
  const { locale } = useLocale();
  const ur = locale === "ur";
  const [requests, setRequests] = useState<GuestRequest[]>([]);
  const [category, setCategory] = useState("housekeeping");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = "/api/my-bookings/" + encodeURIComponent(bookingId) + "/requests";

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const body = await response.json() as Api;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load requests.");
      setRequests(Array.isArray(body.data) ? body.data : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load requests."); }
    finally { setLoading(false); }
  }, [endpoint]);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const body = await response.json() as Api;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load requests.");
        if (active) setRequests(Array.isArray(body.data) ? body.data : []);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load requests."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [endpoint]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, title, description }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "Unable to submit request.");
      setTitle(""); setDescription(""); setNotice(ur ? "آپ کی درخواست پراپرٹی ٹیم کو بھیج دی گئی ہے۔" : "Your request has been sent to the property team.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to submit request."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
    <div className="flex items-center gap-3"><span className="rounded-xl bg-[var(--surface-muted)] p-2.5 text-[var(--accent-strong)]"><Headset size={20}/></span><div><h2 className="text-lg font-semibold text-[var(--foreground)]">{ur ? "Stay Companion" : "Stay Companion"}</h2><p className="text-xs text-[var(--muted)]">{ur ? "اپنے قیام کے دوران مدد یا سروس کی درخواست بھیجیں" : "Ask for help or request a service during your stay"}</p></div><button type="button" onClick={() => void load()} aria-label="Refresh requests" className="ml-auto rounded-full border border-[var(--border)] p-2"><RefreshCw size={15}/></button></div>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "درخواست کی قسم" : "Request category"}<select value={category} onChange={event=>setCategory(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="housekeeping">Housekeeping</option><option value="maintenance">Room issue / maintenance</option><option value="amenity">Amenities</option><option value="arrival">Arrival assistance</option><option value="checkout">Checkout</option><option value="other">Other</option></select></label>
      <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "مختصر عنوان" : "Short title"}<input required minLength={3} maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder={ur ? "مثلاً اضافی تولیے" : "e.g. Extra towels"} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      <label className="text-xs font-semibold text-[var(--muted)] sm:col-span-2">{ur ? "تفصیلات (اختیاری)" : "Details (optional)"}<textarea maxLength={1500} rows={3} value={description} onChange={event=>setDescription(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      <div className="sm:col-span-2"><button disabled={saving || title.trim().length<3} className="inline-flex items-center gap-2 rounded-full bg-[var(--action-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50"><Send size={15}/>{saving ? (ur ? "بھیجا جا رہا ہے…" : "Sending…") : (ur ? "درخواست بھیجیں" : "Send request")}</button></div>
    </form>
    <div className="space-y-2 border-t border-[var(--border)] pt-4"><h3 className="text-sm font-semibold">{ur ? "آپ کی درخواستیں" : "Your requests"}</h3>{loading ? <p className="text-sm text-[var(--muted)]">{ur ? "لوڈ ہو رہا ہے…" : "Loading…"}</p> : requests.length===0 ? <p className="text-sm text-[var(--muted)]">{ur ? "ابھی کوئی درخواست نہیں۔" : "No requests yet."}</p> : requests.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] p-3"><div><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.category.replaceAll("_"," ")} · {new Date(item.createdAt).toLocaleString()}</p></div><span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-semibold capitalize">{item.status.replaceAll("_"," ")}</span></article>)}</div>
  </section>;
}
