"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Heart, MapPin, Loader2, ArrowUpRight } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";

type Stay = { id: string; name: string; slug: string; tenantSlug: string; tenantName: string; description?: string; city: string; countryCode: string; currency: string };
type Share = { title: string; expiresAt: string; stays: Stay[] };
type Api = { data?: Share; error?: { message?: string } };

export default function SharedWishlistPage() {
  const { token } = useParams<{ token: string }>();
  const { t, locale } = useLocale();
  const [share, setShare] = useState<Share | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/public/wishlist-shares/" + encodeURIComponent(token), { cache: "no-store" });
        const body = await response.json() as Api;
        if (!response.ok) throw new Error(body.error?.message || "This collection is unavailable or expired.");
        if (active) setShare(body.data ?? null);
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "This collection is unavailable or expired."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [token]);
  return <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <header className="mb-8"><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">{locale === "ur" ? "شیئر کردہ قیام" : "Shared collection"}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{share?.title ?? (locale === "ur" ? "محفوظ قیام" : "Saved stays")}</h1><p className="mt-2 text-sm text-[var(--muted)]">{locale === "ur" ? "یہ پراپرٹیز کسی مہمان کی ذاتی معلومات ظاہر کیے بغیر شیئر کی گئی ہیں۔" : "These properties were shared without revealing the guest's personal account details."}</p></header>
    {loading ? <p className="py-16 text-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 inline animate-spin" size={17}/>{locale === "ur" ? "لوڈ ہو رہا ہے…" : "Loading collection…"}</p> : error ? <div role="alert" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center"><Heart className="mx-auto text-[var(--muted)]" size={28}/><p className="mt-3 text-sm text-[var(--muted)]">{error}</p><Link href="/properties" className="mt-5 inline-flex rounded-xl bg-[var(--accent-strong)] px-4 py-2.5 text-sm font-semibold text-white">{t("wishlist.explore")}</Link></div> : share ? <><p className="mb-5 text-xs text-[var(--muted)]">{share.stays.length} {locale === "ur" ? "پراپرٹیز" : "properties"} · {locale === "ur" ? "لنک کی میعاد" : "Link expires"} {new Date(share.expiresAt).toLocaleDateString()}</p><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{share.stays.map(stay => <article key={stay.id} className="zs-glass zs-interactive overflow-hidden rounded-3xl p-5"><span className="inline-flex rounded-2xl bg-[var(--surface-muted)] p-3 text-[var(--accent-strong)]"><Heart size={19}/></span><h2 className="mt-4 text-lg font-semibold">{stay.name}</h2><p className="mt-1 text-xs text-[var(--muted)]">{stay.tenantName}</p><p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--muted)]"><MapPin size={13}/>{stay.city}, {stay.countryCode}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--muted)]">{stay.description || t("directory.noDescription")}</p><Link href={"/properties/" + encodeURIComponent(stay.tenantSlug) + "/" + encodeURIComponent(stay.slug)} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">{t("wishlist.view")} <ArrowUpRight size={15}/></Link></article>)}</div></> : null}
  </main>;
}
