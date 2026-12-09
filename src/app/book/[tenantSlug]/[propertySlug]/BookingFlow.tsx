"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, CreditCard, Loader2, UploadCloud } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";
import type { LocaleMessageKey } from "@/lib/localeMessages";

type RoomType = {
  _id: string;
  name: string;
  description?: string;
  maxAdults: number;
  maxChildren: number;
  amenities?: string[];
  images?: string[];
};
type RatePlan = {
  _id: string;
  roomTypeId: string;
  name: string;
  description?: string;
  currency: string;
  nightlyRate: number;
  taxRatePercent: number;
  minimumNights: number;
  maximumNights?: number;
  isRefundable: boolean;
};
type PaymentMethod = "bank_transfer" | "easypaisa" | "jazzcash" | "cash_on_arrival" | "stripe";
type PaymentSettings = {
  enabledMethods: PaymentMethod[];
  bankTransfer?: { bankName?: string; accountTitle?: string; accountNumber?: string; iban?: string; instructions?: string };
  easypaisa?: { accountTitle?: string; accountNumber?: string; instructions?: string };
  jazzcash?: { accountTitle?: string; accountNumber?: string; instructions?: string };
  cashInstructions?: string;
};
type CreatedBooking = { _id: string; totalPrice: number; currency: string; status: string; paymentStatus: string; pricing?: { subtotal: number; taxes: number; discount: number; total: number; nightlyRates?: { date: string; amount: number }[] }; promotionCode?: string };
type CreatedPayment = { _id: string; method: PaymentMethod; status: string; amount: number; currency: string };
type Availability = { roomTypeId: string; available: boolean; minimumAvailable: number; nights: { date: string; availableRooms: number }[] };
type RateEstimate = { ratePlanId: string; from: string; to: string; currency: string; taxRatePercent: number; nightlyRates: { date: string; amount: number; isOverride: boolean }[]; subtotal: number; taxes: number; total: number };

const methodLabelKeys: Record<PaymentMethod, LocaleMessageKey> = {
  bank_transfer: "payment.bank",
  easypaisa: "payment.easypaisa",
  jazzcash: "payment.jazzcash",
  cash_on_arrival: "payment.cash",
  stripe: "payment.stripe",
};

function money(amount: number, currency: string, locale: "en" | "ur") {
  try { return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency }).format(amount); }
  catch { return `${currency} ${amount.toFixed(2)}`; }
}

export default function BookingFlow({ tenantSlug, propertySlug }: { tenantSlug: string; propertySlug: string }) {
  const { status: authStatus } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useLocale();
  const base = useMemo(() => `/api/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}`, [tenantSlug, propertySlug]);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [rates, setRates] = useState<RatePlan[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({ enabledMethods: [] });
  const [roomTypeId, setRoomTypeId] = useState("");
  const [ratePlanId, setRatePlanId] = useState("");
  const [checkIn, setCheckIn] = useState(() => searchParams.get("checkIn") ?? "");
  const [checkOut, setCheckOut] = useState(() => searchParams.get("checkOut") ?? "");
  const [guests, setGuests] = useState(() => { const value = Number.parseInt(searchParams.get("guests") ?? "", 10); return Number.isInteger(value) && value >= 1 && value <= 10 ? value : 1; });
  const [children, setChildren] = useState(0);
  const [specialRequests, setSpecialRequests] = useState("");
  const [promotionCode, setPromotionCode] = useState("");
  const [availabilityState, setAvailabilityState] = useState<{ key: string; roomTypes: Availability[]; error: string }>({ key: "", roomTypes: [], error: "" });
  const [rateEstimate, setRateEstimate] = useState<RateEstimate | null>(null);
  const [rateEstimateError, setRateEstimateError] = useState("");
  const [booking, setBooking] = useState<CreatedBooking | null>(null);
  const [payment, setPayment] = useState<CreatedPayment | null>(null);
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedRoom = rooms.find((item) => item._id === roomTypeId);
  const availableRates = rates.filter((item) => item.roomTypeId === roomTypeId);
  const selectedRate = availableRates.find((item) => item._id === ratePlanId);

  useEffect(() => {
    if (!selectedRate || !checkIn || !checkOut || checkIn >= checkOut) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ ratePlanId: selectedRate._id, from: checkIn, to: checkOut });
    void (async () => {
      try {
        const endpoint = "/api/public/tenants/" + encodeURIComponent(tenantSlug) + "/properties/" + encodeURIComponent(propertySlug) + "/rate-calendar?" + query.toString();
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const body = await response.json() as { data?: RateEstimate; error?: { message?: string } };
        if (!response.ok) throw new Error(body.error?.message || "Unable to calculate date-specific rates.");
        setRateEstimate(body.data ?? null);
        setRateEstimateError("");
      } catch (cause) {
        if (!controller.signal.aborted) { setRateEstimate(null); setRateEstimateError(cause instanceof Error ? cause.message : "Unable to calculate date-specific rates."); }
      }
    })();
    return () => controller.abort();
  }, [selectedRate?._id, checkIn, checkOut, tenantSlug, propertySlug]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [roomResponse, rateResponse, settingsResponse] = await Promise.all([
          fetch(`${base}/room-types`, { cache: "no-store" }),
          fetch(`${base}/rate-plans`, { cache: "no-store" }),
          fetch(`${base}/payment-settings`, { cache: "no-store" }),
        ]);
        const [roomBody, rateBody, settingsBody] = await Promise.all([
          roomResponse.json(), rateResponse.json(), settingsResponse.json(),
        ]);
        if (!roomResponse.ok) throw new Error(roomBody.error?.message || "Unable to load room types.");
        if (!rateResponse.ok) throw new Error(rateBody.error?.message || "Unable to load rate plans.");
        if (!settingsResponse.ok) throw new Error(settingsBody.error?.message || "Unable to load payment methods.");
        if (!active) return;
        const roomItems = Array.isArray(roomBody.data) ? roomBody.data as RoomType[] : [];
        const rateItems = Array.isArray(rateBody.data) ? rateBody.data as RatePlan[] : [];
        setRooms(roomItems);
        setRates(rateItems);
        setSettings(settingsBody.data as PaymentSettings);
        setRoomTypeId(roomItems[0]?._id ?? "");
        const firstRate = rateItems.find((item) => item.roomTypeId === roomItems[0]?._id);
        setRatePlanId(firstRate?._id ?? "");
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load booking options.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [base]);

  const availabilityKey = `${tenantSlug}|${propertySlug}|${checkIn}|${checkOut}`;
  const validDateRange = Boolean(checkIn && checkOut && checkOut > checkIn);
  const requestedNights = validDateRange
    ? Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000)
    : 0;
  const availabilityRangeError = validDateRange && (requestedNights < 1 || requestedNights > 31)
    ? t("booking.rangeError")
    : "";
  const hasCurrentAvailability = availabilityState.key === availabilityKey;
  const availabilityLoading = validDateRange && !availabilityRangeError && !hasCurrentAvailability;
  const availabilityError = availabilityRangeError || (hasCurrentAvailability ? availabilityState.error : "");
  const availability = hasCurrentAvailability ? availabilityState.roomTypes : [];

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return;
    const nights = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
    if (nights < 1 || nights > 31) return;

    const requestKey = `${tenantSlug}|${propertySlug}|${checkIn}|${checkOut}`;
    const controller = new AbortController();
    void (async () => {
      try {
        const params = new URLSearchParams({
          startDate: checkIn,
          endDate: new Date(Date.parse(`${checkOut}T00:00:00Z`) - 86400000).toISOString().slice(0, 10),
        });
        const response = await fetch(
          `/api/public/tenants/${encodeURIComponent(tenantSlug)}/properties/${encodeURIComponent(propertySlug)}/availability?${params}`,
          { cache: "no-store", signal: controller.signal },
        );
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || "Availability could not be checked.");
        if (!controller.signal.aborted) {
          setAvailabilityState({
            key: requestKey,
            roomTypes: Array.isArray(body.data?.roomTypes) ? body.data.roomTypes as Availability[] : [],
            error: "",
          });
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setAvailabilityState({
            key: requestKey,
            roomTypes: [],
            error: cause instanceof Error ? cause.message : "Availability could not be checked.",
          });
        }
      }
    })();
    return () => controller.abort();
  }, [checkIn, checkOut, tenantSlug, propertySlug]);

  const selectedAvailability = availability.find((item) => item.roomTypeId === roomTypeId);

  const createBooking = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (authStatus !== "authenticated") {
      router.push(`/login?callbackUrl=${encodeURIComponent(`/book/${tenantSlug}/${propertySlug}`)}`);
      return;
    }
    if (!roomTypeId || !ratePlanId || !selectedRate || !checkIn || !checkOut || checkOut <= checkIn) {
      setError(t("booking.selectStayError"));
      return;
    }
    if (availabilityLoading || availabilityError || !selectedAvailability) {
      setError(t("booking.availabilityRequired"));
      return;
    }
    if (!selectedAvailability.available) {
      setError(t("booking.soldOut"));
      return;
    }
    if (!selectedRoom || !Number.isInteger(guests) || guests < 1 || guests > selectedRoom.maxAdults ||
        !Number.isInteger(children) || children < 0 || children > selectedRoom.maxChildren) {
      setError(t("booking.occupancyError"));
      return;
    }
    if (selectedRate) {
      const nights = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
      if (nights < selectedRate.minimumNights || (selectedRate.maximumNights && nights > selectedRate.maximumNights)) {
        setError(`This rate plan requires a stay of ${selectedRate.minimumNights} to ${selectedRate.maximumNights ?? "unlimited"} nights.`);
        return;
      }
    }
    setSubmitting(true);
    try {
      const response = await fetch(`${base}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomTypeId, ratePlanId, checkIn, checkOut, guests, children, specialRequests, ...(promotionCode.trim() ? { promotionCode: promotionCode.trim().toUpperCase() } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || body.error || "Booking could not be created.");
      setBooking(body.data as CreatedBooking);
      window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "booking_created" } }));
      setNotice(t("booking.reservedNotice"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Booking could not be created.");
    } finally { setSubmitting(false); }
  };

  const createPayment = async () => {
    if (!booking || !method) return;
    setSubmitting(true);
    setError("");
    try {
      if (method === "stripe") {
        const response = await fetch(`${base}/payments/stripe-checkout`, {
          method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({ bookingId: booking._id }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message || "Unable to start Stripe Checkout.");
        const checkoutUrl = new URL(body.data.checkoutUrl);
        if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") throw new Error("Stripe returned an invalid Checkout URL.");
        window.location.assign(checkoutUrl.toString());
        return;
      }
      const response = await fetch(`${base}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ bookingId: booking._id, method }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Unable to start payment.");
      setPayment(body.data as CreatedPayment);
      window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "payment_attempt_created" } }));
      setNotice(method === "cash_on_arrival" ? "Payment is pending. Property staff will record cash when received." : "Payment attempt created. Follow the instructions and submit your receipt.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start payment.");
    } finally { setSubmitting(false); }
  };

  const submitReceipt = async () => {
    if (!payment || !receipt) return;
    setSubmitting(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", receipt);
      if (reference.trim()) form.set("reference", reference.trim());
      const response = await fetch(`${base}/payments/${payment._id}/receipt`, { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Receipt upload failed.");
      setPayment(body.data.payment as CreatedPayment);
      window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "payment_proof_submitted" } }));
      setNotice("Receipt submitted successfully. Payment is awaiting property verification.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Receipt upload failed.");
    } finally { setSubmitting(false); }
  };

  if (loading) return <main className="mx-auto max-w-3xl px-4 py-20 text-slate-600"><Loader2 className="mr-2 inline animate-spin" /> Loading booking options…</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 p-6 text-white shadow-xl sm:p-9">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.22em] text-teal-300">{t("booking.brandLine")}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{t("booking.heading")}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">{t("booking.subtitle")}</p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium text-slate-200">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{t("booking.liveAvailability")}</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{t("booking.secureReservation")}</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{t("booking.flexiblePayment")}</span>
            </div>
          </div>
        </header>
        {error && <div role="alert" className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={18} />{error}</div>}
        {notice && <div role="status" className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} />{notice}</div>}
        {!rooms.length && <div className="rounded-2xl bg-white p-8 text-center text-slate-600">{t("booking.noRooms")}</div>}
        {!booking && rooms.length > 0 && <form onSubmit={createBooking} className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_18px_55px_-35px_rgba(15,23,42,.35)] sm:p-8">
          <label className="block text-sm font-semibold text-slate-700">{t("booking.roomType")}<select value={roomTypeId} onChange={(event) => { const nextRoomTypeId = event.target.value; setRoomTypeId(nextRoomTypeId); setRatePlanId(rates.find((item) => item.roomTypeId === nextRoomTypeId)?._id ?? ""); }} required className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3">{rooms.map((room) => <option key={room._id} value={room._id}>{room.name} · up to {room.maxAdults} adults{room.maxChildren ? ` + ${room.maxChildren} children` : ""}</option>)}</select></label>
          {selectedRoom && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            {selectedRoom.images?.[0] && <Image unoptimized src={selectedRoom.images[0]} alt={selectedRoom.name} width={1200} height={480} sizes="(max-width: 640px) 100vw, 720px" className="h-52 w-full object-cover"/>}
            <div className="p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-slate-950">{selectedRoom.name}</h2><span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600">Up to {selectedRoom.maxAdults} adults</span></div>
              {selectedRoom.description && <p className="mt-2 text-sm leading-6 text-slate-600">{selectedRoom.description}</p>}
              {!!selectedRoom.amenities?.length && <div className="mt-3 flex flex-wrap gap-2">{selectedRoom.amenities.slice(0,8).map((amenity) => <span key={amenity} className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-600">{amenity}</span>)}</div>}
            </div>
          </div>}
          <label className="block text-sm font-semibold text-slate-700">{t("booking.ratePlan")}<select value={ratePlanId} onChange={(event) => setRatePlanId(event.target.value)} required className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3">{availableRates.map((rate) => <option key={rate._id} value={rate._id}>{rate.name} · {money(rate.nightlyRate, rate.currency, locale)} / night · tax {rate.taxRatePercent}%</option>)}</select></label>
          {selectedRate && checkIn && checkOut && checkIn < checkOut && <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">{t("booking.estimatedTotal")}</h3>{!rateEstimate || rateEstimate.ratePlanId !== selectedRate._id || rateEstimate.from !== checkIn || rateEstimate.to !== checkOut ? <Loader2 size={15} className="animate-spin"/> : null}</div>
            {rateEstimateError && (!rateEstimate || rateEstimate.from !== checkIn || rateEstimate.to !== checkOut) ? <p role="alert" className="mt-2 text-xs text-rose-700">{rateEstimateError}</p> : null}
            {rateEstimate && rateEstimate.ratePlanId === selectedRate._id && rateEstimate.from === checkIn && rateEstimate.to === checkOut ? <><p className="mt-3 text-xs font-semibold text-slate-600">{t("booking.nightlyRateBreakdown")}</p><div className="space-y-2">{rateEstimate.nightlyRates.map(night => <div key={night.date} className="flex justify-between gap-3 text-xs"><span>{night.date}{night.isOverride ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{t("booking.overriddenRate")}</span> : null}</span><strong>{money(night.amount, rateEstimate.currency, locale)}</strong></div>)}</div>
              <dl className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs"><div className="flex justify-between"><dt>{t("booking.subtotal")}</dt><dd>{money(rateEstimate.subtotal, rateEstimate.currency, locale)}</dd></div><div className="flex justify-between"><dt>{t("booking.taxes")}</dt><dd>{money(rateEstimate.taxes, rateEstimate.currency, locale)}</dd></div><div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold"><dt>{t("booking.total")}</dt><dd>{money(rateEstimate.total, rateEstimate.currency, locale)}</dd></div></dl></> : null}
            <p className="mt-2 text-[10px] leading-5 text-slate-500">{t("booking.estimateNote")}</p>
          </div> : null}
          {selectedRate && <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"><p className="font-semibold text-slate-900">{money(selectedRate.nightlyRate, selectedRate.currency, locale)} / night</p>{selectedRate.description ? <p>{selectedRate.description}</p> : null}<div className="flex flex-wrap gap-2"><span className="rounded-full bg-white px-3 py-1 text-xs">{selectedRate.isRefundable ? t("booking.refundable") : t("booking.nonRefundable")}</span><span className="rounded-full bg-white px-3 py-1 text-xs">{t("booking.minimumStay")}: {selectedRate.minimumNights}</span>{selectedRate.maximumNights ? <span className="rounded-full bg-white px-3 py-1 text-xs">{t("booking.maximumStay")}: {selectedRate.maximumNights}</span> : null}</div><p className="text-xs">{t("booking.rateNote")}</p></div>}
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">{t("booking.checkIn")}<input type="date" min={new Date().toISOString().slice(0,10)} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label><label className="text-sm font-semibold text-slate-700">{t("booking.checkOut")}<input type="date" min={checkIn || new Date().toISOString().slice(0,10)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label></div>
          {checkIn && checkOut && <div role="status" aria-live="polite" className={`rounded-2xl border p-4 text-sm ${availabilityError ? "border-amber-200 bg-amber-50 text-amber-900" : selectedAvailability?.available ? "border-emerald-200 bg-emerald-50 text-emerald-900" : selectedAvailability && !selectedAvailability.available ? "border-rose-200 bg-rose-50 text-rose-900" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
            {availabilityLoading ? t("booking.checkingAvailability") : availabilityError || (selectedAvailability ? selectedAvailability.available ? `${t("booking.available")} · ${selectedAvailability.minimumAvailable} room(s) remaining on the tightest night.` : t("booking.unavailable") : t("booking.availabilityRequired"))}
          </div>}
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">{t("booking.adults")}<input type="number" min={1} max={selectedRoom?.maxAdults ?? 30} value={guests} onChange={(event) => setGuests(Number(event.target.value))} required className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label><label className="text-sm font-semibold text-slate-700">{t("booking.children")}<input type="number" min={0} max={selectedRoom?.maxChildren ?? 30} value={children} onChange={(event) => setChildren(Number(event.target.value))} className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label></div>
          <label className="block text-sm font-semibold text-slate-700">{t("booking.promo")}<input value={promotionCode} onChange={(event) => setPromotionCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32))} maxLength={32} autoCapitalize="characters" autoComplete="off" placeholder={t("booking.promoPlaceholder")} className="mt-2 block w-full rounded-xl border border-slate-300 p-3 uppercase" /><span className="mt-1 block text-xs font-normal text-slate-500">{t("booking.promoHint")}</span></label>
          <label className="block text-sm font-semibold text-slate-700">{t("booking.specialRequests")}<textarea value={specialRequests} onChange={(event) => setSpecialRequests(event.target.value)} maxLength={2000} rows={3} className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label>
          <button disabled={submitting || !selectedRate || authStatus === "loading" || !checkIn || !checkOut || availabilityLoading || Boolean(availabilityError) || !selectedAvailability?.available || !Number.isInteger(guests) || guests < 1 || guests > (selectedRoom?.maxAdults ?? 0) || !Number.isInteger(children) || children < 0 || children > (selectedRoom?.maxChildren ?? 0)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white disabled:opacity-50">{submitting ? <Loader2 className="animate-spin" size={18} /> : null}Reserve room</button>
        </form>}
        {booking && <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xl sm:p-8">
          <div><p className="text-sm text-slate-500">{t("booking.bookingReference")}</p><p className="break-all text-lg font-bold text-slate-950">{booking._id}</p><p className="mt-2 text-2xl font-bold text-teal-800">{money(booking.totalPrice, booking.currency, locale)}</p>{booking.pricing?.discount ? <p className="text-sm font-medium text-emerald-700">Promotion {booking.promotionCode ?? ""} · saved {money(booking.pricing.discount, booking.currency, locale)}</p> : null}<p className="text-sm text-slate-500">{t("booking.serverTotal")} · {booking.paymentStatus.replaceAll("_", " ")}</p>{booking.pricing ? <div className="mt-4 rounded-2xl bg-slate-50 p-4"><h3 className="text-sm font-semibold text-slate-900">{t("booking.priceBreakdown")}</h3><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-600">{t("booking.subtotal")}</dt><dd className="font-medium tabular-nums">{money(booking.pricing.subtotal, booking.currency, locale)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-600">{t("booking.taxes")}</dt><dd className="font-medium tabular-nums">{money(booking.pricing.taxes, booking.currency, locale)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-600">{t("booking.discount")}</dt><dd className="font-medium tabular-nums">−{money(booking.pricing.discount, booking.currency, locale)}</dd></div><div className="flex justify-between gap-4 border-t border-slate-200 pt-2"><dt className="font-semibold text-slate-900">{t("booking.total")}</dt><dd className="font-bold tabular-nums">{money(booking.pricing.total, booking.currency, locale)}</dd></div></dl>{booking.pricing.nightlyRates?.length ? <div className="mt-3 border-t border-slate-200 pt-3"><p className="mb-2 text-xs font-semibold text-slate-600">{t("booking.nightlyRateBreakdown")}</p>{booking.pricing.nightlyRates.map(night => <div key={night.date} className="flex justify-between gap-4 py-1 text-xs"><span className="text-slate-500">{night.date}</span><span className="font-medium tabular-nums">{money(night.amount, booking.currency, locale)}</span></div>)}</div> : null}</div> : null}</div>
          {!payment && <><h2 className="text-xl font-bold text-slate-900">{t("booking.paymentTitle")}</h2>{settings.enabledMethods.length === 0 ? <p className="text-sm text-slate-600">{t("booking.noPaymentMethods")}</p> : <><div className="grid gap-2 sm:grid-cols-2">{settings.enabledMethods.map((item) => <label key={item} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${method === item ? "border-teal-600 bg-teal-50" : "border-slate-200"}`}><input type="radio" name="paymentMethod" value={item} checked={method === item} onChange={() => { setMethod(item); window.dispatchEvent(new CustomEvent("zs:track", { detail: { eventName: "payment_method_selected" } })); }} /><span className="font-medium text-slate-800">{t(methodLabelKeys[item])}</span></label>)}</div><button onClick={createPayment} disabled={!method || submitting} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white disabled:opacity-50"><CreditCard size={18} />{t("booking.continuePayment")}</button></>}</>}
          {payment && <div className="space-y-4"><p className="font-semibold text-slate-900">{t(methodLabelKeys[payment.method])} · {payment.status.replaceAll("_", " ")}</p>{payment.method === "bank_transfer" && settings.bankTransfer && <div className="rounded-xl bg-slate-50 p-4 text-sm"><p className="font-semibold">{settings.bankTransfer.bankName}</p><p>{settings.bankTransfer.accountTitle}</p><p>{settings.bankTransfer.accountNumber || settings.bankTransfer.iban}</p><p>{settings.bankTransfer.instructions}</p></div>}{payment.method === "easypaisa" && settings.easypaisa && <div className="rounded-xl bg-slate-50 p-4 text-sm"><p className="font-semibold">Easypaisa · {settings.easypaisa.accountTitle}</p><p>{settings.easypaisa.accountNumber}</p><p>{settings.easypaisa.instructions}</p></div>}{payment.method === "jazzcash" && settings.jazzcash && <div className="rounded-xl bg-slate-50 p-4 text-sm"><p className="font-semibold">JazzCash · {settings.jazzcash.accountTitle}</p><p>{settings.jazzcash.accountNumber}</p><p>{settings.jazzcash.instructions}</p></div>}{payment.method === "cash_on_arrival" && <p className="rounded-xl bg-slate-50 p-4 text-sm">{settings.cashInstructions || "Pay at the property. Staff will record the cash collection when received."}</p>}{payment.method !== "cash_on_arrival" && payment.status === "pending" && <div className="space-y-3"><label className="block text-sm font-semibold">{t("booking.transactionReference")}<input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label><label className="block text-sm font-semibold">{t("booking.receiptImage")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm" /></label><button onClick={submitReceipt} disabled={!receipt || submitting} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white disabled:opacity-50"><UploadCloud size={18} />{t("booking.submitReceipt")}</button></div>}</div>}
        </section>}
      </div>
    </main>
  );
}
