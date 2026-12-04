"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, MapPin, Sparkles } from "lucide-react";

type Property = { id: string; name: string; slug: string; description: string; address: { city: string; region?: string; countryCode: string }; coverImage?: string | null; startingRate?: { amount: number; currency: string } | null; tenant: { name: string; slug: string } | null };
function money(amount: number, currency: string) { try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); } catch { return `${currency} ${amount}`; } }

export default function FeaturedStays() {
  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/public/properties?page=1&limit=3", { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error("Unable to load stays"); return response.json(); })
      .then(body => setItems(Array.isArray(body.data) ? body.data.filter((item: Property) => item.tenant) : []))
      .catch(() => { if (!controller.signal.aborted) setItems([]); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
    <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]"><Sparkles size={14}/> Places worth discovering</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Find a stay that feels right.</h2><p className="mt-3 max-w-xl text-sm leading-7 text-[var(--muted)]">Explore published independent properties and see their room options, rates and booking details.</p></div><Link href="/properties" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">Explore all stays <ArrowUpRight size={16}/></Link></div>
    {loading ? <div className="mt-9 grid gap-5 md:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-80 animate-pulse rounded-3xl bg-[var(--surface-muted)]"/>)}</div> : items.length ? <div className="mt-9 grid gap-5 md:grid-cols-3">{items.map((item,index) => <motion.article key={item.id} initial={reduceMotion ? false : {opacity:0,y:18}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.2}} transition={{duration:.45,delay:index*.07}} whileHover={reduceMotion ? undefined : {y:-5}} className="group overflow-hidden rounded-[1.7rem] border border-[var(--border)] bg-[var(--surface)] shadow-sm transition-shadow hover:shadow-xl">
      <Link href={`/properties/${encodeURIComponent(item.tenant!.slug)}/${encodeURIComponent(item.slug)}`} className="block"><div className="relative h-60 overflow-hidden bg-[var(--surface-muted)]">{item.coverImage ? <Image unoptimized src={item.coverImage} alt={item.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover transition duration-700 group-hover:scale-105"/> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#171a35] to-[#5557d9] text-white"><span className="text-5xl font-serif-luxury">{item.name.slice(0,1)}</span></div>}<span className="absolute left-4 top-4 rounded-full border border-white/30 bg-slate-950/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-white backdrop-blur">Direct with property</span></div>
      <div className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">{item.tenant?.name}</p><h3 className="mt-2 text-xl font-semibold tracking-tight">{item.name}</h3><p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]"><MapPin size={14}/>{item.address.city}{item.address.region ? `, ${item.address.region}` : ""} · {item.address.countryCode}</p><p className="mt-3 line-clamp-2 text-sm leading-6 text-[var(--muted)]">{item.description || "Explore rooms, amenities and published rates."}</p><div className="mt-5 flex items-end justify-between gap-3 border-t border-[var(--border)] pt-4">{item.startingRate ? <p className="text-xs text-[var(--muted)]">From <strong className="text-lg text-[var(--foreground)]">{money(item.startingRate.amount,item.startingRate.currency)}</strong> / night</p> : <p className="text-xs text-[var(--muted)]">View available room rates</p>}<span className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent-strong)]">View stay <ArrowUpRight size={15}/></span></div></div></Link>
    </motion.article>)}</div> : <div className="mt-9 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center"><p className="text-lg font-semibold">Your next stay is waiting to be listed.</p><p className="mt-2 text-sm text-[var(--muted)]">As independent properties join, their published listings will appear here.</p><Link href="/properties" className="mt-5 inline-flex rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white">Browse property directory</Link></div>}
  </section>;
}