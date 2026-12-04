"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarPlus, ChevronDown, Loader2, Plus, X } from "lucide-react";

type RoomType = { _id: string; name: string; maxAdults: number; maxChildren: number };
type RatePlan = { _id: string; roomTypeId: string; name: string; currency: string; nightlyRate: number };
type Api<T> = { data?: T; error?: { message?: string } };
type Props = { tenantSlug: string; propertySlug: string; onCreated: () => void };

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function tomorrow() { const value = new Date(); value.setDate(value.getDate() + 1); return localDate(value); }
const field = "mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

export default function ManualBookingForm({ tenantSlug, propertySlug, onCreated }: Props) {
  const reduceMotion = useReducedMotion();
  const base = `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}`;
  const [open, setOpen] = useState(false);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [rates, setRates] = useState<RatePlan[]>([]);
  const [roomTypeId, setRoomTypeId] = useState("");
  const [ratePlanId, setRatePlanId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [source, setSource] = useState("walk_in");
  const [checkIn, setCheckIn] = useState(() => localDate(new Date()));
  const [checkOut, setCheckOut] = useState(() => tomorrow());
  const [guests, setGuests] = useState("1");
  const [children, setChildren] = useState("0");
  const [requests, setRequests] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch(`${base}/room-types`, { cache: "no-store" }),
      fetch(`${base}/rate-plans`, { cache: "no-store" }),
    ]).then(async ([roomResponse, rateResponse]) => {
      const [roomBody, rateBody] = await Promise.all([roomResponse.json() as Promise<Api<RoomType[]>>, rateResponse.json() as Promise<Api<RatePlan[]>>]);
      if (!roomResponse.ok) throw new Error(roomBody.error?.message || "Room types could not be loaded.");
      if (!rateResponse.ok) throw new Error(rateBody.error?.message || "Rate plans could not be loaded.");
      if (!active) return;
      const roomItems = Array.isArray(roomBody.data) ? roomBody.data : [];
      const rateItems = Array.isArray(rateBody.data) ? rateBody.data : [];
      setRooms(roomItems); setRates(rateItems);
      setRoomTypeId(current => roomItems.some(item => item._id === current) ? current : roomItems[0]?._id ?? "");
      setRatePlanId(current => rateItems.some(item => item._id === current) ? current : rateItems[0]?._id ?? "");
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Booking options could not be loaded."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base]);

  const roomRates = useMemo(() => rates.filter(rate => rate.roomTypeId === roomTypeId), [rates, roomTypeId]);
  useEffect(() => {
    if (roomRates.length && !roomRates.some(rate => rate._id === ratePlanId)) setRatePlanId(roomRates[0]._id);
  }, [roomRates, ratePlanId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (!guestEmail.trim() && !guestPhone.trim()) { setError("Add an email address or phone number so the property can contact the guest."); return; }
    if (!checkIn || !checkOut || checkOut <= checkIn) { setError("Check-out must be after check-in."); return; }
    setSaving(true);
    try {
      const response = await fetch(`${base}/bookings/manual`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestName, guestEmail, guestPhone, bookingSource: source, roomTypeId, ratePlanId, checkIn, checkOut, guests: Number(guests), children: Number(children), specialRequests: requests }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Reservation could not be recorded.");
      setNotice("External reservation recorded and room inventory reserved. Review and confirm it in the bookings list.");
      setGuestName(""); setGuestEmail(""); setGuestPhone(""); setRequests("");
      onCreated();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Reservation could not be recorded."); }
    finally { setSaving(false); }
  }

  return <motion.section initial={reduceMotion ? false : {opacity:0,y:12}} animate={{opacity:1,y:0}} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-soft)]">
    <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"><div className="flex items-start gap-3"><span className="rounded-xl bg-[var(--accent)]/10 p-2.5 text-[var(--accent-strong)]"><CalendarPlus size={20}/></span><div><h2 className="font-semibold">Record an offline reservation</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--muted)]">Add walk-ins, phone calls, WhatsApp bookings or reservations from another platform. Inventory and pricing stay in sync with your online bookings.</p></div></div><button type="button" onClick={() => setOpen(value=>!value)} aria-expanded={open} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110">{open ? <X size={16}/> : <Plus size={16}/>} {open ? "Close form" : "Add reservation"} <ChevronDown size={14} className={open ? "rotate-180 transition-transform" : "transition-transform"}/></button></div>
    {notice && <p role="status" className="mx-4 mb-4 rounded-xl border border-emerald-300/40 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200 sm:mx-5">{notice}</p>}
    {error && <p role="alert" className="mx-4 mb-4 rounded-xl border border-rose-300/40 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200 sm:mx-5">{error}</p>}
    {open && <form onSubmit={submit} className="border-t border-[var(--border)] p-4 sm:p-5"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <label className="text-sm font-medium">Guest name<input required minLength={2} maxLength={120} value={guestName} onChange={event=>setGuestName(event.target.value)} className={field} placeholder="Guest full name"/></label>
      <label className="text-sm font-medium">Guest email<input type="email" maxLength={254} value={guestEmail} onChange={event=>setGuestEmail(event.target.value)} className={field} placeholder="guest@example.com"/></label>
      <label className="text-sm font-medium">Guest phone<input type="tel" maxLength={40} value={guestPhone} onChange={event=>setGuestPhone(event.target.value)} className={field} placeholder="+92…"/></label>
      <label className="text-sm font-medium">Reservation source<select value={source} onChange={event=>setSource(event.target.value)} className={field}><option value="walk_in">Walk-in</option><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="other_channel">Another booking platform</option></select></label>
      <label className="text-sm font-medium">Room type<select required value={roomTypeId} onChange={event=>setRoomTypeId(event.target.value)} className={field}><option value="">Choose room type</option>{rooms.map(room=><option key={room._id} value={room._id}>{room.name}</option>)}</select></label>
      <label className="text-sm font-medium">Rate plan<select required value={ratePlanId} onChange={event=>setRatePlanId(event.target.value)} className={field}><option value="">Choose rate plan</option>{roomRates.map(rate=><option key={rate._id} value={rate._id}>{rate.name} · {rate.currency} {rate.nightlyRate.toLocaleString()}/night</option>)}</select></label>
      <label className="text-sm font-medium">Check-in<input required type="date" min={localDate(new Date())} value={checkIn} onChange={event=>setCheckIn(event.target.value)} className={field}/></label>
      <label className="text-sm font-medium">Check-out<input required type="date" min={checkIn || localDate(new Date())} value={checkOut} onChange={event=>setCheckOut(event.target.value)} className={field}/></label>
      <label className="text-sm font-medium">Adults<input required type="number" min={1} max={30} value={guests} onChange={event=>setGuests(event.target.value)} className={field}/></label>
      <label className="text-sm font-medium">Children<input required type="number" min={0} max={30} value={children} onChange={event=>setChildren(event.target.value)} className={field}/></label>
      <label className="text-sm font-medium md:col-span-2 xl:col-span-3">Guest requests / notes<textarea rows={3} maxLength={2000} value={requests} onChange={event=>setRequests(event.target.value)} className={field} placeholder="Optional requests or operational notes"/></label>
    </div><div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4"><p className="max-w-xl text-xs leading-5 text-[var(--muted)]">The server calculates the reservation total from the selected rate plan and stay length, then reserves inventory atomically. Confirm the booking after reviewing the guest details.</p><button type="submit" disabled={saving||loading||!rooms.length||!roomRates.length} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-strong)] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} {saving ? "Recording reservation…" : "Record reservation"}</button></div></form>}
  </motion.section>;
}
