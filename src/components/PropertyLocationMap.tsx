"use client";

import { useState } from "react";
import { MapPin, ExternalLink, Navigation, X, Maximize2 } from "lucide-react";

type Props = { name: string; address: string; locale?: "en" | "ur" };

export default function PropertyLocationMap({ name, address, locale = "en" }: Props) {
  const [expanded, setExpanded] = useState(false);
  const query = address.trim();
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  const urdu = locale === "ur";

  return (
    <section className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm" aria-label={urdu ? "جگہ کا نقشہ" : "Property location"}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-2xl bg-[color-mix(in_srgb,var(--accent)_12%,var(--surface))] p-3 text-[var(--accent-strong)]"><MapPin size={19}/></span>
          <div className="min-w-0">
            <h2 className="font-semibold tracking-tight">{urdu ? "مقام اور راستہ" : "Find this stay"}</h2>
            <p className="mt-1 truncate text-xs text-[var(--muted)]">{address}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="zs-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-muted)]">
            <Navigation size={14}/>{urdu ? "راستہ" : "Directions"}<ExternalLink size={12}/>
          </a>
          <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} className="zs-interactive inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-90">
            {expanded ? <><X size={14}/>{urdu ? "بند کریں" : "Close map"}</> : <><Maximize2 size={14}/>{urdu ? "نقشہ دیکھیں" : "Explore map"}</>}
          </button>
        </div>
      </div>
      {expanded ? (
        <div className="relative border-t border-[var(--border)] bg-[var(--surface-muted)] p-2 sm:p-3">
          <div className="zs-glass pointer-events-none absolute left-5 top-5 z-10 max-w-[min(78%,420px)] rounded-2xl px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">{urdu ? "آپ کی منزل" : "Your destination"}</p>
            <p className="mt-1 truncate text-sm font-semibold text-[var(--foreground)]">{name}</p>
            <p className="mt-0.5 line-clamp-2 text-xs text-[var(--muted)]">{address}</p>
          </div>
          <iframe title={`${name} — ${urdu ? "نقشہ" : "map"}`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-52 w-full rounded-2xl border-0 sm:h-60 lg:h-64" allowFullScreen/>
          <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-3">
            <p className="text-[10px] leading-4 text-[var(--muted)]">{urdu ? "درستگی محفوظ کردہ پتے پر منحصر ہے۔" : "Map accuracy depends on the property's saved address."}</p>
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-[var(--accent-strong)] hover:underline">{urdu ? "Google Maps میں کھولیں" : "Open in Google Maps"}</a>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setExpanded(true)} className="group relative flex h-20 w-full items-center justify-center overflow-hidden border-t border-[var(--border)] bg-[radial-gradient(circle_at_25%_50%,color-mix(in_srgb,var(--accent)_18%,transparent),transparent_32%),linear-gradient(115deg,var(--surface-muted),var(--surface))] text-left sm:h-24">
          <span className="absolute inset-0 opacity-30" style={{backgroundImage:"linear-gradient(35deg,transparent 47%,var(--border) 48%,var(--border) 49%,transparent 50%),linear-gradient(125deg,transparent 47%,var(--border) 48%,var(--border) 49%,transparent 50%)",backgroundSize:"42px 42px"}}/>
          <span className="zs-glass relative inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-[var(--foreground)] shadow-lg transition-transform group-hover:scale-[1.03]"><MapPin size={15} className="text-[var(--accent-strong)]"/>{urdu ? "نقشہ کھولنے کے لیے ٹیپ کریں" : "Tap to preview the map"}<Maximize2 size={13} className="text-[var(--muted)]"/></span>
        </button>
      )}
    </section>
  );
}
