"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Heart, MapPin, Loader2, ArrowUpRight, Trash2 } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";

type Stay = { id: string; name: string; slug: string; tenantSlug: string; tenantName: string; description?: string; city: string; countryCode: string; currency: string };
type Api = { data?: Stay[]; error?: { message?: string } };

export default function MyWishlistPage() {
  const { status } = useSession();
  const { t } = useLocale();
  const router = useRouter();
  const [stays, setStays] = useState<Stay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareError, setShareError] = useState("");
  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/login?callbackUrl=/my-wishlist"); return; }
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/wishlist", { cache: "no-store" });
        const body = await response.json() as Api;
        if (!response.ok) throw new Error(body.error?.message || t("wishlist.error"));
        if (active) { setStays(Array.isArray(body.data) ? body.data : []); setError(""); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : t("wishlist.error"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [status, router, t]);
  async function createShareLink() {
    setSharing(true); setShareError(""); setShareUrl("");
    try {
      const response = await fetch("/api/wishlist/share", { method: "POST" });
      const body = await response.json() as { data?: { shareUrl: string }; error?: { message?: string } };
      if (!response.ok || !body.data?.shareUrl) throw new Error(body.error?.message || "Unable to create a share link.");
      setShareUrl(window.location.origin + body.data.shareUrl);
    } catch (cause) { setShareError(cause instanceof Error ? cause.message : "Unable to create a share link."); }
    finally { setSharing(false); }
  }
  async function copyShareLink() {
    if (!shareUrl) return;
    try { await navigator.clipboard.writeText(shareUrl); }
    catch { setShareError("Copy is unavailable in this browser. Select and copy the link shown below."); }
  }
  async function remove(stay: Stay) {
    const response = await fetch("/api/wishlist", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantSlug: stay.tenantSlug, propertySlug: stay.slug }) });
    if (response.ok) setStays(current => current.filter(item => item.id !== stay.id));
  }
  return <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <header className="mb-8"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">{t("wishlist.eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{t("wishlist.title")}</h1><p className="mt-2 text-sm text-[var(--muted)]">{t("wishlist.description")}</p></div>{stays.length > 0 ? <button type="button" onClick={() => void createShareLink()} disabled={sharing} className="rounded-xl bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-fg)] disabled:opacity-50">{sharing ? "Creating link…" : "Share saved stays"}</button> : null}</div>{shareError ? <p role="alert" className="mt-3 text-sm text-rose-700">{shareError}</p> : null}{shareUrl ? <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"><input aria-label="Share link" readOnly value={shareUrl} className="min-w-0 flex-1 bg-transparent text-xs text-[var(--muted)]"/><button type="button" onClick={() => void copyShareLink()} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold">Copy link</button></div> : null}</header>
    {loading ? <p className="py-16 text-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 inline animate-spin" size={17}/>{t("wishlist.loading")}</p> : error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p> : stays.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{stays.map(stay => <article key={stay.id} className="zs-glass zs-interactive overflow-hidden rounded-3xl p-5"><div className="flex items-start justify-between gap-3"><span className="rounded-2xl bg-[var(--surface-muted)] p-3 text-[var(--accent-strong)]"><Heart size={19}/></span><button type="button" onClick={() => void remove(stay)} aria-label={`${t("wishlist.remove")}: ${stay.name}`} className="rounded-xl p-2 text-[var(--muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16}/></button></div><h2 className="mt-4 text-lg font-semibold">{stay.name}</h2><p className="mt-1 text-xs text-[var(--muted)]">{stay.tenantName}</p><p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--muted)]"><MapPin size={13}/>{stay.city}, {stay.countryCode}</p><p className="mt-3 line-clamp-2 text-sm leading-6 text-[var(--muted)]">{stay.description || t("directory.noDescription")}</p><Link href={`/properties/${encodeURIComponent(stay.tenantSlug)}/${encodeURIComponent(stay.slug)}`} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">{t("wishlist.view")} <ArrowUpRight size={15}/></Link></article>)}</div> : <div className="zs-glass rounded-3xl px-6 py-16 text-center"><Heart className="mx-auto text-[var(--accent-strong)]" size={30}/><h2 className="mt-4 text-lg font-semibold">{t("wishlist.emptyTitle")}</h2><p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">{t("wishlist.emptyBody")}</p><Link href="/properties" className="mt-5 inline-flex rounded-xl bg-[var(--accent-strong)] px-4 py-2.5 text-sm font-semibold text-white">{t("wishlist.explore")}</Link></div>}
  </main>;
}
