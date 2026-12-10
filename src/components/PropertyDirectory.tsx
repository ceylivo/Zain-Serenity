"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useLocale } from "@/components/LocaleProvider";
import { MapPin, Search, Building2, ArrowRight, CalendarDays, Users, Sparkles, ArrowUpRight, Scale, X } from "lucide-react";

type Property = {
  id: string; name: string; slug: string; description: string; currency: string; accommodationType?: string;
  address: { city: string; region?: string; countryCode: string };
  coverImage?: string | null;
  startingRate?: { amount: number; currency: string } | null;
  startingStayTotal?: { amount: number; currency: string } | null;
  tenant: { name: string; slug: string } | null;
  availability?: { status: "available"; matchingRoomTypes: number } | null;
  ratingSummary?: { averageRating: number; reviewCount: number } | null;
  amenities?: string[];
  capacity?: { maxAdults: number; maxChildren: number };
};
type ResponseBody = { data?: Property[]; error?: { message?: string }; pagination?: { page: number; pages: number; total: number; searchCapped?: boolean; candidateLimit?: number } };
type FlexibleSuggestion = { checkIn: string; checkOut: string; availableProperties: number; cheapestTotal?: number; currency?: string; searchCapped: boolean };
function shiftDate(value: string, offset: number) { const date = new Date(value + "T00:00:00.000Z"); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); }
function formatMoney(amount: number, currency: string, locale: "en" | "ur") { try { return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); } catch { return `${currency} ${amount.toFixed(0)}`; } }

export default function PropertyDirectory() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const currentSearch = searchParams.toString();
  const { t, locale } = useLocale();
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [checkIn, setCheckIn] = useState(() => searchParams.get("checkIn") ?? "");
  const [checkOut, setCheckOut] = useState(() => searchParams.get("checkOut") ?? "");
  const [guests, setGuests] = useState(() => searchParams.get("guests") ?? "2");
  const [amenity, setAmenity] = useState(() => searchParams.get("amenity") ?? "");
  const [accommodationType, setAccommodationType] = useState(() => searchParams.get("accommodationType") ?? "");
  const [minPrice, setMinPrice] = useState(() => searchParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(() => searchParams.get("maxPrice") ?? "");
  const [priceCurrency, setPriceCurrency] = useState(() => searchParams.get("currency") ?? "PKR");
  const [comparisonItems, setComparisonItems] = useState<Property[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [page, setPage] = useState(() => Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1));
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [availabilitySearchCapped, setAvailabilitySearchCapped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flexibleSuggestions, setFlexibleSuggestions] = useState<FlexibleSuggestion[]>([]);
  const [minimumRating, setMinimumRating] = useState(() => searchParams.get("minimumRating") ?? "0");
  const [sortBy, setSortBy] = useState(() => {
    const requested = searchParams.get("sort") ?? "recommended";
    return requested === "total_low" && (!searchParams.get("checkIn") || !searchParams.get("checkOut")) ? "recommended" : requested;
  });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (checkIn) params.set("checkIn", checkIn);
    if (checkOut) params.set("checkOut", checkOut);
    if (guests !== "2") params.set("guests", guests);
    if (amenity) params.set("amenity", amenity);
    if (accommodationType) params.set("accommodationType", accommodationType);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minPrice || maxPrice || sortBy === "price_low" || sortBy === "price_high" || sortBy === "total_low") params.set("currency", priceCurrency);
    if (minimumRating !== "0") params.set("minimumRating", minimumRating);
    if (sortBy !== "recommended") params.set("sort", sortBy);
    if (page > 1) params.set("page", String(page));
    const nextSearch = params.toString();
    if (nextSearch !== currentSearch) router.replace(nextSearch ? "/properties?" + nextSearch : "/properties", { scroll: false });
  }, [query, checkIn, checkOut, guests, amenity, accommodationType, minPrice, maxPrice, priceCurrency, minimumRating, sortBy, page, currentSearch, router]);

  useEffect(() => {
    const syncFromLocation = () => {
      const params = new URLSearchParams(window.location.search);
      setQuery(params.get("q") ?? "");
      setCheckIn(params.get("checkIn") ?? "");
      setCheckOut(params.get("checkOut") ?? "");
      setGuests(params.get("guests") ?? "2");
      setAmenity(params.get("amenity") ?? "");
      setAccommodationType(params.get("accommodationType") ?? "");
      setMinPrice(params.get("minPrice") ?? "");
      setMaxPrice(params.get("maxPrice") ?? "");
      setPriceCurrency(params.get("currency") ?? "PKR");
      setMinimumRating(params.get("minimumRating") ?? "0");
      const requestedSort = params.get("sort") ?? "recommended";
      setSortBy(requestedSort === "total_low" && (!params.get("checkIn") || !params.get("checkOut")) ? "recommended" : requestedSort);
      setPage(Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1));
    };
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const debounce = setTimeout(() => {
      setLoading(true); setError(""); setAvailabilitySearchCapped(false);
      void (async () => {
        try {
          const params = new URLSearchParams({ q: query, page: String(page), limit: "12" });
          if (checkIn && checkOut && checkOut > checkIn) { params.set("checkIn", checkIn); params.set("checkOut", checkOut); params.set("guests", guests); }
          if (amenity) params.set("amenity", amenity);
          if (accommodationType) params.set("accommodationType", accommodationType);
          if (sortBy) params.set("sort", sortBy);
          if (minimumRating !== "0") params.set("minimumRating", minimumRating);
          if (minPrice || maxPrice) { if (minPrice) params.set("minPrice", minPrice); if (maxPrice) params.set("maxPrice", maxPrice); params.set("currency", priceCurrency); }
          else if (sortBy === "price_low" || sortBy === "price_high" || sortBy === "total_low") params.set("currency", priceCurrency);
          const response = await fetch(`/api/public/properties?${params}`, { cache: "no-store", signal: controller.signal });
          const body = await response.json() as ResponseBody;
          if (!response.ok) throw new Error(body.error?.message || t("directory.loadError"));
          setProperties(Array.isArray(body.data) ? body.data.filter(item => item.tenant) : []);
          setPages(Math.max(1, body.pagination?.pages ?? 1));
          setTotal(body.pagination?.total ?? 0);
          setAvailabilitySearchCapped(Boolean(body.pagination?.searchCapped));
          setFlexibleSuggestions([]);
          if (checkIn && checkOut && checkOut > checkIn && Array.isArray(body.data) && body.data.length === 0) {
            const offsets = [-2, -1, 1, 2];
            const alternatives = await Promise.all(offsets.map(async offset => {
              const alternativeIn = shiftDate(checkIn, offset);
              const alternativeOut = shiftDate(checkOut, offset);
              if (alternativeIn < new Date().toISOString().slice(0, 10)) return null;
              const alternativeParams = new URLSearchParams({ q: query, page: "1", limit: "24", checkIn: alternativeIn, checkOut: alternativeOut, guests, sort: "total_low", currency: priceCurrency });
              if (amenity) alternativeParams.set("amenity", amenity);
              if (accommodationType) alternativeParams.set("accommodationType", accommodationType);
              if (minimumRating !== "0") alternativeParams.set("minimumRating", minimumRating);
              if (minPrice) alternativeParams.set("minPrice", minPrice);
              if (maxPrice) alternativeParams.set("maxPrice", maxPrice);
              try {
                const alternativeResponse = await fetch("/api/public/properties?" + alternativeParams, { cache: "no-store", signal: controller.signal });
                if (!alternativeResponse.ok) return null;
                const alternativeBody = await alternativeResponse.json() as ResponseBody;
                const alternativesData = Array.isArray(alternativeBody.data) ? alternativeBody.data : [];
                const count = alternativeBody.pagination?.total ?? alternativesData.length;
                const priced = alternativesData.map(item => item.startingStayTotal).filter((item): item is { amount: number; currency: string } => Boolean(item));
                const currencies = new Set(priced.map(item => item.currency));
                const cheapest = currencies.size === 1 ? priced.reduce<{ amount: number; currency: string } | null>((best,item) => !best || item.amount < best.amount ? item : best, null) : null;
                return count ? { checkIn: alternativeIn, checkOut: alternativeOut, availableProperties: count, searchCapped: Boolean(alternativeBody.pagination?.searchCapped), ...(cheapest ? { cheapestTotal: cheapest.amount, currency: cheapest.currency } : {}) } : null;
              } catch { return null; }
            }));
            if (!controller.signal.aborted) {
              const suggestions = alternatives.filter((item): item is FlexibleSuggestion => item !== null);
              if (suggestions.some(item => item.searchCapped)) setAvailabilitySearchCapped(true);
              const currencies = new Set(suggestions.map(item => item.currency).filter((value): value is string => Boolean(value)));
              setFlexibleSuggestions(currencies.size === 1 ? [...suggestions].sort((a,b) => (a.cheapestTotal ?? Number.POSITIVE_INFINITY) - (b.cheapestTotal ?? Number.POSITIVE_INFINITY)) : suggestions);
            }
          }
        } catch (cause) {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : t("directory.loadError"));
        } finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 180);
    return () => { clearTimeout(debounce); controller.abort(); };
  }, [query, page, checkIn, checkOut, guests, amenity, accommodationType, sortBy, minimumRating, minPrice, maxPrice, priceCurrency, t]);

  const stayQuery = new URLSearchParams();
  if (checkIn) stayQuery.set("checkIn", checkIn);
  if (checkOut) stayQuery.set("checkOut", checkOut);
  stayQuery.set("guests", guests);
  const staySuffix = stayQuery.toString();
  const validDates = !checkIn || !checkOut || checkOut > checkIn;
  const stayFitScore = (property: Property) => {
    const availabilityScore = checkIn && checkOut ? (property.availability ? 45 : 0) : 20;
    const rating = property.ratingSummary?.averageRating ?? 0;
    const reviewCount = property.ratingSummary?.reviewCount ?? 0;
    const ratingScore = rating ? Math.round(rating / 5 * 30) : 12;
    const reviewScore = Math.min(20, Math.round(Math.log2(reviewCount + 1) * 5));
    const listingScore = property.description.length > 100 ? 5 : 0;
    return Math.min(100, availabilityScore + ratingScore + reviewScore + listingScore);
  };
  const visibleProperties = properties;
  const comparisonIds = new Set(comparisonItems.map(item => item.id));
  function toggleComparison(property: Property) {
    setComparisonItems(current => current.some(item => item.id === property.id) ? current.filter(item => item.id !== property.id) : current.length >= 4 ? current : [...current, property]);
  }

  return <section className="min-h-screen bg-[var(--background)] px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
    <div className="mx-auto max-w-7xl space-y-10">
      <header className="relative isolate overflow-hidden rounded-[2rem] bg-[#11152e] px-6 py-10 text-white shadow-2xl shadow-indigo-950/10 sm:px-10 sm:py-14">
        <div className="absolute -right-24 -top-40 -z-10 h-[32rem] w-[32rem] rounded-full border border-white/10"/><div className="absolute -right-4 -top-20 -z-10 h-[24rem] w-[24rem] rounded-full border border-white/10"/><div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_75%_0%,rgba(119,120,242,.35),transparent_48%),linear-gradient(120deg,#11152e,#252a52)]"/>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-[#b8b9ff]"><Sparkles size={14}/> {t("directory.heroEyebrow")}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-[-.04em] sm:text-5xl">{t("directory.heroTitle")}</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">{t("directory.heroDescription")}</p>
        <form onSubmit={event => { event.preventDefault(); setPage(1); window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "search", path: window.location.pathname } })); }} className="mt-8 grid gap-2 rounded-2xl border border-white/15 bg-white p-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_.7fr_auto]">
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><Search size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.destination")}</span><input value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder={t("directory.destinationPlaceholder")} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.checkIn")}</span><input type="date" min={new Date().toISOString().slice(0,10)} value={checkIn} onChange={event => { setCheckIn(event.target.value); if (!event.target.value || !checkOut) setSortBy(current => current === "total_low" ? "recommended" : current); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.checkOut")}</span><input type="date" min={checkIn || undefined} value={checkOut} onChange={event => { setCheckOut(event.target.value); if (!event.target.value || !checkIn) setSortBy(current => current === "total_low" ? "recommended" : current); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none"/></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3"><Users size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.guests")}</span><select value={guests} onChange={event => { setGuests(event.target.value); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none">{Array.from({length:10},(_,i)=>i+1).map(n=><option key={n} value={String(n)}>{n} {n===1?t("directory.guest"):t("directory.guestsPlural")}</option>)}</select></span></label>
          <label className="flex items-center gap-3 rounded-xl px-3 py-3 sm:col-span-2 lg:col-span-1"><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t("directory.amenity")}</span><select aria-label={t("directory.amenity")} value={amenity} onChange={event => { setAmenity(event.target.value); setPage(1); }} className="w-full bg-transparent text-sm text-slate-900 outline-none"><option value="">{t("directory.anyAmenity")}</option>{["Wi-Fi","Parking","Breakfast","Swimming pool","Workspace","Accessible"].map(value=><option key={value} value={value}>{value}</option>)}</select></span></label>
          <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5b5ce2] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#4647c8] sm:col-span-2 lg:col-span-1"><Search size={17}/>{t("directory.search")}</button>
        </form>
        {!validDates && <p role="alert" className="mt-2 text-sm text-rose-200">{t("directory.checkoutError")}</p>}
        <p className="mt-3 text-xs text-white/55">{checkIn && checkOut && validDates ? t("directory.liveAvailability") : t("directory.liveAvailabilityHint")}</p>
      </header>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-[var(--accent-strong)]">{t("directory.browseEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{t("directory.browseTitle")}</h2></div><p className="text-sm text-[var(--muted)]">{total} {total === 1 ? t("directory.property") : t("directory.properties")}</p></div>
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.minimumRating")}<select value={minimumRating} onChange={event => {setMinimumRating(event.target.value);setPage(1);}} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="0">{t("directory.anyRating")}</option><option value="3">3.0+</option><option value="4">4.0+</option><option value="4.5">4.5+</option></select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.accommodationType")}<select aria-label={t("directory.accommodationType")} value={accommodationType} onChange={event => {setAccommodationType(event.target.value);setPage(1);}} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="">{t("directory.allAccommodationTypes")}</option>{["hotel","resort","guesthouse","hostel","apartment","villa","other"].map(value=><option key={value} value={value}>{t(("directory.type."+value) as Parameters<typeof t>[0])}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.minimumPrice")}<input type="number" min="0" step="0.01" value={minPrice} onChange={event => {setMinPrice(event.target.value);setPage(1);}} className="ml-2 w-28 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]" placeholder="0"/></label>
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.maximumPrice")}<input type="number" min="0" step="0.01" value={maxPrice} onChange={event => {setMaxPrice(event.target.value);setPage(1);}} className="ml-2 w-28 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]" placeholder="Any"/></label>
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.priceCurrency")}<select value={priceCurrency} onChange={event => {setPriceCurrency(event.target.value);setPage(1);}} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]">{["PKR","USD","EUR","GBP","AED","SAR","JPY","KWD","INR","CAD","AUD","CHF","CNY","SGD","NZD","MYR","TRY","QAR","BHD","OMR","THB","IDR","ZAR"].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
          <label className="text-xs font-semibold text-[var(--muted)]">{t("directory.sort")}<select aria-label={t("directory.sort")} value={sortBy} onChange={event => {setSortBy(event.target.value);setPage(1);}} className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="recommended">{t("directory.sortRecommended")}</option><option value="price_low">{t("directory.sortPriceLow")}</option><option value="price_high">{t("directory.sortPriceHigh")}</option><option value="total_low" disabled={!checkIn || !checkOut}>{t("directory.sortTotalLow")}</option><option value="rating">{t("directory.sortRating")}</option><option value="reviews">{t("directory.sortReviews")}</option><option value="newest">{t("directory.sortNewest")}</option></select></label>
          <p className="text-xs text-[var(--muted)]">{t("directory.globalSortNote")}</p>
        </div>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {availabilitySearchCapped && <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-[var(--foreground)]">{t("directory.availabilitySearchCapped")}</p>}
        {flexibleSuggestions.length > 0 && <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--surface)] p-5"><h3 className="font-semibold">{t("directory.flexibleDates")}</h3><p className="mt-1 text-sm text-[var(--muted)]">{t("directory.flexibleDatesHint")}</p><p className="mt-1 text-xs text-[var(--muted)]">{t("directory.cheapestTotalStayNote")}</p><div className="mt-3 flex flex-wrap gap-2">{flexibleSuggestions.map(item=><button key={item.checkIn} type="button" onClick={()=>{setCheckIn(item.checkIn);setCheckOut(item.checkOut);setPage(1);}} className="rounded-xl border border-[var(--border)] px-3 py-2 text-left text-xs font-semibold hover:border-[var(--accent)]"><span className="block">{item.checkIn} → {item.checkOut}</span><span className="mt-1 block text-[var(--muted)]">{item.availableProperties} {t("directory.properties")}</span></button>)}</div></div>}
        {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3,4,5,6].map(n=><div key={n} className="h-[27rem] animate-pulse rounded-3xl bg-[var(--surface-muted)]"/>)}</div> : visibleProperties.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visibleProperties.map((property,index) => {
            const detail = `/properties/${encodeURIComponent(property.tenant!.slug)}/${encodeURIComponent(property.slug)}`;
            const booking = `/book/${encodeURIComponent(property.tenant!.slug)}/${encodeURIComponent(property.slug)}${staySuffix ? `?${staySuffix}` : ""}`;
            const selectedForCompare = comparisonIds.has(property.id);
            const fitReasons = [Number(guests) <= (property.capacity?.maxAdults ?? 0) ? t("directory.guestCapacityMatch") : "", amenity && (property.amenities ?? []).some(value => value.toLowerCase() === amenity.toLowerCase()) ? t("directory.amenityMatch") : ""].filter(Boolean);
            return <motion.article key={property.id} initial={reduceMotion ? false : {opacity:0,y:18}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:.42,delay:index%3*.06}} whileHover={reduceMotion ? undefined : {y:-5}} className="group flex flex-col overflow-hidden rounded-[1.7rem] border border-[var(--border)] bg-[var(--surface)] shadow-sm transition-shadow hover:shadow-xl">
              <Link href={detail} className="relative block h-56 overflow-hidden bg-[var(--surface-muted)]">{property.coverImage ? <Image unoptimized src={property.coverImage} alt={property.name} width={960} height={560} sizes="(max-width:640px) 100vw,(max-width:1280px) 50vw,33vw" className="h-full w-full object-cover transition duration-700 group-hover:scale-105"/> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#171a35] to-[#5557d9] text-white"><Building2 size={44} strokeWidth={1.2}/></div>}<span className="absolute left-4 top-4 rounded-full border border-white/30 bg-slate-950/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">{property.availability ? t("directory.available") : t("directory.directBooking")}</span></Link>
              <div className="flex flex-1 flex-col p-5"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">{property.tenant?.name}</p><h3 className="mt-2 text-xl font-semibold tracking-tight">{property.name}</h3><span className="mt-1 inline-flex w-fit rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{t(("directory.type."+ (property.accommodationType ?? "guesthouse")) as Parameters<typeof t>[0])}</span><p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--muted)]"><MapPin size={15}/>{property.address.city}{property.address.region ? `, ${property.address.region}` : ""} · {property.address.countryCode}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--muted)]">{property.description || t("directory.noDescription")}</p>{property.ratingSummary?.reviewCount ? <p className="mt-2 text-xs font-semibold text-amber-600">★ {property.ratingSummary.averageRating.toFixed(1)} <span className="font-normal text-[var(--muted)]">· {property.ratingSummary.reviewCount} {t("directory.verifiedReviews")}</span></p> : null}<p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{t("directory.fitScore")}: {stayFitScore(property)} / 100</p><p className="mt-1 text-[10px] leading-4 text-[var(--muted)]">{t("directory.fitScoreHint")}</p>
                <div className="mt-5 border-t border-[var(--border)] pt-4"><div className="flex items-center justify-between gap-3">{property.startingRate ? <p className="text-xs text-[var(--muted)]">{t("directory.from")} <strong className="text-base text-[var(--foreground)]">{formatMoney(property.startingRate.amount,property.startingRate.currency,locale)}</strong> {t("directory.perNight")}</p> : <p className="text-xs text-[var(--muted)]">{t("directory.seeRates")}</p>}<span className="text-xs font-semibold text-[var(--accent-strong)]">{t("directory.viewRooms")}</span></div>{checkIn && checkOut && property.startingStayTotal ? <p className="mt-2 text-xs text-[var(--muted)]">{t("directory.estimatedStayTotal")} <strong className="ml-1 text-sm text-[var(--foreground)]">{formatMoney(property.startingStayTotal.amount,property.startingStayTotal.currency,locale)}</strong></p> : null}</div>
                {fitReasons.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{fitReasons.map(reason=><span key={reason} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold text-indigo-700">{reason}</span>)}</div>}
                <div className="mt-4 flex items-center justify-between gap-3"><button type="button" onClick={()=>toggleComparison(property)} disabled={!selectedForCompare && comparisonItems.length>=4} aria-pressed={selectedForCompare} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"><Scale size={14}/>{selectedForCompare?t("directory.removeCompare"):t("directory.compare")}</button><span className="text-[10px] text-[var(--muted)]">{t("directory.compareLimit")}</span></div>
                <div className="mt-4 grid grid-cols-2 gap-2"><Link href={detail} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-3 text-xs font-semibold transition hover:border-[var(--accent)]">{t("directory.details")}</Link><Link href={validDates ? booking : detail} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-strong)] px-3 py-3 text-xs font-semibold text-white transition hover:brightness-110">{t("directory.checkRooms")} <ArrowRight size={14}/></Link></div>
              </div>
            </motion.article>;
          })}
        </div> : <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center"><Building2 className="mx-auto text-[var(--muted)]" size={32}/><h3 className="mt-4 text-lg font-semibold">{t("directory.emptyTitle")}</h3><p className="mt-2 text-sm text-[var(--muted)]">{checkIn && checkOut ? t("directory.tryDates") : query ? t("directory.tryDestination") : t("directory.publishedSoon")}</p><button type="button" onClick={() => setQuery("")} className="mt-5 text-sm font-semibold text-[var(--accent-strong)]">{t("directory.clear")}</button></div>}
        {pages > 1 && <nav aria-label="Property pages" className="flex items-center justify-center gap-3"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(value=>Math.max(1,value-1))} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold disabled:opacity-40">{t("directory.previous")}</button><span className="text-sm text-[var(--muted)]">{t("directory.page")} {page} / {pages}</span><button type="button" disabled={page>=pages||loading} onClick={()=>setPage(value=>Math.min(pages,value+1))} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold disabled:opacity-40">{t("directory.next")}</button></nav>}
      </section>

      {comparisonItems.length > 0 && <div className="fixed bottom-4 left-1/2 z-40 flex w-[min(94vw,720px)] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl"><div><p className="text-sm font-semibold">{comparisonItems.length} {t("directory.selectedForCompare")}</p><p className="text-xs text-[var(--muted)]">{t("directory.compareHelper")}</p></div><div className="flex items-center gap-2"><button type="button" onClick={()=>setComparisonItems([])} className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--muted)]">{t("directory.clearCompare")}</button><button type="button" disabled={comparisonItems.length<2} onClick={()=>setCompareOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-strong)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40"><Scale size={14}/>{t("directory.compareNow")}</button></div></div>}
      {compareOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setCompareOpen(false);}}><section role="dialog" aria-modal="true" aria-labelledby="property-compare-title" className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-3xl bg-[var(--surface)] p-5 shadow-2xl sm:p-8"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-strong)]">{t("directory.compareEyebrow")}</p><h2 id="property-compare-title" className="mt-2 text-2xl font-semibold">{t("directory.compareTitle")}</h2></div><button type="button" onClick={()=>setCompareOpen(false)} aria-label={t("directory.closeCompare")} className="rounded-full border border-[var(--border)] p-2"><X size={18}/></button></div><div className="mt-6 grid gap-3" style={{gridTemplateColumns:`repeat(${comparisonItems.length},minmax(180px,1fr))`}}>{comparisonItems.map(item=><article key={item.id} className="min-w-0 rounded-2xl border border-[var(--border)] p-4"><p className="text-xs font-semibold text-[var(--accent-strong)]">{item.tenant?.name}</p><h3 className="mt-2 font-semibold">{item.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{item.address.city}, {item.address.countryCode}</p><p className="mt-4 text-xs text-[var(--muted)]">{t("directory.startingRate")}</p><p className="font-bold">{item.startingRate?formatMoney(item.startingRate.amount,item.startingRate.currency,locale):t("directory.rateUnavailable")}</p>{checkIn&&checkOut&&item.startingStayTotal?<><p className="mt-2 text-xs text-[var(--muted)]">{t("directory.estimatedStayTotal")}</p><p className="font-semibold">{formatMoney(item.startingStayTotal.amount,item.startingStayTotal.currency,locale)}</p></>:null}<p className="mt-3 text-xs text-[var(--muted)]">{t("directory.verifiedReviews")}</p><p className="font-semibold">{item.ratingSummary?.reviewCount?`★ ${item.ratingSummary.averageRating.toFixed(1)} · ${item.ratingSummary.reviewCount}`:t("directory.noReviews")}</p><p className="mt-3 text-xs text-[var(--muted)]">{t("directory.capacity")}</p><p className="font-semibold">{item.capacity?.maxAdults??0} {t("directory.adults")}, {item.capacity?.maxChildren??0} {t("directory.children")}</p><p className="mt-3 text-xs text-[var(--muted)]">{t("directory.amenities")}</p><div className="mt-1 flex flex-wrap gap-1">{(item.amenities??[]).slice(0,8).map(value=><span key={value} className="rounded-full bg-[var(--surface-muted)] px-2 py-1 text-[10px]">{value}</span>)}</div><p className="mt-3 text-xs text-[var(--muted)]">{t("directory.availability")}</p><p className="text-sm font-semibold">{item.availability?t("directory.available"):t("directory.checkDatesForAvailability")}</p><button type="button" onClick={()=>toggleComparison(item)} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-rose-600"><X size={13}/>{t("directory.removeCompare")}</button></article>)}</div><p className="mt-5 text-xs text-[var(--muted)]">{t("directory.compareCurrencyNote")}</p></section></div>}
      <section className="relative overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-10"><div className="absolute -right-10 -top-20 h-64 w-64 rounded-full bg-[var(--accent)]/10 blur-3xl"/><div className="relative flex flex-wrap items-center justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-[var(--accent-strong)]">{t("directory.ownerEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">{t("directory.ownerTitle")}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--muted)]">{t("directory.ownerDescription")}</p></div><Link href="/workspace/setup" className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110">{t("directory.ownerCta")} <ArrowUpRight size={16}/></Link></div></section>
    </div>
  </section>;
}