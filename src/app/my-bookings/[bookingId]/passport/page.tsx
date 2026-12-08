import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import StayCompanionRequests from "@/components/StayCompanionRequests";

export const metadata = { title: "Stay Passport", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PageProps = { params: Promise<{ bookingId: string }> };

function dateLabel(value: Date, locale: "en" | "ur", timezone: string) {
  return new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", {
    dateStyle: "long",
    timeZone: timezone,
  }).format(value);
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function StayPassportPage({ params }: PageProps) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    redirect("/login?callbackUrl=/my-bookings");
  }

  const { bookingId } = await params;
  if (!mongoose.isValidObjectId(bookingId)) notFound();

  await dbConnect();
  const booking = await Booking.findOne({
    _id: new mongoose.Types.ObjectId(bookingId),
    userId: session.user.id,
  }).lean();
  if (!booking) notFound();

  const [tenant, property, room] = await Promise.all([
    booking.tenantId ? Tenant.findById(booking.tenantId).select("name slug").lean() : null,
    booking.propertyId
      ? Property.findOne({ _id: booking.propertyId, tenantId: booking.tenantId }).select("name slug address timezone locale checkInTime checkOutTime currency").lean()
      : null,
    booking.roomTypeId && booking.propertyId && booking.tenantId
      ? RoomType.findOne({ _id: booking.roomTypeId, propertyId: booking.propertyId, tenantId: booking.tenantId }).select("name").lean()
      : null,
  ]);

  const timezone = property?.timezone || "UTC";
  const locale = property?.locale === "ur" ? "ur" : "en";
  const confirmed = ["confirmed", "checked_in", "checked_out"].includes(booking.status);
  const address = property?.address;
  const addressLines = confirmed && address
    ? [address.line1, address.line2, address.city, address.region, address.postalCode, address.countryCode].filter(Boolean)
    : [address?.city, address?.region, address?.countryCode].filter(Boolean);

  return (
    <main className="min-h-screen bg-[var(--background)] px-4 py-10 sm:py-14">
      <article className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <header className="border-b border-[var(--border)] bg-[var(--surface-muted)] px-6 py-8 sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-strong)]">Zain Serenity · Guest travel document</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">Stay Passport</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">Your reservation details, arrival information and stay essentials in one place.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-semibold text-[var(--accent-strong)]">{statusLabel(booking.status)}</span>
            <span className="text-sm text-[var(--muted)]">Reference · {booking._id.toString().slice(-8).toUpperCase()}</span>
          </div>
        </header>

        <div className="grid gap-8 px-6 py-8 sm:px-10">
          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Your destination</p>
            <h2 className="mt-2 text-2xl font-semibold text-[var(--foreground)]">{property?.name || "Property details unavailable"}</h2>
            {tenant?.name && <p className="mt-1 text-sm text-[var(--muted)]">{tenant.name}</p>}
            {addressLines.length > 0
              ? <address className="mt-3 not-italic text-sm leading-6 text-[var(--muted)]">{addressLines.join(", ")}</address>
              : <p className="mt-3 text-sm text-[var(--muted)]">The property address has not been published.</p>}
            {!confirmed && <p className="mt-3 rounded-xl border border-amber-300/50 bg-amber-50 p-3 text-sm text-amber-900">The full street address will appear here after your reservation is confirmed.</p>}
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border)] p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Check-in</p>
              <p className="mt-2 text-xl font-semibold text-[var(--foreground)]">{dateLabel(new Date(booking.checkIn), locale, timezone)}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">{property?.checkInTime || "Time to be confirmed"} · {timezone}</p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Check-out</p>
              <p className="mt-2 text-xl font-semibold text-[var(--foreground)]">{dateLabel(new Date(booking.checkOut), locale, timezone)}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">{property?.checkOutTime || "Time to be confirmed"} · {timezone}</p>
            </div>
          </section>

          <section className="grid gap-5 border-y border-[var(--border)] py-6 sm:grid-cols-2">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Accommodation</p><p className="mt-2 font-medium text-[var(--foreground)]">{room?.name || "Room details unavailable"}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Guests</p><p className="mt-2 font-medium text-[var(--foreground)]">{booking.guests} adults{booking.children ? ` · ${booking.children} children` : ""}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Booking status</p><p className="mt-2 font-medium capitalize text-[var(--foreground)]">{statusLabel(booking.status)}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Payment status</p><p className="mt-2 font-medium capitalize text-[var(--foreground)]">{statusLabel(booking.paymentStatus || "unpaid")}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Booking total</p><p className="mt-2 font-medium text-[var(--foreground)]">{new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency: booking.currency || property?.currency || "PKR" }).format(booking.totalPrice)}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Booked on</p><p className="mt-2 font-medium text-[var(--foreground)]">{dateLabel(new Date(booking.createdAt), locale, timezone)}</p></div>
          </section>

          {booking.specialRequests && <section><h2 className="font-semibold text-[var(--foreground)]">Your special requests</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{booking.specialRequests}</p></section>}

          {booking.status !== "cancelled" && booking.status !== "no_show" && <StayCompanionRequests bookingId={booking._id.toString()} />}

          <section className="rounded-2xl bg-[var(--surface-muted)] p-5">
            <h2 className="font-semibold text-[var(--foreground)]">Before you travel</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--muted)]">
              <li>Keep this page available when you arrive and have your booking reference ready.</li>
              <li>Review the property&apos;s check-in time and contact the property if you need arrival assistance.</li>
              <li>Payment status is shown separately from reservation status. A submitted transfer receipt is not proof of settlement until verified.</li>
              <li>For changes or cancellation, return to My bookings and use the available reservation actions.</li>
            </ul>
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
            <a href="/my-bookings" className="text-sm font-semibold text-[var(--accent-strong)] hover:underline">← Back to my bookings</a>
            <div className="flex flex-wrap items-center gap-4"><a href={"/my-bookings/" + booking._id.toString() + "/invoice"} className="text-sm font-semibold text-[var(--accent-strong)] hover:underline">Print booking invoice</a><span className="text-xs text-[var(--muted)]">Times shown in {timezone}</span></div>
          </footer>
        </div>
      </article>
    </main>
  );
}
