"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { Headset, Send, RefreshCw } from "lucide-react";

type GuestRequest = { id: string; category: string; title: string; description: string; requestedChanges?: { kind: string; checkIn?: string; checkOut?: string; guests?: number; children?: number; roomPreference?: string; reason?: string } | null; latestStaffNote?: string | null; status: string; createdAt: string };
type Api = { data?: GuestRequest[]; error?: { message?: string } };

export default function StayCompanionRequests({ bookingId }: { bookingId: string }) {
  const { locale } = useLocale();
  const ur = locale === "ur";
  const [requests, setRequests] = useState<GuestRequest[]>([]);
  const [category, setCategory] = useState("housekeeping");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [changeKind, setChangeKind] = useState("date_change");
  const [requestedCheckIn, setRequestedCheckIn] = useState("");
  const [requestedCheckOut, setRequestedCheckOut] = useState("");
  const [requestedGuests, setRequestedGuests] = useState("2");
  const [requestedChildren, setRequestedChildren] = useState("0");
  const [roomPreference, setRoomPreference] = useState("");
  const [changeReason, setChangeReason] = useState("");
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
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, title, description, ...(category === "booking_change" ? { requestedChanges: { kind: changeKind, ...(changeKind === "date_change" ? { checkIn: requestedCheckIn, checkOut: requestedCheckOut } : {}), ...(changeKind === "guest_change" ? { guests: Number(requestedGuests), children: Number(requestedChildren) } : {}), ...(changeKind === "room_change" ? { roomPreference } : {}), reason: changeReason } } : {}) }) });
      const body = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message || "Unable to submit request.");
      setTitle(""); setDescription(""); setChangeReason(""); setRequestedCheckIn(""); setRequestedCheckOut(""); setRoomPreference(""); setNotice(ur ? "آپ کی درخواست پراپرٹی ٹیم کو بھیج دی گئی ہے۔" : "Your request has been sent to the property team.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to submit request."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
    <div className="flex items-center gap-3"><span className="rounded-xl bg-[var(--surface-muted)] p-2.5 text-[var(--accent-strong)]"><Headset size={20}/></span><div><h2 className="text-lg font-semibold text-[var(--foreground)]">{ur ? "Stay Companion" : "Stay Companion"}</h2><p className="text-xs text-[var(--muted)]">{ur ? "اپنے قیام کے دوران مدد یا سروس کی درخواست بھیجیں" : "Ask for help or request a service during your stay"}</p></div><button type="button" onClick={() => void load()} aria-label="Refresh requests" className="ml-auto rounded-full border border-[var(--border)] p-2"><RefreshCw size={15}/></button></div>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "درخواست کی قسم" : "Request category"}<select value={category} onChange={event=>setCategory(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="housekeeping">Housekeeping</option><option value="maintenance">Room issue / maintenance</option><option value="amenity">Amenities</option><option value="arrival">Arrival assistance</option><option value="checkout">Checkout</option><option value="booking_change">{ur ? "بکنگ میں تبدیلی یا منسوخی" : "Booking change / cancellation"}</option><option value="other">Other</option></select></label>
      <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "مختصر عنوان" : "Short title"}<input required minLength={3} maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder={ur ? "مثلاً اضافی تولیے" : "e.g. Extra towels"} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      {category === "booking_change" && <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:col-span-2">
        <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "درخواست کی قسم" : "Change requested"}<select value={changeKind} onChange={event=>setChangeKind(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="date_change">{ur ? "تاریخیں تبدیل کریں" : "Change dates"}</option><option value="guest_change">{ur ? "مہمانوں کی تعداد تبدیل کریں" : "Change guest count"}</option><option value="room_change">{ur ? "کمرے کی ترجیح تبدیل کریں" : "Request another room"}</option><option value="cancellation">{ur ? "منسوخی کی درخواست" : "Request cancellation"}</option></select></label>
        {changeKind === "date_change" && <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--muted)]">{ur ? "نئی آمد" : "New check-in"}<input required type="date" value={requestedCheckIn} onChange={event=>setRequestedCheckIn(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label><label className="text-xs font-semibold text-[var(--muted)]">{ur ? "نئی روانگی" : "New check-out"}<input required type="date" min={requestedCheckIn || undefined} value={requestedCheckOut} onChange={event=>setRequestedCheckOut(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label></div>}
        {changeKind === "guest_change" && <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--muted)]">{ur ? "بالغ" : "Adults"}<input required type="number" min="1" max="50" value={requestedGuests} onChange={event=>setRequestedGuests(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label><label className="text-xs font-semibold text-[var(--muted)]">{ur ? "بچے" : "Children"}<input required type="number" min="0" max="50" value={requestedChildren} onChange={event=>setRequestedChildren(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label></div>}
        {changeKind === "room_change" && <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "پسندیدہ کمرہ یا قسم" : "Preferred room or room type"}<input required minLength={2} maxLength={120} value={roomPreference} onChange={event=>setRoomPreference(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label>}
        <label className="text-xs font-semibold text-[var(--muted)]">{ur ? "وجہ (اختیاری)" : "Reason (optional)"}<input maxLength={500} value={changeReason} onChange={event=>setChangeReason(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></label>
        <p className="text-xs leading-5 text-[var(--muted)]">{ur ? "یہ درخواست ہے، تبدیلی خودکار طور پر لاگو نہیں ہوگی۔ پراپرٹی ٹیم دستیابی، قیمت اور ادائیگی کا جائزہ لے کر جواب دے گی۔" : "This is a request only. Your booking will not change automatically; the property team will review availability, price and payment implications before responding."}</p>
      </div>}
      <label className="text-xs font-semibold text-[var(--muted)] sm:col-span-2">{ur ? "تفصیلات (اختیاری)" : "Details (optional)"}<textarea maxLength={1500} rows={3} value={description} onChange={event=>setDescription(event.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"/></label>
      <div className="sm:col-span-2"><button disabled={saving || title.trim().length<3} className="inline-flex items-center gap-2 rounded-full bg-[var(--action-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50"><Send size={15}/>{saving ? (ur ? "بھیجا جا رہا ہے…" : "Sending…") : (ur ? "درخواست بھیجیں" : "Send request")}</button></div>
    </form>
    <div className="space-y-2 border-t border-[var(--border)] pt-4"><h3 className="text-sm font-semibold">{ur ? "آپ کی درخواستیں" : "Your requests"}</h3>{loading ? <p className="text-sm text-[var(--muted)]">{ur ? "لوڈ ہو رہا ہے…" : "Loading…"}</p> : requests.length===0 ? <p className="text-sm text-[var(--muted)]">{ur ? "ابھی کوئی درخواست نہیں۔" : "No requests yet."}</p> : requests.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] p-3"><div><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.category.replaceAll("_"," ")} · {new Date(item.createdAt).toLocaleString()}</p>{item.requestedChanges && <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{item.requestedChanges.kind.replaceAll("_"," ")}{item.requestedChanges.checkIn ? ` · ${new Date(item.requestedChanges.checkIn).toLocaleDateString()} – ${new Date(item.requestedChanges.checkOut || "").toLocaleDateString()}` : ""}{item.requestedChanges.guests ? ` · ${item.requestedChanges.guests} adults, ${item.requestedChanges.children || 0} children` : ""}{item.requestedChanges.roomPreference ? ` · ${item.requestedChanges.roomPreference}` : ""}</p>}{item.latestStaffNote && <p className="mt-2 rounded-lg bg-[var(--background)] p-2 text-xs">{ur ? "پراپرٹی کا جواب: " : "Property response: "}{item.latestStaffNote}</p>}</div><span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-semibold capitalize">{item.status.replaceAll("_"," ")}</span></article>)}</div>
  </section>;
}
