"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { MessageSquareText, Star, ShieldCheck, Loader2 } from "lucide-react";

type Review = { id: string; rating: number; title: string; comment: string; createdAt: string; reviewerName: string; verifiedStay: boolean };
type Payload = { averageRating: number; reviewCount: number; reviews: Review[] };

export default function PropertyReviews({ tenantSlug, propertySlug, locale = "en" }: { tenantSlug: string; propertySlug: string; locale?: "en" | "ur" }) {
  const { status } = useSession();
  const urdu = locale === "ur";
  const [data, setData] = useState<Payload | null>(null);
  const [rating, setRating] = useState("5");
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = "/api/public/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/reviews";

  const refresh = useCallback(async () => {
    const response = await fetch(endpoint);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message || (urdu ? "مہمانوں کے جائزے لوڈ نہیں ہو سکے۔" : "Guest reviews could not be loaded."));
    setData(body.data as Payload);
  }, [endpoint, urdu]);

  useEffect(() => {
    let active = true;
    fetch(endpoint)
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || (urdu ? "مہمانوں کے جائزے لوڈ نہیں ہو سکے۔" : "Guest reviews could not be loaded."));
        if (active) setData(body.data as Payload);
      })
      .catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : (urdu ? "مہمانوں کے جائزے لوڈ نہیں ہو سکے۔" : "Guest reviews could not be loaded."));
      });
    return () => { active = false; };
  }, [endpoint, urdu]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating: Number(rating), title, comment }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || (urdu ? "جائزہ جمع نہیں ہو سکا۔" : "Review could not be submitted."));
      setNotice(body.message || (urdu ? "جائزہ جانچ کے لیے جمع کر دیا گیا ہے۔" : "Review submitted for moderation."));
      window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "review_submitted" } }));
      setTitle(""); setComment("");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : (urdu ? "جائزہ جمع نہیں ہو سکا۔" : "Review could not be submitted.")); }
    finally { setBusy(false); }
  }

  const ratingLabels = urdu ? ["5 — بہترین", "4 — بہت اچھا", "3 — اچھا", "2 — مناسب", "1 — کمزور"] : ["5 — Excellent", "4 — Very good", "3 — Good", "2 — Fair", "1 — Poor"];
  return <section id="reviews" aria-label={urdu ? "تصدیق شدہ مہمانوں کے جائزے" : "Verified guest reviews"} className="space-y-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8" lang={locale} dir={urdu ? "rtl" : "ltr"}>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">{urdu ? "مہمانوں کے تجربات" : "Guest experiences"}</p>
        <h2 className="mt-2 text-2xl font-semibold">{urdu ? "تصدیق شدہ مہمانوں کے جائزے" : "Verified guest reviews"}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{urdu ? "صرف مکمل قیام کرنے والے مہمان جائزہ دے سکتے ہیں۔ اشاعت سے پہلے پراپرٹی ٹیم جائزوں کا جائزہ لیتی ہے۔" : "Only completed stays can submit a review. Property teams review submissions before publication."}</p>
      </div>
      <div className="text-right"><p className="text-3xl font-semibold tabular-nums">{data?.reviewCount ? data.averageRating.toFixed(1) : "—"}</p><p className="mt-1 text-xs text-[var(--muted)]">{data?.reviewCount ?? 0} {urdu ? "شائع شدہ جائزے" : "published reviews"}</p></div>
    </div>
    {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {data?.reviews.map(review => <article key={review.id} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5">
        <div className="flex items-center justify-between gap-3"><div className="flex gap-1 text-amber-500">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < review.rating ? "currentColor" : "none"}/>)}</div><span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--accent-strong)]"><ShieldCheck size={12}/>{urdu ? "تصدیق شدہ قیام" : "Verified stay"}</span></div>
        {review.title && <h3 className="mt-3 text-sm font-semibold">{review.title}</h3>}<p className="mt-2 text-sm leading-6 text-[var(--muted)]">{review.comment}</p><p className="mt-4 text-xs font-semibold">{review.reviewerName} <span className="font-normal text-[var(--muted)]">· {new Date(review.createdAt).toLocaleDateString(urdu ? "ur-PK" : "en-US")}</span></p>
      </article>)}
    </div>
    {!data?.reviewCount && <div className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--muted)]"><MessageSquareText className="mx-auto mb-2" size={20}/>{urdu ? "ابھی کوئی تصدیق شدہ جائزہ شائع نہیں ہوا۔ مہمانوں کا تجربہ مستقبل کے مسافروں کے فیصلے میں مدد دے گا۔" : "No verified reviews have been published yet. A guest’s first-hand experience will help future travellers decide."}</div>}
    {status === "authenticated" ? <form onSubmit={submit} className="space-y-3 border-t border-[var(--border)] pt-5">
      <h3 className="font-semibold">{urdu ? "یہاں قیام کیا؟ اپنا تجربہ بتائیں۔" : "Stayed here? Share your experience."}</h3>
      <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
        <label className="text-xs font-semibold">{urdu ? "آپ کی درجہ بندی" : "Your rating"}<select value={rating} onChange={event => setRating(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">{ratingLabels.map((label, index) => <option key={label} value={String(5 - index)}>{label}</option>)}</select></label>
        <label className="text-xs font-semibold">{urdu ? "جائزے کا عنوان (اختیاری)" : "Review title (optional)"}<input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} placeholder={urdu ? "اپنے قیام کا خلاصہ لکھیں" : "Sum up your stay"} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm font-normal"/></label>
      </div>
      <label className="block text-xs font-semibold">{urdu ? "آپ کا تجربہ" : "Your experience"}<textarea required minLength={10} maxLength={1600} rows={4} value={comment} onChange={event => setComment(event.target.value)} placeholder={urdu ? "آنے والے مہمانوں کو کیا جاننا چاہیے؟" : "What should future guests know?"} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm font-normal leading-6"/></label>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}{notice && <p role="status" className="text-sm text-[var(--accent-strong)]">{notice}</p>}
      <button disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin"/> : <MessageSquareText size={15}/>}{urdu ? "تصدیق شدہ جائزہ جمع کریں" : "Submit verified review"}</button>
    </form> : <p className="border-t border-[var(--border)] pt-5 text-sm text-[var(--muted)]"><Link href={"/login?callbackUrl=" + encodeURIComponent("/properties/" + tenantSlug + "/" + propertySlug)} className="font-semibold text-[var(--accent-strong)]">{urdu ? "سائن اِن" : "Sign in"}</Link> {urdu ? "جائزہ دینے کے لیے اسی اکاؤنٹ سے سائن اِن کریں جس سے آپ نے قیام بک کیا تھا۔" : "with the account used for your completed stay to leave a review."}</p>}
  </section>;
}
