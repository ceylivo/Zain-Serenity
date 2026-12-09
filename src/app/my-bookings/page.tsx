"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Clock3, CreditCard, MapPin, RefreshCw, XCircle } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";
import type { LocaleMessageKey } from "@/lib/localeMessages";

type Payment = {
  _id: string;
  method: string;
  status: string;
  amount: number;
  currency: string;
  reference?: string;
  createdAt: string;
};
type Booking = {
  _id: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  children?: number;
  totalPrice: number;
  currency: string;
  status: string;
  paymentStatus: string;
  specialRequests?: string;
  createdAt: string;
  tenant: { name: string; slug: string } | null;
  property: { name: string; slug: string; currency: string } | null;
  roomName: string;
  payments: Payment[];
};
type ApiResponse = { data?: Booking[]; error?: { message?: string }; pagination?: { page: number; pages: number; total: number } };

const statusTone: Record<string, string> = {
  confirmed: "bg-emerald-100 text-emerald-800",
  paid: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
  failed: "bg-rose-100 text-rose-800",
  pending: "bg-amber-100 text-amber-800",
  unpaid: "bg-amber-100 text-amber-800",
  pending_verification: "bg-amber-100 text-amber-800",
};

function money(amount: number, currency: string, locale: "en" | "ur") {
  try { return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency }).format(amount); }
  catch { return `${currency} ${amount.toFixed(2)}`; }
}
function pretty(value: string) { return value.replaceAll("_", " "); }
function statusLabel(value: string, t: (key: LocaleMessageKey) => string) {
  const keys: Record<string, LocaleMessageKey> = {
    pending: "myBookings.pending", confirmed: "myBookings.confirmed", cancelled: "myBookings.cancelled",
    paid: "myBookings.paid", unpaid: "myBookings.unpaid", failed: "myBookings.failed",
    pending_verification: "myBookings.pendingVerification",
  };
  return keys[value] ? t(keys[value]) : pretty(value);
}
function paymentMethodLabel(value: string, t: (key: LocaleMessageKey) => string) {
  const keys: Record<string, LocaleMessageKey> = {
    bank_transfer: "payment.bank", easypaisa: "payment.easypaisa", jazzcash: "payment.jazzcash",
    cash_on_arrival: "payment.cash", stripe: "payment.stripe",
  };
  return keys[value] ? t(keys[value]) : pretty(value);
}

function MyBookingsContent() {
  const { status: authStatus } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useLocale();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const stripeReturn = searchParams.get("payment");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [filter, setFilter] = useState("all");

  const loadBookings = useCallback(async (nextPage: number) => {
    try {
      const response = await fetch(`/api/my-bookings?page=${nextPage}&limit=20`, { cache: "no-store" });
      const body = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(body.error?.message || "Unable to load your bookings.");
      setBookings(Array.isArray(body.data) ? body.data : []);
      setPages(Math.max(1, body.pagination?.pages ?? 1));
      setPage(nextPage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your bookings.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/login?callbackUrl=/my-bookings");
      return;
    }
    if (authStatus !== "authenticated") return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/my-bookings?page=1&limit=20", { cache: "no-store" });
        const body = await response.json() as ApiResponse;
        if (!response.ok) throw new Error(body.error?.message || "Unable to load your bookings.");
        if (active) {
          setBookings(Array.isArray(body.data) ? body.data : []);
          setPages(Math.max(1, body.pagination?.pages ?? 1));
          setPage(1);
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load your bookings.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [authStatus, router]);

  const cancelBooking = async (booking: Booking) => {
    if (!booking.tenant || !booking.property) return;
    if (!window.confirm(t("myBookings.confirmCancel"))) return;
    setBusyId(booking._id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/my-bookings/${encodeURIComponent(booking._id)}/requests`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "booking_change", title: "Cancellation request", description: "Guest requested cancellation. Please review cancellation eligibility and any payment/refund implications.", requestedChanges: { kind: "cancellation", reason: "Requested from My Bookings." } }) }
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "This booking cannot be cancelled online.");
      setNotice(t("myBookings.cancellationRequestedNotice"));
      await loadBookings(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to cancel booking.");
    } finally {
      setBusyId("");
    }
  };

  const stripeReturnNotice = stripeReturn === "processing"
    ? "Stripe returned you from Checkout. Payment confirmation is being verified by the secure webhook; refresh this page to see the confirmed status."
    : stripeReturn === "cancelled" ? "Checkout was cancelled. No card payment was confirmed." : "";
  const visible = bookings.filter((booking) => filter === "all" || (filter === "payment" ? ["unpaid", "pending", "partially_paid", "failed", "partially_refunded"].includes(booking.paymentStatus) : booking.status === filter));

  if (authStatus === "loading" || loading) {
    return <main className="min-h-screen bg-slate-50 px-4 py-20 text-center text-slate-600">{t("myBookings.loading")}</main>;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-teal-50/30 px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">{t("myBookings.eyebrow")}</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-950 sm:text-4xl">{t("myBookings.title")}</h1>
            <p className="mt-2 text-sm text-slate-600">{t("myBookings.description")}</p>
          </div>
          <div className="flex flex-wrap gap-2"><a href="/api/account/export" className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">{locale === "ur" ? "میرا ڈیٹا برآمد کریں" : "Export my data"}</a><button onClick={() => { setRefreshing(true); void loadBookings(page).finally(() => setRefreshing(false)); }} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> {t("myBookings.refresh")}
          </button></div>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
        {(notice || stripeReturnNotice) && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice || stripeReturnNotice}</div>}

        <div className="flex flex-wrap items-center gap-2">
          {[["all", t("myBookings.all")], ["pending", t("myBookings.pending")], ["confirmed", t("myBookings.confirmed")], ["cancelled", t("myBookings.cancelled")], ["payment", t("myBookings.paymentAttention")]].map(([value, label]) => (
            <button key={value} onClick={() => setFilter(value)} className={`rounded-full px-4 py-2 text-sm font-medium capitalize ${filter === value ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>{label}</button>
          ))}
        </div>

        {visible.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
            <CalendarDays className="mx-auto mb-3 text-teal-600" size={36} />
            <h2 className="text-lg font-semibold text-slate-900">{bookings.length ? t("myBookings.noMatch") : t("myBookings.emptyTitle")}</h2>
            <p className="mt-2 text-sm text-slate-600">{bookings.length ? t("myBookings.tryFilter") : t("myBookings.emptyBody")}</p>
          </section>
        ) : (
          <div className="space-y-4">
            {visible.map((booking) => {
              const canCancel = Boolean(booking.tenant && booking.property && ["pending", "confirmed"].includes(booking.status));
              return (
                <article key={booking._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row">
                    <div className="min-w-0">
                      <h2 className="text-xl font-bold text-slate-950">{booking.roomName}</h2>
                      <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><MapPin size={15} />{booking.property?.name ?? t("myBookings.legacyProperty")} · {booking.tenant?.name ?? t("myBookings.legacyAccount")}</p>
                      <p className="mt-3 flex items-center gap-2 text-sm text-slate-600"><CalendarDays size={16} />{new Date(booking.checkIn).toLocaleDateString(locale === "ur" ? "ur-PK" : "en-US")} – {new Date(booking.checkOut).toLocaleDateString(locale === "ur" ? "ur-PK" : "en-US")}</p>
                      <p className="mt-1 text-sm text-slate-600">{booking.guests} {booking.guests === 1 ? t("myBookings.adult") : t("myBookings.adults")}{booking.children ? ` · ${booking.children} ${t("myBookings.children")}` : ""}</p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-2xl font-bold text-teal-800">{money(booking.totalPrice, booking.currency, locale)}</p>
                      <p className="mt-1 text-xs text-slate-500">{t("myBookings.total")} · {booking.currency}</p>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${statusTone[booking.status] ?? "bg-slate-100 text-slate-700"}`}>{t("myBookings.bookingStatus")}: {statusLabel(booking.status, t)}</span>
                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${statusTone[booking.paymentStatus] ?? "bg-slate-100 text-slate-700"}`}>{t("myBookings.paymentStatus")}: {statusLabel(booking.paymentStatus, t)}</span>
                  </div>
                  {booking.payments.length > 0 && <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                    <p className="text-sm font-semibold text-slate-800">{t("myBookings.paymentAttempts")}</p>
                    {booking.payments.map((payment) => <div key={payment._id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600"><span className="inline-flex items-center gap-2"><CreditCard size={15} />{paymentMethodLabel(payment.method, t)} · {money(payment.amount, payment.currency, locale)}</span><span className="capitalize">{statusLabel(payment.status, t)}</span></div>)}
                  </div>}
                  {booking.specialRequests && <p className="mt-3 text-sm text-slate-600">{t("myBookings.specialRequests")}: {booking.specialRequests}</p>}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Clock3 size={14} />{t("myBookings.booked")} {new Date(booking.createdAt).toLocaleDateString(locale === "ur" ? "ur-PK" : "en-US")}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={"/my-bookings/" + encodeURIComponent(booking._id) + "/passport"} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-muted)]">View Stay Passport</a>{booking.tenant && booking.property ? <a href={"/my-preferences/" + encodeURIComponent(booking.tenant.slug) + "/" + encodeURIComponent(booking.property.slug)} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-muted)]">Stay preferences & consent</a> : null}
                      {canCancel && <button onClick={() => void cancelBooking(booking)} disabled={busyId === booking._id} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50"><XCircle size={15} />{busyId === booking._id ? t("myBookings.cancelling") : t("myBookings.cancel")}</button>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {pages > 1 && <nav aria-label="Booking pages" className="flex items-center justify-center gap-3 pt-2"><button disabled={page <= 1 || refreshing} onClick={() => { setRefreshing(true); void loadBookings(page - 1).finally(() => setRefreshing(false)); }} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm disabled:opacity-40">{t("myBookings.previous")}</button><span className="text-sm text-slate-600">{t("myBookings.page")} {page} / {pages}</span><button disabled={page >= pages || refreshing} onClick={() => { setRefreshing(true); void loadBookings(page + 1).finally(() => setRefreshing(false)); }} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm disabled:opacity-40">{t("myBookings.next")}</button></nav>}
      </div>
    </main>
  );
}

export default function MyBookingsPage() {
  const { t } = useLocale();
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-50 px-4 py-20 text-center text-slate-600">{t("myBookings.loading")}</main>}>
      <MyBookingsContent />
    </Suspense>
  );
}
