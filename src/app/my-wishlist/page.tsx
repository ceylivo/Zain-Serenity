"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Heart, MapPin, Loader2, ArrowUpRight, Trash2 } from "lucide-react";

type Stay = { id: string; name: string; slug: string; tenantSlug: string; tenantName: string; description?: string; city: string; countryCode: string; currency: string };
type Api = { data?: Stay[]; error?: { message?: string } };

export default function MyWishlistPage() {
  const { status } = useSession();
  const router = useRouter();
  const [stays, setStays] = useState<Stay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  async function load() {
    setLoading(true); setError("");
    try { const response = await fetch("/api/wishlist", { cache: "no-store" }); const body = await response.json() as Api; if (!response.ok) throw new Error(body.error?.message || "Unable to load saved stays."); setStays(Array.isArray(body.data) ? body.data : []); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load saved stays."); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (status === "unauthenticated") router.replace("/login?callbackUrl=/my-wishlist"); else if (status === "authenticated") void load(); }, [status, router]);
  async function remove(stay: Stay) {
    const response = await fetch("/api/wishlist", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantSlug: stay.tenantSlug, propertySlug: stay.slug }) });
    if (response.ok) setStays(current => current.filter(item => item.id !== stay.id));
  }
  return <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <header className="mb-8"><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Your travel shortlist</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Saved stays</h1><p className="mt-2 text-sm text-[var(--muted)]">Keep the places you love together while you plan your next trip.</p></header>
    {loading ? <p className="py-16 text-center text-sm text-[var(--muted)]"><Loader2 className="mr-2 inline animate-spin" size={17}/>Loading saved stays…</p> : error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p> : stays.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{stays.map(stay => <article key={stay.id} className="zs-glass zs-interactive overflow-hidden rounded-3xl p-5"><div className="flex items-start justify-between gap-3"><span className="rounded-2xl bg-[var(--surface-muted)] p-3 text-[var(--accent-strong)]"><Heart size={19}/></span><button type="button" onClick={() => void remove(stay)} aria-label={`Remove ${stay.name} from saved stays`} className="rounded-xl p-2 text-[var(--muted)] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16}/></button></div><h2 className="mt-4 text-lg font-semibold">{stay.name}</h2><p className="mt-1 text-xs text-[var(--muted)]">{stay.tenantName}</p><p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--muted)]"><MapPin size={13}/>{stay.city}, {stay.countryCode}</p><p className="mt-3 line-clamp-2 text-sm leading-6 text-[var(--muted)]">{stay.description || "Explore rooms, rates and availability at this property."}</p><Link href={`/properties/${encodeURIComponent(stay.tenantSlug)}/${encodeURIComponent(stay.slug)}`} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">View stay <ArrowUpRight size={15}/></Link></article>)}</div> : <div className="zs-glass rounded-3xl px-6 py-16 text-center"><Heart className="mx-auto text-[var(--accent-strong)]" size={30}/><h2 className="mt-4 text-lg font-semibold">Your shortlist starts here</h2><p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">Save properties from their detail pages and they will be waiting here when you are ready.</p><Link href="/properties" className="mt-5 inline-flex rounded-xl bg-[var(--accent-strong)] px-4 py-2.5 text-sm font-semibold text-white">Explore stays</Link></div>}
  </main>;
}
