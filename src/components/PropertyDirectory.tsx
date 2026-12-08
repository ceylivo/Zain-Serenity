"use client";

import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useLocale } from "@/components/LocaleProvider";
import { MapPin, Search, Building2, ArrowRight, CalendarDays, Users, Sparkles, ArrowUpRight, GitCompareArrows, X, Check } from "lucide-react";

type Property = {
  id: string; name: string; slug: string; description: string; currency: string;
  address: { city: string; region?: string; countryCode: string };
  coverImage?: string | null;
  startingRate?: { amount: number; currency: string } | null;
  tenant: { name: string; slug: string } | null;
  availability?: { status: "available"; matchingRoomTypes: number } | null;
  ratingSummary?: { averageRating: number; reviewCount: number } | null;
};
type ResponseBody = { data?: Property[]; error?: { message?: string }; pagination?: { page: number; pages: number; total: number } };
type FlexibleSuggestion = { checkIn: string; checkOut: string; availableProperties: number };
function shiftDate(value: string, offset: number) { const date = new Date(value + "T00:00:00.000Z"); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); }
function formatMoney(amount: number, currency: string, locale: "en" | "ur") { try { return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); } catch { return `${currency} ${amount.toFixed(0)}`; } }

export default function PropertyDirectory() {
  const searchParams = useSearchParams();
  const { t, locale } = useLocale();
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [checkIn, setCheckIn] = useState(() => searchParams.get("checkIn") ?? "");
  const [checkOut, setCheckOut] = useState(() => searchParams.get("checkOut") ?? "");
  const [guests, setGuests] = useState(() => searchParams.get("guests") ?? "2");
  const [properties, setProperties] = useState<Property[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flexibleSuggestions, setFlexibleSuggestions] = useState<FlexibleSuggestion[]>([]);
  const [minimumRating, setMinimumRating] = useState("0");
  const [sortBy, setSortBy] = useState("recommended");
  const [selectedForCompare, setSelectedForCompare] = useState<Property[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState("");
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const controller = new AbortController();
    const debounce = setTimeout(() => {
      setLoading(true); setError("");
      void (async () => {
        try {
          const params = new URLSearchParams({ q: query, page: String(page), limit: "12" });
          if (checkIn && checkOut && checkOut > checkIn) { params.set("checkIn", checkIn); params.set("checkOut", checkOut); params.set("guests", guests); }
          const response = await fetch(`/api/public/properties?${params}`, { cache: "no-store", signal: controller.signal });
          const body = await response.json() as ResponseBody;
          if (!response.ok) throw new Error(body.error?.message || t("directory.loadError"));
          setProperties(Array.isArray(body.data) ? body.data.filter(item => item.tenant) : []);
          setPages(Math.max(1, body.pagination?.pages ?? 1));
          setTotal(body.pagination?.total ?? 0);
          setFlexibleSuggestions([]);
          if (checkIn && checkOut && checkOut > checkIn && Array.isArray(body.data) && body.data.length === 0) {
            const offsets = [-2, -1, 1, 2];
            const alternatives = await Promise.all(offsets.map(async offset => {
              const alternativeIn = shiftDate(checkIn, offset);
              const alternativeOut = shiftDate(checkOut, offset);
              const alternativeParams = new URLSearchParams({ q: query, page: "1", limit: "24", checkIn: alternativeIn, checkOut: alternativeOut, guests });
              try {
                const alternativeResponse = await fetch("/api/public/properties?" + alternativeParams, { cache: "no-store", signal: controller.signal });
                if (!alternativeResponse.ok) return null;
                const alternativeBody = await alternativeResponse.json() as ResponseBody;
                const count = Array.isArray(alternativeBody.data) ? alternativeBody.data.length : 0;
                return count ? { checkIn: alternativeIn, checkOut: alternativeOut, availableProperties: count } : null;
              } catch { return null; }
            }));
            if (!controller.signal.aborted) setFlexibleSuggestions(alternatives.filter((item): item is FlexibleSuggestion => item !== null));
          }
        } catch (cause) {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : t("directory.loadError"));
        } finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 180);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [query, page, checkIn, checkOut, guests, t]);

  const toggleCompare = (property: Property) => {
    setCompareError("");
    if (selectedForCompare.some(item => item.id === property.id)) {
      setSelectedForCompare(current => current.filter(item => item.id !== property.id));
      return;
    }
    if (selectedForCompare.length >= 4) { setCompareError(t("directory.compareLimit")); return; }
    setSelectedForCompare(current => [...current, property]);
  };
  const stayFitScore = (property: Property) => {
    const availabilityScore = checkIn && checkOut ? (property.availability ? 45 : 0) : 20;
    const rating = property.ratingSummary?.averageRating ?? 0;
    const reviewCount = property.ratingSummary?.reviewCount ?? 0;
    const ratingScore = rating ? Math.round(rating / 5 * 30) : 12;
    const reviewScore = Math.min(20, Math.round(Math.log2(reviewCount + 1) * 5));
    const listingScore = property.description.length > 100 ? 5 : 0;
    return Math.min(100, availabilityScore + ratingScore + reviewScore + listingScore);
  };
  const visibleProperties = [...properties].filter(property => Number(minimumRating) === 0 || (property.ratingSummary?.averageRating ?? 0) >= Number(minimumRating)).sort((a, b) => {
    if (sortBy === "rating") return (b.ratingSummary?.averageRating ?? 0) - (a.ratingSummary?.averageRating ?? 0);
    if (sortBy === "reviews") return (b.ratingSummary?.reviewCount ?? 0) - (a.ratingSummary?.reviewCount ?? 0);
    return stayFitScore(b) - stayFitScore(a);
  });
  const stayQuery = new URLSearchParams();
  if (checkIn) stayQuery.set("checkIn", checkIn);
  if (checkOut) stayQuery.set("checkOut", checkOut);
  stayQuery.set("guests", guests);
  const staySuffix = stayQuery.toString();
  const validDates = !checkIn || !checkOut || checkOut > checkIn;

  return <section className="min-h-screen bg-[var(--background)] px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
    <div className="mx-auto max-w-7xl space-y-10">
      <header className="relative isolate overflow-hidden rounded-[2rem] bg-[#11152e] px-6 py-10 text-white shadow-2xl shadow-indigo-950/10 sm:px-10 sm:py-14">
        <div className="absolute -right-24 -top-40 -z-10 h-[32rem] w-[32rem] rounded-full border border-white/10"/><div className="absolute -right-4 -top-20 -z-10 h-[24rem] w-[24rem] rounded-full border border-white/10"/><div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_75%_0%,rgba(119,120,242,.35),transparent_48%),linear-gradient(120deg,#11152e,#252a52)]"/>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-[#b8b9ff]"><Sparkles size={14}/> {t("directory.heroEyebrow")}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-[-.04em] sm:text-5xl">{t("directory.heroTitle")}</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">{t("directory.heroDescription")}</p>
        <form onSubmit={event => { event.preventDefault(); setPage(1); window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "search", path: window.location.pathname } })); }} className="mt-8 grid gap-2 rounded-2xl border border-white/15 bg-white p-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_.7fr_auto]">
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><Search size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.destination")}</span><input value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder={t("directory.destinationPlaceholder")} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.checkIn")}</span><input type="date" min={new Date().toISOString().slice(0,10)} value={checkIn} onChange={event => { setCheckIn(event.target.value); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.checkOut")}</span><input type="date" min={checkIn || undefined} value={checkOut} onChange={event => { setCheckOut(event.target.value); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><Users size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.guests")}</span><select value={guests} onChange={event => { setGuests(event.target.value); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none">{Array.from({length:10},(_,i)=>i+1).map(n=><option key={n} value={String(n)}>{n} {n===1?t("directory.guest"):t("directory.guestsPlural")}</option>)}</select></span></label>
          <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5b5ce2] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#4647c8] sm:col-span-2 lg:col-span-1"><Search size={17}/>{t("directory.search")}</button>
        </form>
        {!validDates && <p role="alert" className="mt-2 text-sm text-rose-200">{t("directory.checkoutError")}</p>}
        <p className="mt-3 text-xs text-white/55">{checkIn && checkOut && validDates ? t("directory.liveAvailability") : t("directory.liveAvailabilityHint")}</p>
      </header>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-[var(--accent-strong)]">{t("directory.browseEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{t("directory.browseTitle")}</h2></div><p className="text-sm text-[var(--muted)]">{total} {total === 1 ? t("directory.property") : t("directory.properties")}</p></div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"><label className="text-xs font-semibold text-[var(--muted)]">{t("directory.minimumRating")}<select value={minimumRating} onChange={event => setMinimumRating(event.target.value)} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="0">{t("directory.anyRating")}</option><option value="3">3.0+</option><option value="4">4.0+</option><option value="4.5">4.5+</option></select></label><label className="text-xs font-semibold text-[var(--muted)]">{t("directory.sort")}<select value={sortBy} onChange={event => setSortBy(event.target.value)} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="recommended">{t("directory.sortRecommended")}</option><option value="rating">{t("directory.sortRating")}</option><option value="reviews">{t("directory.sortReviews")}</option></select></label><p className="text-xs text-[var(--muted)]">{t("directory.fitScoreHint")}</p></div>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3,4,5,6].map(n=><div key={n} className="h-[27rem] animate-pulse rounded-3xl bg-[var(--surface-muted)]"/>)}</div> : visibleProperties.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visibleProperties.map((property,index) => {
            const detail = `/properties/${encodeURIComponent(property.tenant!.slug)}/${encodeURIComponent(property.slug)}`;
            const booking = `/book/${encodeURIComponent(property.tenant!.slug)}/${encodeURIComponent(property.slug)}${staySuffix ? `?${staySuffix}` : ""}`;
            return <motion.article key={property.id} initial={reduceMotion ? false : {opacity:0,y:18}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:.42,delay:index%3*.06}} whileHover={reduceMotion ? undefined : {y:-5}} className="group flex flex-col overflow-hidden rounded-[1.7rem] border border-[var(--border)] bg-[var(--surface)] shadow-sm transition-shadow hover:shadow-xl">
              <Link href={detail} className="relative block h-56 overflow-hidden bg-[var(--surface-muted)]">{property.coverImage ? <Image unoptimized src={property.coverImage} alt={property.name} width={960} height={560} sizes="(max-width:640px) 100vw,(max-width:1280px) 50vw,33vw" className="h-full w-full object-cover transition duration-700 group-hover:scale-105"/> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#171a35] to-[#5557d9] text-white"><Building2 size={44} strokeWidth={1.2}/></div>}<span className="absolute left-4 top-4 rounded-full border border-white/30 bg-slate-950/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">{property.availability ? t("directory.available") : t("directory.directBooking")}</span></Link>
              <div className="flex flex-1 flex-col p-5"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">{property.tenant?.name}</p><h3 className="mt-2 text-xl font-semibold tracking-tight">{property.name}</h3><p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]"><MapPin size={15}/>{property.address.city}{property.address.region ? `, ${property.address.region}` : ""} · {property.address.countryCode}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--muted)]">{property.description || t("directory.noDescription")}</p>{property.ratingSummary?.reviewCount ? <p className="mt-2 text-xs font-semibold text-amber-600">★ {property.ratingSummary.averageRating.toFixed(1)} <span className="font-normal text-[var(--muted)]">· {property.ratingSummary.reviewCount} {t("directory.verifiedReviews")}</span></p> : null}<p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{t("directory.fitScore")}: {stayFitScore(property)} / 100</p>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">{property.startingRate ? <p className="text-xs text-[var(--muted)]">{t("directory.from")} <strong className="text-base text-[var(--foreground)]">{formatMoney(property.startingRate.amount,property.startingRate.currency,locale)}</strong> {t("directory.perNight")}</p> : <p className="text-xs text-[var(--muted)]">{t("directory.seeRates")}</p>}<span className="text-xs font-semibold text-[var(--accent-strong)]">{t("directory.viewRooms")}</span></div>
                <div className="mt-4 grid grid-cols-3 gap-2"><Link href={detail} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-2 py-3 text-xs font-semibold transition hover:border-[var(--accent)]">{t("directory.details")}</Link><button type="button" onClick={() => toggleCompare(property)} aria-pressed={selectedForCompare.some(item => item.id === property.id)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border)] px-2 py-3 text-xs font-semibold transition hover:border-[var(--accent)]">{selectedForCompare.some(item => item.id === property.id) ? <Check size={13}/> : <GitCompareArrows size={13}/>} {t("directory.compare")}</button><Link href={validDates ? booking : detail} className="inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--accent-strong)] px-2 py-3 text-xs font-semibold text-white transition hover:brightness-110">{t("directory.checkRooms")} <ArrowRight size={13}/></Link></div>
              </div>
            </motion.article>;
          })}
        </div> : <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center"><Building2 className="mx-auto text-[var(--muted)]" size={32}/><h3 className="mt-4 text-lg font-semibold">{t("directory.emptyTitle")}</h3><p className="mt-2 text-sm text-[var(--muted)]">{properties.length > 0 ? t("directory.filtersEmpty") : checkIn && checkOut ? t("directory.tryDates") : query ? t("directory.tryDestination") : t("directory.publishedSoon")}</p><button type="button" onClick={() => { setQuery(""); setMinimumRating("0"); }} className="mt-5 text-sm font-semibold text-[var(--accent-strong)]">{t("directory.clear")}</button>{flexibleSuggestions.length > 0 && <div className="mt-6 rounded-2xl bg-[var(--surface-muted)] p-5 text-left"><h4 className="font-semibold">{t("directory.flexibleDates")}</h4><p className="mt-1 text-xs text-[var(--muted)]">{t("directory.flexibleDatesHint")}</p><div className="mt-3 flex flex-wrap gap-2">{flexibleSuggestions.map(suggestion => <button key={suggestion.checkIn} type="button" onClick={() => { setCheckIn(suggestion.checkIn); setCheckOut(suggestion.checkOut); setPage(1); }} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold">{suggestion.checkIn} → {suggestion.checkOut} · {suggestion.availableProperties} {t("directory.matchesOnPage")}</button>)}</div></div>}</div>}
        {pages > 1 && <nav aria-label="Property pages" className="flex items-center justify-center gap-3"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(value=>Math.max(1,value-1))} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold disabled:opacity-40">{t("directory.previous")}</button><span className="text-sm text-[var(--muted)]">{t("directory.page")} {page} / {pages}</span><button type="button" disabled={page>=pages||loading} onClick={()=>setPage(value=>Math.min(pages,value+1))} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold disabled:opacity-40">{t("directory.next")}</button></nav>}
      </section>

      <section className="relative overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-10"><div className="absolute -right-10 -top-20 h-64 w-64 rounded-full bg-[var(--accent)]/10 blur-3xl"/><div className="relative flex flex-wrap items-center justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-[var(--accent-strong)]">{t("directory.ownerEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">{t("directory.ownerTitle")}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--muted)]">{t("directory.ownerDescription")}</p></div><Link href="/workspace/setup" className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110">{t("directory.ownerCta")} <ArrowUpRight size={16}/></Link></div></section>
    {compareError && <p role="alert" className="fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">{compareError}</p>}
    {selectedForCompare.length > 0 && <div className="fixed bottom-4 left-1/2 z-[60] flex w-[min(94vw,760px)] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl"><div><p className="text-sm font-semibold">{selectedForCompare.length} / 4 {t("directory.compareSelected")}</p><p className="mt-1 max-w-[45vw] truncate text-xs text-[var(--muted)]">{selectedForCompare.map(item => item.name).join(" · ")}</p></div><div className="flex gap-2"><button type="button" onClick={() => { setSelectedForCompare([]); setCompareError(""); }} className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold">{t("directory.clearCompare")}</button><button type="button" onClick={() => setCompareOpen(true)} disabled={selectedForCompare.length < 2} className="rounded-xl bg-[var(--accent-strong)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{t("directory.compareNow")}</button></div></div>}
    {compareOpen && <div role="dialog" aria-modal="true" aria-labelledby="property-compare-title" className="fixed inset-0 z-[80] overflow-y-auto bg-slate-950/75 p-3 sm:p-6"><div className="mx-auto my-4 max-w-6xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><h2 id="property-compare-title" className="text-xl font-semibold">{t("directory.compareTitle")}</h2><p className="mt-1 text-xs text-[var(--muted)]">{t("directory.compareHint")}</p></div><button type="button" onClick={() => setCompareOpen(false)} aria-label={t("directory.closeCompare")} className="rounded-full border border-[var(--border)] p-2"><X size={18}/></button></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[640px] border-collapse text-left text-sm"><thead><tr className="border-b border-[var(--border)]"><th className="w-36 py-3 pr-3 text-xs text-[var(--muted)]"> </th>{selectedForCompare.map(item => <th key={item.id} className="min-w-44 px-3 py-3 font-semibold">{item.name}</th>)}</tr></thead><tbody>{[
      { label: t("directory.location"), value: (item: Property) => item.address.city + (item.address.region ? ", " + item.address.region : "") + " · " + item.address.countryCode },
      { label: t("directory.startingRate"), value: (item: Property) => item.startingRate ? formatMoney(item.startingRate.amount, item.startingRate.currency, locale) + " / " + t("directory.perNight") : t("directory.seeRates") },
      { label: t("directory.rating"), value: (item: Property) => item.ratingSummary?.averageRating ? item.ratingSummary.averageRating.toFixed(1) + " / 5" : "—" },
      { label: t("directory.verifiedReviews"), value: (item: Property) => String(item.ratingSummary?.reviewCount ?? 0) },
      { label: t("directory.availability"), value: (item: Property) => item.availability ? item.availability.matchingRoomTypes + " " + t("directory.matchingRoomTypes") : t("directory.notChecked") },
      { label: t("directory.fitScore"), value: (item: Property) => stayFitScore(item) + " / 100" },
      { label: t("directory.description"), value: (item: Property) => item.description || t("directory.noDescription") },
    ].map(row => <tr key={row.label} className="border-b border-[var(--border)] align-top last:border-0"><th className="py-3 pr-3 text-xs font-semibold text-[var(--muted)]">{row.label}</th>{selectedForCompare.map(item => <td key={item.id} className="px-3 py-3 text-xs leading-5">{row.value(item)}</td>)}</tr>)}</tbody></table></div><div className="mt-5 flex flex-wrap justify-end gap-2">{selectedForCompare.map(item => <Link key={item.id} href={"/properties/" + encodeURIComponent(item.tenant!.slug) + "/" + encodeURIComponent(item.slug)} className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold">{t("directory.viewRooms")} · {item.name}</Link>)}</div></div></div>}
    </div>
  </section>;
}