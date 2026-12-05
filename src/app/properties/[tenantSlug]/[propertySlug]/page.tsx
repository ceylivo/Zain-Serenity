import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft, ArrowRight, MapPin, ShieldCheck, Users } from "lucide-react";
import { resolvePublicProperty } from "@/lib/publicProperty";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import RatePlan from "@/models/RatePlan";
import PropertyReviews from "@/components/PropertyReviews";
import RoomImageGallery from "@/components/RoomImageGallery";
import PropertyLocationMap from "@/components/PropertyLocationMap";
import GuestPropertyMessaging from "@/components/GuestPropertyMessaging";
import SaveStayButton from "@/components/SaveStayButton";

type Props = { params: Promise<{ tenantSlug: string; propertySlug: string }> };

function money(value: number, currency: string, locale: "en" | "ur") {
  try { return new Intl.NumberFormat(locale === "ur" ? "ur-PK" : "en-US", { style: "currency", currency }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenantSlug, propertySlug } = await params;
  const resolved = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!resolved.ok) return { title: "Property unavailable", robots: { index: false, follow: false } };
  const property = await Property.findOne({ _id: resolved.propertyId, tenantId: resolved.tenantId, status: "active" })
    .select("name description address.city address.region address.countryCode")
    .lean();
  if (!property) return { title: "Property unavailable", robots: { index: false, follow: false } };
  const title = `${property.name} | Direct stays with Zain Serenity`;
  const description = (property.description || `Explore rooms and book a direct stay at ${property.name} in ${property.address.city}, ${property.address.countryCode}.`).slice(0, 160);
  const canonical = `/properties/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(propertySlug)}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: "website", title, description, url: canonical, siteName: "Zain Serenity" },
    twitter: { card: "summary", title, description },
    robots: { index: true, follow: true },
  };
}

export default async function PublicPropertyPage({ params }: Props) {
  const { tenantSlug, propertySlug } = await params;
  const resolved = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!resolved.ok) notFound();

  const [property, rooms, rates] = await Promise.all([
    Property.findOne({ _id: resolved.propertyId, tenantId: resolved.tenantId, status: "active" })
      .select("name description address.city address.region address.countryCode currency locale checkInTime checkOutTime timezone").lean(),
    RoomType.find({ tenantId: resolved.tenantId, propertyId: resolved.propertyId, status: "active" })
      .select("name slug description currency maxAdults maxChildren amenities images").sort({ name: 1 }).lean(),
    RatePlan.find({ tenantId: resolved.tenantId, propertyId: resolved.propertyId, isActive: true })
      .select("roomTypeId name currency nightlyRate taxRatePercent isRefundable minimumNights maximumNights").sort({ nightlyRate: 1 }).lean(),
  ]);
  if (!property) notFound();
  const rateByRoom = new Map<string, typeof rates>();
  for (const rate of rates) {
    const key = rate.roomTypeId.toString();
    rateByRoom.set(key, [...(rateByRoom.get(key) ?? []), rate]);
  }
  const currency = property.currency || resolved.currency;
  const preferredLocale = (await cookies()).get("zs-locale")?.value;
  const locale = preferredLocale === "ur" || (preferredLocale !== "en" && property.locale === "ur") ? "ur" : "en";
  const isUrdu = locale === "ur";
  const locationLabel = [property.address.city, property.address.region, property.address.countryCode].filter(Boolean).join(", ");

  return <main lang={isUrdu ? "ur" : "en"} dir={isUrdu ? "rtl" : "ltr"} className="min-h-screen bg-[var(--background)] px-3 py-6 text-[var(--foreground)] sm:px-6 sm:py-10 xl:px-10">
    <div className="mx-auto w-full max-w-[1760px] space-y-8">
      <Link href="/properties" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--accent-strong)]"><ArrowLeft size={16}/>{isUrdu ? "تمام پراپرٹیز" : "All properties"}</Link>
      <header className="overflow-hidden rounded-[2rem] bg-[#142b2a] p-7 text-white shadow-xl sm:p-12">
        <p className="text-xs font-bold uppercase tracking-[.22em] text-[#d8b77c]">{isUrdu ? "براہ راست قیام — " : "A direct stay with "}{tenantSlug}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{property.name}</h1>
        <p className="mt-4 flex items-center gap-2 text-sm text-white/75"><MapPin size={16}/>{property.address.city}{property.address.region ? `, ${property.address.region}` : ""} · {property.address.countryCode}</p>
        {property.description && <p className="mt-5 max-w-3xl text-sm leading-7 text-white/75 sm:text-base">{property.description}</p>}
        <div className="mt-7 flex flex-wrap gap-3 text-xs font-medium text-slate-200"><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{isUrdu ? "آمد" : "Check-in"} {property.checkInTime}</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{isUrdu ? "روانگی" : "Check-out"} {property.checkOutTime}</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{property.timezone}</span></div>
      </header>

      <section className="space-y-5">
        <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">{isUrdu ? "اپنے قیام کا انتخاب کریں" : "Stay your way"}</p><h2 className="mt-1 text-2xl font-bold text-[var(--foreground)]">{isUrdu ? "کمرے اور نرخ" : "Rooms and rates"}</h2><p className="mt-2 text-sm text-[var(--muted)]">{isUrdu ? "کمرہ منتخب کریں اور دستیاب نرخوں کا موازنہ کریں۔ بکنگ کے دوران آپ کی تاریخوں کی دستیابی چیک کی جائے گی۔" : "Choose a room and compare the available rate plans. Availability is checked for your dates during booking."}</p></div>
        {rooms.length ? <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
          {rooms.map((room) => {
            const plans = rateByRoom.get(room._id.toString()) ?? [];
            return <article key={room._id.toString()} className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
              <RoomImageGallery images={room.images ?? []} name={room.name} locale={locale}/>
              <div className="space-y-4 p-5"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-xl font-bold text-[var(--foreground)]">{room.name}</h3><span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--muted)]"><Users size={14}/>{isUrdu ? `زیادہ سے زیادہ ${room.maxAdults} بالغ` : `Up to ${room.maxAdults} adults`}</span></div>
                {room.description && <p className="text-sm leading-6 text-slate-600">{room.description}</p>}
                {!!room.amenities?.length && <div className="flex flex-wrap gap-2">{room.amenities.slice(0,10).map((amenity) => <span key={amenity} className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs text-[var(--foreground)]">{amenity}</span>)}</div>}
                <div className="space-y-2 border-t border-[var(--border)] pt-4">{plans.length ? plans.map((plan) => <div key={plan._id.toString()} className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-slate-900">{plan.name}</p><p className="mt-1 text-xs text-[var(--muted)]">{isUrdu ? (plan.isRefundable ? "قابلِ واپسی" : "ناقابلِ واپسی") : (plan.isRefundable ? "Refundable" : "Non-refundable")} · {plan.minimumNights}+ {isUrdu ? "راتیں" : "night(s)"}</p></div><p className="font-bold text-[var(--accent-strong)]">{money(plan.nightlyRate, plan.currency || currency, locale)}<span className="text-xs font-normal text-[var(--muted)]"> / {isUrdu ? "رات" : "night"}</span></p></div>) : <p className="text-sm text-amber-800">{isUrdu ? "آن لائن بکنگ کے لیے ابھی کوئی فعال نرخ دستیاب نہیں۔" : "No active rate plans are available for online booking yet."}</p>}</div>
                {plans.length ? <Link href={`/book/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(propertySlug)}`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--action-bg)] px-4 py-3 text-sm font-semibold text-[var(--action-fg)] hover:opacity-90">{isUrdu ? "تاریخیں چیک کریں اور بک کریں" : "Check dates and book"} <ArrowRight size={16}/></Link> : <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm text-[var(--muted)]">{isUrdu ? "اس کمرے کے لیے آن لائن بکنگ ابھی دستیاب نہیں۔" : "Online booking is not available for this room yet."}</p>}
              </div>
            </article>;
          })}
        </div> : <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">{isUrdu ? "اس پراپرٹی نے ابھی آن لائن بکنگ کے لیے کمرے شائع نہیں کیے۔" : "This property has not published any rooms for online booking yet."}</div>}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">{isUrdu ? "اس پراپرٹی کو اپنی محفوظ سفری فہرست میں شامل کریں۔" : "Keep this property in your travel shortlist."}</p><div className="flex items-center gap-2"><SaveStayButton tenantSlug={tenantSlug} propertySlug={propertySlug} locale={locale}/><Link href="/my-wishlist" className="text-xs font-semibold text-[var(--accent-strong)] hover:underline">{isUrdu ? "میری محفوظ رہائش" : "My saved stays"}</Link></div></div>
      <PropertyLocationMap name={property.name} address={locationLabel} locale={locale}/>
      <GuestPropertyMessaging tenantSlug={tenantSlug} propertySlug={propertySlug} locale={locale}/>
      <PropertyReviews tenantSlug={tenantSlug} propertySlug={propertySlug} locale={locale}/>
      <footer className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--muted)]"><ShieldCheck className="text-[var(--accent-strong)]" size={20}/><span>{isUrdu ? "براہ راست بکنگ · حتمی دستیابی اور قیمت کی محفوظ تصدیق بکنگ کے وقت ہوتی ہے۔" : "Direct reservation · {isUrdu ? "براہ راست ریزرویشن · بکنگ کے وقت دستیابی اور قیمت کی محفوظ تصدیق کی جاتی ہے۔" : "Direct reservation · Final inventory and pricing are verified securely when you book."}"}</span></footer>
    </div>
  </main>;
}
