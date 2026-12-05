import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarCheck2, Compass, ShieldCheck, Sparkles, WalletCards, Workflow } from "lucide-react";
import SearchBar from "@/components/SearchBar";
import FeaturedStays from "@/components/FeaturedStays";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Find your stay. Run your property.",
  description: "Discover independent guesthouses, boutique hotels and resorts. Book directly, or manage your hospitality business with Zain Serenity.",
  alternates: { canonical: "/" },
  openGraph: { title: "Zain Serenity | Find your stay. Run your property.", description: "Discover independent stays, book directly and manage hospitality operations in one connected platform.", url: "/", type: "website" },
};

const schema = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Zain Serenity", url: process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app", logo: (process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app") + "/brand/zain-serenity-mark.svg", description: "Direct accommodation discovery and hospitality operations software." },
    { "@type": "SoftwareApplication", name: "Zain Serenity", applicationCategory: "TravelApplication", operatingSystem: "Web", description: "Discover independent stays, book directly and manage accommodation operations." },
  ],
};

export default function HomePage() {
  return <div className="overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}/>
    <section className="relative isolate bg-[#10132a] text-white">
      <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_78%_0%,rgba(119,120,242,.32),transparent_40%),linear-gradient(120deg,#10132a_0%,#171a35_58%,#2c326b_100%)]"/>
      <div className="zs-enter mx-auto grid min-h-[720px] max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.08fr_.92fr] lg:py-24">
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#d7d8ff]"><Sparkles size={14}/> A more personal way to stay</p>
          <h1 className="mt-7 text-5xl font-semibold leading-[1.02] tracking-[-.055em] sm:text-6xl lg:text-[4.6rem]">Find your place.<br/><span className="font-serif-luxury font-normal italic text-[#b2b3ff]">Feel at home.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-8 text-white/72 sm:text-lg">Discover independent guesthouses, boutique hotels and resorts. Explore real room options, see published rates and book directly with the people who host you.</p>
          <div className="mt-8"><SearchBar/></div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-white/60"><span className="inline-flex items-center gap-2"><ShieldCheck size={14} className="text-[#b2b3ff]"/> Clear property details</span><span className="inline-flex items-center gap-2"><CalendarCheck2 size={14} className="text-[#b2b3ff]"/> Availability checked before booking</span></div>
          <div className="mt-8 flex flex-wrap items-center gap-4"><Link href="/properties" className="inline-flex items-center gap-2 text-sm font-semibold text-[#d7d8ff] transition hover:text-white">Explore all stays <ArrowRight size={16}/></Link><span className="h-4 w-px bg-white/20"/><Link href="/workspace/setup" className="inline-flex items-center gap-2 text-sm font-semibold text-white/75 transition hover:text-white">Own a property? Manage it free <ArrowUpRight size={15}/></Link></div>
        </div>
        <div className="zs-enter zs-enter-delay-1 zs-float relative mx-auto w-full max-w-[540px]">
          <div className="absolute -inset-8 rounded-[3rem] bg-[#7778f2]/15 blur-3xl"/>
          <div className="relative overflow-hidden rounded-[2.2rem] border border-white/15 bg-white/5 p-2 shadow-2xl shadow-black/40 backdrop-blur">
            <div className="relative h-[420px] overflow-hidden rounded-[1.7rem] sm:h-[510px]"><Image src="/images/location/aerial-beach.jpg" alt="Coastal destination with clear water and a quiet shoreline" fill priority sizes="(max-width:1024px) 100vw, 42vw" className="object-cover"/><div className="absolute inset-0 bg-gradient-to-t from-[#10132a]/90 via-[#10132a]/5 to-transparent"/>
              <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8"><span className="rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-white backdrop-blur">Stay a little closer</span><h2 className="mt-4 max-w-sm text-3xl font-semibold leading-tight tracking-tight text-white">Discover the places behind the destination.</h2><p className="mt-3 text-sm text-white/75">Independent stays. Direct connections. More thoughtful journeys.</p></div>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-white/15 bg-[#252b50]/95 px-4 py-3 text-white shadow-xl backdrop-blur sm:block"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#b2b3ff]">For hosts, too</p><p className="mt-1 text-sm font-semibold">Manage every reservation in one place.</p></div>
        </div>
      </div>
    </section>

    <FeaturedStays/>

    <section className="border-y border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:py-24">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">For the traveller</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">A clearer path from search to check-in.</h2><p className="mt-4 text-sm leading-7 text-[var(--muted)]">No endless browsing through disconnected messages. Start with a destination, inspect a property and its published room options, then continue to a date-specific reservation.</p><Link href="/properties" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">Start exploring <ArrowUpRight size={16}/></Link></div>
        <div className="grid gap-3 sm:grid-cols-2">{[{icon:Compass,title:"Discover independent stays",copy:"Search by property or destination and explore accommodation details."},{icon:WalletCards,title:"Understand the rate",copy:"Review published nightly prices, stay rules and payment methods before you reserve."},{icon:CalendarCheck2,title:"Check your dates",copy:"Select your stay and guest count; inventory is checked during the booking flow."},{icon:ShieldCheck,title:"Keep your booking close",copy:"Sign in to view your reservation and payment status in one place."}].map(item=><article key={item.title} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5"><item.icon className="text-[var(--accent-strong)]" size={21}/><h3 className="mt-4 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{item.copy}</p></article>)}</div>
      </div>
    </section>

    <section id="owners" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
      <div className="relative overflow-hidden rounded-[2rem] bg-[#171a35] p-7 text-white sm:p-10 lg:p-14"><div className="absolute -right-16 -top-24 h-80 w-80 rounded-full border border-white/10"/><div className="absolute -right-3 -top-12 h-56 w-56 rounded-full border border-white/10"/>
        <div className="relative grid gap-10 lg:grid-cols-[1fr_.8fr] lg:items-center"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#b2b3ff]">For guesthouse, hotel and resort owners</p><h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Your property can benefit even before the first online booking.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-white/70">Use Zain Serenity as your day-to-day property management workspace. Record walk-ins, phone calls, WhatsApp enquiries and bookings from other channels. Keep room inventory, guest details, arrivals, housekeeping and payment records together.</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/workspace/setup" className="inline-flex items-center gap-2 rounded-xl bg-[#b2b3ff] px-5 py-3 text-sm font-bold text-[#171a35] transition hover:-translate-y-0.5 hover:bg-white">Create your free workspace <ArrowRight size={16}/></Link><Link href="/about#owners" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">How owner tools work</Link></div><p className="mt-4 text-xs text-white/50">Core owner workspace currently has no subscription fee. Property payment processing and third-party services may have their own costs.</p></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border border-white/10 bg-white/5 p-5"><CalendarCheck2 className="text-[#b2b3ff]" size={22}/><h3 className="mt-4 font-semibold">Every booking source</h3><p className="mt-2 text-sm leading-6 text-white/65">One calendar for direct, walk-in, phone and WhatsApp reservations.</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-5"><Workflow className="text-[#b2b3ff]" size={22}/><h3 className="mt-4 font-semibold">Daily operations</h3><p className="mt-2 text-sm leading-6 text-white/65">Rooms, arrivals, housekeeping and maintenance in one workspace.</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-5"><WalletCards className="text-[#b2b3ff]" size={22}/><h3 className="mt-4 font-semibold">Payment visibility</h3><p className="mt-2 text-sm leading-6 text-white/65">Track payment status, submitted receipts and staff collection records.</p></div><div className="rounded-2xl border border-white/10 bg-white/5 p-5"><ShieldCheck className="text-[#b2b3ff]" size={22}/><h3 className="mt-4 font-semibold">Your business data</h3><p className="mt-2 text-sm leading-6 text-white/65">Property-scoped access and team roles help keep operations organized.</p></div></div>
        </div>
      </div>
    </section>
  </div>;
}