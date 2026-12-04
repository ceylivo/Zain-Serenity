"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { MapPin, Search, Building2, ArrowRight, Loader2 } from "lucide-react";

type Property = {
  id: string; name: string; slug: string; description: string; currency: string;
  address: { city: string; region?: string; countryCode: string };
  coverImage?: string | null;
  startingRate?: { amount: number; currency: string } | null;
  tenant: { name: string; slug: string } | null;
};
type ResponseBody = { data?: Property[]; error?: { message?: string }; pagination?: { page: number; pages: number; total: number } };

function formatMoney(amount: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount); }
  catch { return `${currency} ${amount.toFixed(2)}`; }
}

export default function PropertyDirectory() {
  const [query, setQuery] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const debounce = setTimeout(() => {
      setLoading(true);
      setError("");
      void (async () => {
        try {
          const params = new URLSearchParams({ q: query, page: String(page), limit: "12" });
          const response = await fetch(`/api/public/properties?${params}`, { cache: "no-store", signal: controller.signal });
          const body = await response.json() as ResponseBody;
          if (!response.ok) throw new Error(body.error?.message || "Properties could not be loaded.");
          setProperties(Array.isArray(body.data) ? body.data : []);
          setPages(Math.max(1, body.pagination?.pages ?? 1));
          setTotal(body.pagination?.total ?? 0);
        } catch (cause) {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Properties could not be loaded.");
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      })();
    }, 250);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [query, page]);

  return <section className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e6e7ff_0%,_#f6f7fb_42%,_#f6f7fb_100%)] px-4 py-12 sm:py-16">
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#11152e] via-[#292e58] to-[#3436a8] px-6 py-12 text-white shadow-xl sm:px-10 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-[.24em] text-[#b8b9ff]">Discover your next stay</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">Find a place that feels like yours.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">Explore properties, compare room options and book directly with the people who host you.</p>
        <div className="mt-8 flex max-w-2xl flex-col gap-3 rounded-2xl border border-white/15 bg-[var(--surface)] p-2 shadow-lg sm:flex-row">
          <label className="flex flex-1 items-center gap-3 px-3 text-[var(--muted)]"><Search size={19}/><span className="sr-only">Search properties</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search by property, city or country" className="w-full bg-transparent py-3 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)]"/></label>
          <button type="button" onClick={() => setPage(1)} className="rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-800">Explore properties</button>
        </div>
      </header>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Curated stays</p><h2 className="mt-1 text-2xl font-bold text-[var(--foreground)]">Available properties</h2></div><p className="text-sm text-slate-500">{total} {total === 1 ? "property" : "properties"} listed</p></div>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {loading ? <div className="flex min-h-48 items-center justify-center text-sm text-slate-500"><Loader2 className="mr-2 animate-spin"/>Finding properties…</div> : properties.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {properties.map((property) => <article key={property.id} className="group flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm transition hover:-translate-y-1 hover:border-[var(--accent)]/50 hover:shadow-xl">
            {property.coverImage ? <Image unoptimized src={property.coverImage} alt={property.name} width={960} height={416} sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw" className="h-52 w-full object-cover transition duration-500 group-hover:scale-[1.02]"/> : <div className="flex h-52 items-center justify-center bg-gradient-to-br from-[#11152e] via-[#292e58] to-[#4647c8] text-white"><Building2 size={44} strokeWidth={1.2} className="text-teal-200"/></div>}
            <div className="flex flex-1 flex-col p-5"><p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{property.tenant?.name}</p><h3 className="mt-2 text-xl font-bold text-slate-950">{property.name}</h3><p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500"><MapPin size={15}/>{property.address.city}{property.address.region ? `, ${property.address.region}` : ""} · {property.address.countryCode}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--muted)]">{property.description || "Discover rooms, amenities and direct booking options at this property."}</p>{property.startingRate && <p className="mt-4 text-sm font-semibold text-teal-800">From {formatMoney(property.startingRate.amount, property.startingRate.currency)} <span className="font-normal text-slate-500">/ night</span></p>}<Link href={`/properties/${encodeURIComponent(property.tenant?.slug ?? "")}/${encodeURIComponent(property.slug)}`} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950">Explore property <ArrowRight size={16} className="transition group-hover:translate-x-1"/></Link></div>
          </article>)}
        </div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center"><Building2 className="mx-auto text-slate-400" size={32}/><h3 className="mt-4 font-semibold text-slate-900">No properties found</h3><p className="mt-2 text-sm text-slate-500">{query ? "Try another property name or destination." : "Published properties will appear here when they are ready to welcome guests."}</p></div>}
        {pages > 1 && <nav aria-label="Property pages" className="flex items-center justify-center gap-3"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40">Previous</button><span className="text-sm text-slate-500">Page {page} of {pages}</span><button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40">Next</button></nav>}
      </section>
    </div>
  </section>;
}
