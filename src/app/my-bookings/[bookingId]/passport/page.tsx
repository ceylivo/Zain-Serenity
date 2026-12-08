import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import PropertyGuide from "@/models/PropertyGuide";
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

  const guideAccess = ["confirmed", "checked_in"].includes(booking.status);
  const [tenant, property, room, guide] = await Promise.all([
    booking.tenantId ? Tenant.findById(booking.tenantId).select("name slug").lean() : null,
    booking.propertyId
      ? Property.findOne({ _id: booking.propertyId, tenantId: booking.tenantId }).select("name slug address timezone locale checkInTime checkOutTime currency").lean()
      : null,
    booking.roomTypeId && booking.propertyId && booking.tenantId
      ? RoomType.findOne({ _id: booking.roomTypeId, propertyId: booking.propertyId, tenantId: booking.tenantId }).select("name").lean()
      : null,
    guideAccess && booking.tenantId && booking.propertyId
      ? PropertyGuide.findOne({ tenantId: booking.tenantId, propertyId: booking.propertyId }).select("wifi arrivalInstructions houseRules checkoutInstructions emergencyContact facilities localRecommendations").lean()
      : Promise.resolve(null),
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
            {confirmed && <a href={"/api/my-bookings/" + encodeURIComponent(booking._id.toString()) + "/offline-passport"} download className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-muted)]">{locale === "ur" ? "آف لائن کاپی محفوظ کریں" : "Save offline copy"}</a>}
          </div>
          {confirmed && <p className="mt-3 text-xs text-[var(--muted)]">{locale === "ur" ? "اس ڈاؤن لوڈ میں بکنگ کی بنیادی معلومات شامل ہیں؛ وائی فائی اور دیگر نجی معلومات شامل نہیں۔" : "The offline copy contains essential booking details only; private Wi-Fi and property-guide credentials are excluded."}</p>}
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

          {guideAccess && guide && <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-5">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-strong)]">{locale === "ur" ? "آپ کے قیام کی رہنمائی" : "Your stay guide"}</p><h2 className="mt-1 text-xl font-semibold text-[var(--foreground)]">{locale === "ur" ? "پراپرٹی کی ضروری معلومات" : "Property essentials"}</h2></div>
            {(guide.wifi?.networkName || guide.wifi?.password) && <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><h3 className="font-semibold">{locale === "ur" ? "وائی فائی" : "Wi-Fi"}</h3><p className="mt-2 text-sm text-[var(--muted)]">{locale === "ur" ? "نیٹ ورک" : "Network"}: <strong className="text-[var(--foreground)]">{guide.wifi.networkName}</strong></p><p className="text-sm text-[var(--muted)]">{locale === "ur" ? "پاس ورڈ" : "Password"}: <code className="rounded bg-[var(--surface-muted)] px-2 py-1 text-[var(--foreground)]">{guide.wifi.password}</code></p>{guide.wifi.instructions && <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{guide.wifi.instructions}</p>}</div>}
            {guide.arrivalInstructions && <div><h3 className="font-semibold">{locale === "ur" ? "آمد کی ہدایات" : "Arrival instructions"}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{guide.arrivalInstructions}</p></div>}
            {guide.houseRules && <div><h3 className="font-semibold">{locale === "ur" ? "گھر کے اصول" : "House rules"}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{guide.houseRules}</p></div>}
            {guide.checkoutInstructions && <div><h3 className="font-semibold">{locale === "ur" ? "روانگی کی ہدایات" : "Checkout instructions"}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{guide.checkoutInstructions}</p></div>}
            {(guide.emergencyContact?.label || guide.emergencyContact?.phone) && <div><h3 className="font-semibold">{locale === "ur" ? "ضروری رابطہ" : "Emergency contact"}</h3><p className="mt-1 text-sm text-[var(--muted)]">{guide.emergencyContact.label} {guide.emergencyContact.phone}</p></div>}
            {!!guide.facilities?.length && <div><h3 className="font-semibold">{locale === "ur" ? "سہولیات کے اوقات" : "Facilities and hours"}</h3><ul className="mt-2 space-y-2">{guide.facilities.map((item,index)=><li key={index} className="rounded-xl bg-[var(--surface)] p-3"><p className="font-medium text-[var(--foreground)]">{item.name}{item.hours ? " · "+item.hours : ""}</p>{item.details && <p className="mt-1 text-sm text-[var(--muted)]">{item.details}</p>}</li>)}</ul></div>}
            {!!guide.localRecommendations?.length && <div><h3 className="font-semibold">{locale === "ur" ? "قریبی مقامات کی تجاویز" : "Local recommendations"}</h3><div className="mt-2 grid gap-2 sm:grid-cols-2">{guide.localRecommendations.map((item,index)=><article key={index} className="rounded-xl bg-[var(--surface)] p-3"><p className="font-medium text-[var(--foreground)]">{item.name}</p><p className="text-xs text-[var(--accent-strong)]">{[item.category,item.location].filter(Boolean).join(" · ")}</p>{item.description && <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.description}</p>}</article>)}</div></div>}
          </section>}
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
