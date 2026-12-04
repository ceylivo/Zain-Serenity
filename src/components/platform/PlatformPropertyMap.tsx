"use client";

import { useMemo, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";

type Location = { id: string; propertyName: string; tenantName: string; address: string };
export default function PlatformPropertyMap({ locations }: { locations: Location[] }) {
  const [selectedId, setSelectedId] = useState(locations[0]?.id ?? "");
  const selected = useMemo(() => locations.find(item => item.id === selectedId) ?? locations[0], [locations, selectedId]);
  if (!locations.length) return <section className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8"><h2 className="font-semibold">Property location map</h2><p className="mt-2 text-sm text-[var(--muted)]">No property addresses are available to map yet.</p></section>;
  const query = selected.address.trim();
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return <section className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
    <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-7">
      <div><p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[var(--accent-strong)]"><MapPin size={14}/> Marketplace geography</p><h2 className="mt-2 text-xl font-semibold">Property locations</h2><p className="mt-1 text-sm text-[var(--muted)]">Explore the saved location of each listed property.</p></div>
      <label className="w-full text-xs font-semibold text-[var(--muted)] sm:max-w-md">Select a property<select value={selected.id} onChange={event => setSelectedId(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)]">{locations.map(item=><option key={item.id} value={item.id}>{item.propertyName} — {item.tenantName}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3"><div><p className="text-sm font-semibold">{selected.propertyName}</p><p className="mt-0.5 text-xs text-[var(--muted)]">{selected.tenantName} · {selected.address}</p></div><a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-strong)]">Open directions <ExternalLink size={13}/></a></div>
    <iframe title={`Map showing ${selected.propertyName}`} src={embedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-80 w-full border-0 lg:h-[440px]" allowFullScreen/>
    <p className="px-6 py-3 text-[11px] leading-5 text-[var(--muted)]">The map uses the address supplied by the property owner. It is not a live visitor-location map; precise visitor GPS/IP locations are not collected by platform analytics.</p>
  </section>;
}
