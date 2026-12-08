import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ bookingId: string }> };

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}
function formatDate(value: Date, locale: "en" | "ur", timezone: string): string {
  try { return new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", { dateStyle: "full", timeZone: timezone }).format(value); }
  catch { return value.toISOString().slice(0, 10); }
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Authentication required." } }, { status: 401 });
  }
  const { bookingId } = await context.params;
  if (!mongoose.isValidObjectId(bookingId)) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });

  await dbConnect();
  const booking = await Booking.findOne({ _id: new mongoose.Types.ObjectId(bookingId), userId: session.user.id })
    .select("tenantId propertyId roomTypeId checkIn checkOut guests children status").lean();
  if (!booking || !booking.tenantId || !booking.propertyId) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });
  if (!["confirmed", "checked_in", "checked_out"].includes(booking.status)) {
    return NextResponse.json({ error: { code: "BOOKING_NOT_CONFIRMED", message: "An offline passport is available after the property confirms your booking." } }, { status: 409 });
  }

  const [property, room] = await Promise.all([
    Property.findOne({ _id: booking.propertyId, tenantId: booking.tenantId }).select("name address timezone locale checkInTime checkOutTime").lean(),
    booking.roomTypeId ? RoomType.findOne({ _id: booking.roomTypeId, tenantId: booking.tenantId, propertyId: booking.propertyId }).select("name").lean() : null,
  ]);
  if (!property) return NextResponse.json({ error: { code: "PROPERTY_NOT_FOUND", message: "Property details are unavailable." } }, { status: 404 });

  const locale = property.locale === "ur" ? "ur" : "en";
  const timezone = property.timezone || "UTC";
  const address = property.address;
  const addressLine = [address?.line1, address?.line2, address?.city, address?.region, address?.postalCode, address?.countryCode].filter(Boolean).join(", ");
  const reference = booking._id.toString().slice(-8).toUpperCase();
  const title = locale === "ur" ? "آف لائن اسٹے پاسپورٹ" : "Offline Stay Passport";
  const reminder = locale === "ur"
    ? "یہ آپ کی ڈاؤن لوڈ کی گئی کاپی ہے۔ بکنگ کی تازہ ترین حالت اور کسی بھی تبدیلی کی تصدیق آن لائن کریں۔"
    : "This is a downloaded snapshot. Reconnect to confirm the latest booking status and any changes before travelling.";
  const html = [
    "<!doctype html>",
    '<html lang="' + locale + '" dir="' + (locale === "ur" ? "rtl" : "ltr") + '"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + escapeHtml(title) + " · " + escapeHtml(reference) + "</title>",
    "<style>:root{color-scheme:light;font-family:Arial,Helvetica,sans-serif}*{box-sizing:border-box}body{margin:0;padding:32px 16px;background:#f6f7fb;color:#20233a}.sheet{max-width:720px;margin:0 auto;background:#fff;border:1px solid #e5e7ef;border-radius:24px;padding:32px;box-shadow:0 12px 36px #1c23500d}.brand{color:#5b5ce2;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.eyebrow{margin-top:28px;color:#69708b;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}.title{margin:8px 0 4px;font-size:32px;line-height:1.2}.ref{color:#5b5ce2;font-weight:700}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:24px}.item{border:1px solid #e7e8f0;border-radius:16px;padding:16px;min-width:0}.label{color:#777d94;font-size:11px;font-weight:700;text-transform:uppercase}.value{margin-top:7px;font-size:17px;font-weight:700;overflow-wrap:anywhere}.address{margin-top:8px;color:#555c76;line-height:1.6}.notice{margin-top:24px;padding:14px 16px;border-radius:14px;background:#f0efff;color:#4647c8;font-size:13px;line-height:1.6}.footer{margin-top:24px;color:#888da1;font-size:11px}@media(max-width:520px){body{padding:12px}.sheet{padding:22px}.grid{grid-template-columns:1fr}.title{font-size:26px}}@media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border:0}}</style>",
    "</head><body><main class='sheet'>",
    "<p class='brand'>Zain Serenity · Guest travel document</p>",
    "<p class='eyebrow'>" + (locale === "ur" ? "آپ کی بکنگ" : "Your reservation") + "</p>",
    "<h1 class='title'>" + escapeHtml(title) + "</h1><p class='ref'>" + escapeHtml(reference) + "</p>",
    "<h2>" + escapeHtml(property.name) + "</h2><p class='address'>" + escapeHtml(addressLine) + "</p>",
    "<section class='grid'>",
    "<div class='item'><p class='label'>" + (locale === "ur" ? "آمد" : "Check-in") + "</p><p class='value'>" + escapeHtml(formatDate(new Date(booking.checkIn), locale, timezone)) + "</p><p>" + escapeHtml(property.checkInTime || "—") + " · " + escapeHtml(timezone) + "</p></div>",
    "<div class='item'><p class='label'>" + (locale === "ur" ? "روانگی" : "Check-out") + "</p><p class='value'>" + escapeHtml(formatDate(new Date(booking.checkOut), locale, timezone)) + "</p><p>" + escapeHtml(property.checkOutTime || "—") + " · " + escapeHtml(timezone) + "</p></div>",
    "<div class='item'><p class='label'>" + (locale === "ur" ? "کمرے کی قسم" : "Accommodation") + "</p><p class='value'>" + escapeHtml(room?.name || "—") + "</p></div>",
    "<div class='item'><p class='label'>" + (locale === "ur" ? "مہمان" : "Guests") + "</p><p class='value'>" + escapeHtml(booking.guests) + " " + (locale === "ur" ? "بالغ" : "adults") + " · " + escapeHtml(booking.children || 0) + " " + (locale === "ur" ? "بچے" : "children") + "</p></div>",
    "<div class='item'><p class='label'>" + (locale === "ur" ? "حالت" : "Booking status") + "</p><p class='value'>" + escapeHtml(booking.status.replaceAll("_", " ")) + "</p></div>",
    "</section><p class='notice'>" + escapeHtml(reminder) + "</p><p class='footer'>Zain Serenity · " + escapeHtml(reference) + " · " + escapeHtml(timezone) + "</p>",
    "</main></body></html>",
  ].join("\n");

  return new Response(html, { status: 200, headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Disposition": "attachment; filename=\"zain-serenity-passport-" + reference + ".html\"",
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  } });
}
