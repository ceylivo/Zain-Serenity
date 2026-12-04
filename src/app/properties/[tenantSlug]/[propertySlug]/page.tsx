import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BedDouble, MapPin, ShieldCheck, Users } from "lucide-react";
import { resolvePublicProperty } from "@/lib/publicProperty";
import Property from "@/models/Property";
import RoomType from "@/models/RoomType";
import RatePlan from "@/models/RatePlan";
import PropertyReviews from "@/components/PropertyReviews";

type Props = { params: Promise<{ tenantSlug: string; propertySlug: string }> };

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value); }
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

  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e6e7ff_0%,_#f6f7fb_42%,_#f6f7fb_100%)] px-4 py-10 sm:py-14">
    <div className="mx-auto max-w-6xl space-y-8">
      <Link href="/properties" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-800"><ArrowLeft size={16}/>All properties</Link>
      <header className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#11152e] via-[#292e58] to-[#3436a8] p-7 text-white shadow-xl sm:p-12">
        <p className="text-xs font-bold uppercase tracking-[.22em] text-teal-300">A direct stay with {tenantSlug}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{property.name}</h1>
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-300"><MapPin size={16}/>{property.address.city}{property.address.region ? `, ${property.address.region}` : ""} · {property.address.countryCode}</p>
        {property.description && <p className="mt-5 max-w-3xl text-sm leading-7 text-slate-300 sm:text-base">{property.description}</p>}
        <div className="mt-7 flex flex-wrap gap-3 text-xs font-medium text-slate-200"><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">Check-in {property.checkInTime}</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">Check-out {property.checkOutTime}</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{property.timezone}</span></div>
      </header>

      <section className="space-y-5">
        <div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Stay your way</p><h2 className="mt-1 text-2xl font-bold text-slate-950">Rooms and rates</h2><p className="mt-2 text-sm text-slate-500">Choose a room and compare the available rate plans. Availability is checked for your dates during booking.</p></div>
        {rooms.length ? <div className="grid gap-5 md:grid-cols-2">
          {rooms.map((room) => {
            const plans = rateByRoom.get(room._id.toString()) ?? [];
            return <article key={room._id.toString()} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              {room.images?.[0] ? <Image unoptimized src={room.images[0]} alt={room.name} width={1200} height={560} sizes="(max-width: 768px) 100vw, 50vw" className="h-56 w-full object-cover"/> : <div className="flex h-44 items-center justify-center bg-gradient-to-br from-[#11152e] to-[#4647c8] text-teal-100"><BedDouble size={42} strokeWidth={1.2}/></div>}
              <div className="space-y-4 p-5"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-xl font-bold text-slate-950">{room.name}</h3><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600"><Users size={14}/>Up to {room.maxAdults} adults</span></div>
                {room.description && <p className="text-sm leading-6 text-slate-600">{room.description}</p>}
                {!!room.amenities?.length && <div className="flex flex-wrap gap-2">{room.amenities.slice(0,10).map((amenity) => <span key={amenity} className="rounded-full bg-teal-50 px-2.5 py-1 text-xs text-teal-900">{amenity}</span>)}</div>}
                <div className="space-y-2 border-t border-slate-100 pt-4">{plans.length ? plans.map((plan) => <div key={plan._id.toString()} className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-slate-900">{plan.name}</p><p className="mt-1 text-xs text-slate-500">{plan.isRefundable ? "Refundable" : "Non-refundable"} · {plan.minimumNights}+ night(s)</p></div><p className="font-bold text-teal-800">{money(plan.nightlyRate, plan.currency || currency)}<span className="text-xs font-normal text-slate-500"> / night</span></p></div>) : <p className="text-sm text-amber-800">No active rate plans are available for online booking yet.</p>}</div>
                {plans.length ? <Link href={`/book/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(propertySlug)}`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900">Check dates and book <ArrowRight size={16}/></Link> : <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm text-slate-500">Online booking is not available for this room yet.</p>}
              </div>
            </article>;
          })}
        </div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">This property has not published any rooms for online booking yet.</div>}
      </section>
      <PropertyReviews tenantSlug={tenantSlug} propertySlug={propertySlug}/>
      <footer className="flex flex-wrap items-center gap-3 rounded-2xl border border-teal-100 bg-white p-5 text-sm text-slate-600"><ShieldCheck className="text-teal-700" size={20}/><span>Direct reservation · Final inventory and pricing are verified securely when you book.</span></footer>
    </div>
  </main>;
}
