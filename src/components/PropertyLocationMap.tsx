import { MapPin, ExternalLink } from "lucide-react";

type Props = { name: string; address: string; locale?: "en" | "ur" };

export default function PropertyLocationMap({ name, address, locale = "en" }: Props) {
  const query = address.trim();
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  const urdu = locale === "ur";

  return <section className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]" aria-label={urdu ? "جگہ کا نقشہ" : "Property location map"}>
    <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-[var(--surface-muted)] p-2.5 text-[var(--accent-strong)]"><MapPin size={20}/></span><div><h2 className="font-semibold">{urdu ? "مقام اور نقشہ" : "Location & map"}</h2><p className="mt-1 text-sm text-[var(--muted)]">{address}</p></div></div>
      <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-muted)]">{urdu ? "راستہ دیکھیں" : "Get directions"} <ExternalLink size={13}/></a>
    </div>
    <iframe title={`${name} — ${urdu ? "نقشہ" : "map"}`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-72 w-full border-0 sm:h-80" allowFullScreen/>
    <p className="border-t border-[var(--border)] px-5 py-3 text-[11px] leading-5 text-[var(--muted)]">{urdu ? "یہ نقشہ درج کردہ شہر اور پتے کی بنیاد پر ہے؛ درست پن کے لیے پراپرٹی کے مکمل پتے کی ضرورت ہو سکتی ہے۔" : "Map position is based on the property's saved address. City-level addresses may not identify the exact building entrance."}</p>
  </section>;
}
