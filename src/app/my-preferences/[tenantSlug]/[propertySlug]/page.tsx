"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLocale } from "@/components/LocaleProvider";
import { CheckCircle2, Loader2, Save } from "lucide-react";

type Preferences = { bedType: "any" | "king" | "queen" | "twin"; floor: "any" | "low" | "high"; arrivalNotes: string };
type Payload = { preferences: Preferences; marketingConsent: boolean; marketingConsentAt: string | null };
type Api = { data?: Payload; error?: { message?: string } };

export default function GuestPreferencesPage() {
  const params = useParams<{ tenantSlug: string; propertySlug: string }>();
  const router = useRouter();
  const { status } = useSession();
  const { locale } = useLocale();
  const urdu = locale === "ur";
  const endpoint = useMemo(() => `/api/tenants/${encodeURIComponent(params.tenantSlug)}/properties/${encodeURIComponent(params.propertySlug)}/guest-preferences`, [params.tenantSlug, params.propertySlug]);
  const [preferences, setPreferences] = useState<Preferences>({ bedType: "any", floor: "any", arrivalNotes: "" });
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/login?callbackUrl=" + encodeURIComponent(`/my-preferences/${params.tenantSlug}/${params.propertySlug}`)); return; }
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const body = await response.json() as Api;
        if (!response.ok) throw new Error(body.error?.message || (urdu ? "ترجیحات لوڈ نہیں ہو سکیں۔" : "Preferences could not be loaded."));
        if (active && body.data) {
          setPreferences(body.data.preferences);
          setMarketingConsent(body.data.marketingConsent);
        }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Preferences could not be loaded."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [status, endpoint, params.tenantSlug, params.propertySlug, router, urdu]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preferences, marketingConsent }) });
      const body = await response.json() as Api;
      if (!response.ok) throw new Error(body.error?.message || (urdu ? "ترجیحات محفوظ نہیں ہو سکیں۔" : "Preferences could not be saved."));
      if (body.data) { setPreferences(body.data.preferences); setMarketingConsent(body.data.marketingConsent); }
      setNotice(urdu ? "آپ کی ترجیحات محفوظ ہو گئی ہیں۔" : "Your stay preferences and consent choice have been saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Preferences could not be saved."); }
    finally { setSaving(false); }
  };

  if (loading || status === "loading") return <main className="mx-auto max-w-2xl px-4 py-20 text-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 inline animate-spin"/>{urdu ? "لوڈ ہو رہا ہے…" : "Loading your preferences…"}</main>;
  return <main lang={urdu ? "ur" : "en"} dir={urdu ? "rtl" : "ltr"} className="min-h-screen bg-[var(--background)] px-4 py-12 text-[var(--foreground)]"><div className="mx-auto max-w-2xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">{urdu ? "مہمان کی ترجیحات" : "Guest preferences"}</p><h1 className="mt-2 text-3xl font-semibold">{urdu ? "اپنے قیام کو اپنی پسند کے مطابق بنائیں" : "Make your stay feel personal"}</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">{urdu ? "یہ ترجیحات صرف اس پراپرٹی کے لیے محفوظ ہوں گی جہاں آپ نے بکنگ کی ہے۔" : "These preferences are saved only for the property where you have booked a stay."}</p></header>
    {error ? <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
    {notice ? <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mr-2 inline" size={16}/>{notice}</p> : null}
    <form onSubmit={save} className="space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
      <label className="block text-sm font-semibold">{urdu ? "بستر کی ترجیح" : "Bed preference"}<select value={preferences.bedType} onChange={event => setPreferences(current => ({ ...current, bedType: event.target.value as Preferences["bedType"] }))} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm"><option value="any">{urdu ? "کوئی بھی" : "No preference"}</option><option value="king">King</option><option value="queen">Queen</option><option value="twin">Twin beds</option></select></label>
      <label className="block text-sm font-semibold">{urdu ? "منزل کی ترجیح" : "Floor preference"}<select value={preferences.floor} onChange={event => setPreferences(current => ({ ...current, floor: event.target.value as Preferences["floor"] }))} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm"><option value="any">{urdu ? "کوئی بھی" : "No preference"}</option><option value="low">{urdu ? "نچلی منزل" : "Lower floor"}</option><option value="high">{urdu ? "اوپری منزل" : "Higher floor"}</option></select></label>
      <label className="block text-sm font-semibold">{urdu ? "آمد سے متعلق نوٹس" : "Arrival notes"}<textarea rows={4} maxLength={500} value={preferences.arrivalNotes} onChange={event => setPreferences(current => ({ ...current, arrivalNotes: event.target.value }))} placeholder={urdu ? "آمد کے وقت یا کمرے کی تیاری سے متعلق نوٹس" : "Anything the property team should know about your arrival"} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-sm font-normal"/></label>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-4"><label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={marketingConsent} onChange={event => setMarketingConsent(event.target.checked)} className="mt-1"/><span><strong>{urdu ? "میں اس پراپرٹی سے مارکیٹنگ اپ ڈیٹس حاصل کرنا چاہتا/چاہتی ہوں۔" : "I agree to receive marketing updates from this property."}</strong><span className="mt-1 block text-xs font-normal leading-5 text-[var(--muted)]">{urdu ? "یہ اختیاری ہے۔ آپ اسے کسی بھی وقت بند کر سکتے ہیں۔ بکنگ اور سروس پیغامات اس انتخاب سے الگ ہیں۔" : "Optional. You can withdraw this consent at any time. Booking and service messages are separate from this choice."}</span></span></label></div>
      <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin"/> : <Save size={16}/>} {urdu ? "محفوظ کریں" : "Save preferences"}</button>
    </form>
  </div></main>;
}
