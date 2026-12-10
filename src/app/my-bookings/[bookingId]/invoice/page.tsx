import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import Payment from "@/models/Payment";
import Refund from "@/models/Refund";
import { toMinorUnits, fromMinorUnits } from "@/lib/money";
import InvoicePrintView from "@/components/InvoicePrintView";

export const metadata = { title: "Booking invoice | Zain Serenity", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type PageProps = { params: Promise<{ bookingId: string }> };

function money(value: number, currency: string, locale: "en" | "ur") {
  return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency }).format(value);
}
function date(value: Date, timezone: string, locale: "en" | "ur") {
  return new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", { dateStyle: "medium", timeZone: timezone }).format(value);
}

export default async function BookingInvoicePage({ params }: PageProps) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) redirect("/login?callbackUrl=/my-bookings");
  const { bookingId } = await params;
  if (!mongoose.isValidObjectId(bookingId)) notFound();
  await dbConnect();
  const booking = await Booking.findOne({ _id: new mongoose.Types.ObjectId(bookingId), userId: session.user.id }).lean();
  if (!booking) notFound();
  const [property, room, tenant, payments, refunds] = await Promise.all([
    booking.propertyId ? Property.findOne({ _id: booking.propertyId, tenantId: booking.tenantId }).select("name address timezone locale currency invoiceProfile").lean() : null,
    booking.roomTypeId && booking.propertyId && booking.tenantId ? RoomType.findOne({ _id: booking.roomTypeId, propertyId: booking.propertyId, tenantId: booking.tenantId }).select("name").lean() : null,
    booking.tenantId ? Tenant.findById(booking.tenantId).select("name").lean() : null,
    booking.tenantId && booking.propertyId ? Payment.find({ tenantId: booking.tenantId, propertyId: booking.propertyId, bookingId: booking._id }).select("method status amount currency reference createdAt").sort({ createdAt: 1 }).lean() : [],
    booking.tenantId && booking.propertyId ? Refund.find({ tenantId: booking.tenantId, propertyId: booking.propertyId, bookingId: booking._id, status: "completed" }).select("amount currency").lean() : [],
  ]);
  const currency = booking.currency || property?.currency || "PKR";
  const totalMinor = toMinorUnits(booking.pricing?.total ?? booking.totalPrice, currency);
  const grossPaidMinor = payments.filter(item => ["succeeded", "refunded"].includes(item.status) && item.currency === currency).reduce((sum, item) => sum + toMinorUnits(item.amount, currency), 0);
  const refundedMinor = refunds.filter(item => item.currency === currency).reduce((sum, item) => sum + toMinorUnits(item.amount, currency), 0);
  const paidNetMinor = Math.max(0, grossPaidMinor - refundedMinor);
  const locale = property?.locale === "ur" ? "ur" : "en";
  const timezone = property?.timezone || "UTC";
  const address = property?.address ? [property.address.line1, property.address.line2, property.address.city, property.address.region, property.address.postalCode, property.address.countryCode].filter(Boolean).join(", ") : "";
  const subtotal = fromMinorUnits(toMinorUnits(booking.pricing?.subtotal ?? booking.totalPrice, currency), currency);
  const discount = fromMinorUnits(toMinorUnits(booking.pricing?.discount ?? 0, currency), currency);
  const taxes = fromMinorUnits(toMinorUnits(booking.pricing?.taxes ?? 0, currency), currency);
  const data = {
    invoiceNumber: (property?.invoiceProfile?.invoicePrefix || "ZS") + "-" + booking._id.toString().slice(-10).toUpperCase(),
    bookingId: booking._id.toString(),
    bookingReference: booking._id.toString().slice(-8).toUpperCase(),
    issuedAtLabel: date(new Date(), timezone, locale),
    bookingStatus: booking.status,
    paymentStatus: booking.paymentStatus || "unpaid",
    property: { name: property?.name || tenant?.name || "Accommodation property", address, legalName: property?.invoiceProfile?.legalName || "", taxRegistrationLabel: property?.invoiceProfile?.taxRegistrationLabel || "", taxRegistrationNumber: property?.invoiceProfile?.taxRegistrationNumber || "", taxJurisdiction: property?.invoiceProfile?.taxJurisdiction || "" },
    invoiceFooterNote: property?.invoiceProfile?.footerNote || "",
    guest: { name: booking.guestContact?.name || session.user.name || "Guest", email: booking.guestContact?.email || session.user.email || "" },
    roomName: room?.name || "Accommodation",
    checkInLabel: date(booking.checkIn, timezone, locale),
    checkOutLabel: date(booking.checkOut, timezone, locale),
    nights: booking.pricing?.nights || Math.max(1, Math.round((booking.checkOut.getTime() - booking.checkIn.getTime()) / 86_400_000)),
    guests: booking.guests,
    children: booking.children || 0,
    currency,
    subtotalLabel: money(subtotal, currency, locale),
    discountLabel: discount > 0 ? money(discount, currency, locale) : "—",
    taxesLabel: taxes > 0 ? money(taxes, currency, locale) : "—",
    totalLabel: money(fromMinorUnits(totalMinor, currency), currency, locale),
    paidLabel: money(fromMinorUnits(paidNetMinor, currency), currency, locale),
    refundedLabel: money(fromMinorUnits(refundedMinor, currency), currency, locale),
    balanceLabel: money(fromMinorUnits(Math.max(0, totalMinor - paidNetMinor), currency), currency, locale),
    payments: payments.map(item => ({ method: item.method, status: item.status, amountLabel: money(item.amount, item.currency, locale), currency: item.currency, reference: item.reference || "", createdAtLabel: date(item.createdAt, timezone, locale) })),
  };
  return <InvoicePrintView data={data}/>;
}
