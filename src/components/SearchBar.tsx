"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { MapPin, CalendarDays, Users, Search } from "lucide-react";
import { trackSearchAvailability } from "@/lib/ga4";

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function SearchBar() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const today = localDate(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = localDate(tomorrowDate);
  const [destination, setDestination] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");
  const [error, setError] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (checkIn && checkOut && checkOut <= checkIn) {
      setError("Check-out must be after check-in.");
      return;
    }
    trackSearchAvailability({ check_in_date: checkIn || undefined, check_out_date: checkOut || undefined });
    window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "search", path: window.location.pathname } }));
    const params = new URLSearchParams();
    if (destination.trim()) params.set("q", destination.trim());
    if (checkIn) params.set("checkIn", checkIn);
    if (checkOut) params.set("checkOut", checkOut);
    params.set("guests", guests);
    router.push(`/properties?${params.toString()}`);
  }

  const field = "min-w-0 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400";
  return <div className="w-full">
    <motion.form onSubmit={submit} initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, ease: "easeOut" }} className="grid gap-2 rounded-[1.35rem] border border-white/70 bg-white p-2.5 shadow-[0_22px_60px_rgba(5,10,35,.22)] sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_.7fr_auto]">
      <label className="flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-slate-50"><MapPin size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Where to?</span><input value={destination} onChange={event => setDestination(event.target.value)} placeholder="City, area or property" className={field}/></span></label>
      <label className="flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-slate-50"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Check in</span><input aria-label="Check-in date" type="date" min={today} value={checkIn} onChange={event => setCheckIn(event.target.value)} className={field}/></span></label>
      <label className="flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-slate-50"><CalendarDays size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Check out</span><input aria-label="Check-out date" type="date" min={checkIn || today} value={checkOut} onChange={event => setCheckOut(event.target.value)} className={field}/></span></label>
      <label className="flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-slate-50"><Users size={18} className="shrink-0 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Guests</span><select aria-label="Guests" value={guests} onChange={event => setGuests(event.target.value)} className={field}>{Array.from({length: 10}, (_, index) => index + 1).map(value => <option key={value} value={String(value)}>{value} {value === 1 ? "guest" : "guests"}</option>)}</select></span></label>
      <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5b5ce2] px-6 py-4 text-sm font-bold text-white shadow-lg shadow-indigo-950/15 transition duration-200 hover:-translate-y-0.5 hover:bg-[#4647c8] active:translate-y-0 sm:col-span-2 xl:col-span-1"><Search size={18}/>Find stays</button>
    </motion.form>
    {error && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
    <p className="mt-3 text-xs text-white/70">Choose your dates now. Each property confirms live room availability before a reservation is placed.</p>
  </div>;
}