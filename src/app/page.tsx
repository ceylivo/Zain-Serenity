import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Boxes, CalendarCheck2, ChartNoAxesCombined, Check, Compass, CreditCard, ShieldCheck, Sparkles, Users, Workflow } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Hospitality, beautifully managed",
  description: "A connected hospitality platform for property discovery, direct reservations and multi-property operations.",
  alternates: { canonical: "/" },
  openGraph: { title: "Zain Serenity | Hospitality, beautifully managed", description: "Discover stays and run hospitality operations through one connected platform.", url: "/", type: "website" },
};

const homeSchema = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Zain Serenity", url: process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app", logo: (process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app") + "/brand/zain-serenity-mark.svg", description: "A connected hospitality platform for property discovery, direct reservations and hotel operations." },
    { "@type": "SoftwareApplication", name: "Zain Serenity", applicationCategory: "BusinessApplication", operatingSystem: "Web", description: "Hospitality property discovery, reservations and multi-property operations software." },
  ],
};

const capabilities = [
  { icon: CalendarCheck2, title: "Reservations that stay in sync", copy: "Manage enquiries, confirmed bookings, arrivals and departures with one reliable reservation record." },
  { icon: Boxes, title: "Inventory with control", copy: "Keep room types, physical rooms, rate plans and nightly availability connected." },
  { icon: Users, title: "A team with clear ownership", copy: "Invite staff, assign property access and give each role the permissions it needs." },
  { icon: CreditCard, title: "Payments you can reconcile", copy: "Track manual payments, receipts, collections, refunds and settlement evidence." },
  { icon: Workflow, title: "Operations beyond the front desk", copy: "Coordinate housekeeping, maintenance and room readiness around each guest stay." },
  { icon: ChartNoAxesCombined, title: "A clearer view of performance", copy: "Bring daily arrivals, occupancy, outstanding tasks and payment activity into one workspace." },
];

export default function HomePage() {
  return <div className="overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(homeSchema) }} />
    <section className="relative isolate">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_5%,rgba(119,120,242,.24),transparent_35%),linear-gradient(135deg,#11152e_0%,#171a35_55%,#292e58_100%)]"/>
      <div className="absolute right-[-8rem] top-20 -z-10 h-[28rem] w-[28rem] rounded-full border border-white/10"/>
      <div className="absolute right-[-2rem] top-44 -z-10 h-[16rem] w-[16rem] rounded-full border border-white/10"/>
      <div className="mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-5 py-24 text-white sm:px-8 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold tracking-wide text-[#b8b9ff]"><Sparkles size={14}/> THE HOSPITALITY OPERATING PLATFORM</div>
          <h1 className="mt-7 text-5xl font-semibold leading-[1.06] tracking-[-.045em] sm:text-6xl lg:text-7xl">Every stay.<br/><span className="font-serif-luxury font-normal italic text-[#b8b9ff]">Beautifully managed.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-white/72 sm:text-lg">A connected platform for hospitality teams to showcase properties, welcome guests and run day-to-day operations with confidence.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/properties" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#8586f6] px-7 py-4 text-sm font-bold text-[#10132a] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#a5a6ff]">Explore stays <ArrowRight size={17}/></Link>
            <Link href="/register?callbackUrl=/workspace/setup" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-7 py-4 text-sm font-semibold text-white transition hover:bg-white/10">Manage your property</Link>
          </div>
          <div className="mt-12 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-white/65"><span className="inline-flex items-center gap-2"><Check size={14} className="text-[#b8b9ff]"/> Multi-property ready</span><span className="inline-flex items-center gap-2"><Check size={14} className="text-[#b8b9ff]"/> Role-based access</span><span className="inline-flex items-center gap-2"><Check size={14} className="text-[#b8b9ff]"/> Connected operations</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-[510px]">
          <div className="absolute -inset-8 rounded-[3rem] bg-[#7778f2]/10 blur-3xl"/>
          <div className="relative rounded-[2rem] border border-white/15 bg-[var(--surface)] p-3 text-[var(--foreground)] shadow-2xl shadow-black/30">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#5b5ce2]"/><span className="text-xs font-bold tracking-wide">SERENITY WORKSPACE</span></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold text-emerald-700">ILLUSTRATIVE PREVIEW</span></div>
            <div className="p-4 sm:p-5"><p className="text-xs text-slate-500">Good morning</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Your property, in focus.</h2><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-white p-4"><p className="text-xs text-slate-500">Today’s arrivals</p><p className="mt-2 text-3xl font-semibold">—</p><p className="mt-1 text-[10px] text-emerald-700">Connected reservations</p></div><div className="rounded-2xl bg-white p-4"><p className="text-xs text-slate-500">Room readiness</p><p className="mt-2 text-3xl font-semibold">—</p><p className="mt-1 text-[10px] text-slate-500">Property inventory</p></div></div>
              <div className="mt-3 rounded-2xl bg-white p-4"><div className="flex items-center justify-between"><span className="text-sm font-semibold">Operations pulse</span><span className="text-[10px] text-slate-400">TODAY</span></div>{[{label:"Guest arrivals",width:"78%",value:"8"},{label:"Housekeeping",width:"56%",value:"5"},{label:"Maintenance",width:"22%",value:"2"}].map(item=><div key={item.label} className="mt-4"><div className="flex justify-between text-xs"><span className="text-slate-600">{item.label}</span><strong>{item.value}</strong></div><div className="mt-2 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-[#5b5ce2]" style={{width:item.width}}/></div></div>)}</div>
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#171a35] p-4 text-white"><div><p className="text-xs text-white/60">One connected workspace</p><p className="mt-1 text-sm font-semibold">Stay ahead of every detail</p></div><ShieldCheck className="text-[#b8b9ff]" size={28}/></div>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-7 hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl sm:flex"><span className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><CalendarCheck2 size={18}/></span><span><strong className="block text-xs text-slate-900">Guest journey connected</strong><span className="text-[10px] text-slate-500">From booking to checkout</span></span></div>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-2xl text-center"><p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--accent-strong)]">One connected ecosystem</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">The details behind an exceptional stay.</h2><p className="mt-5 text-base leading-7 text-[var(--muted)]">Bring guest-facing discovery and the work happening behind the scenes into one dependable system.</p></div>
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{capabilities.map(({icon:Icon,title,copy},index)=><article key={title} className="group rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 transition hover:-translate-y-1 hover:border-[var(--accent)]/60 hover:shadow-xl hover:shadow-black/5"><span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--accent-strong)]"><Icon size={22}/></span><p className="mt-7 text-xs font-semibold tracking-[.15em] text-[var(--muted)]">0{index+1}</p><h3 className="mt-2 text-lg font-semibold">{title}</h3><p className="mt-3 text-sm leading-7 text-[var(--muted)]">{copy}</p></article>)}</div>
    </section>
    <section className="border-y border-[var(--border)] bg-[var(--surface-muted)]"><div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:py-20"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--accent-strong)]">Start with the right experience</p><h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Discover a place to stay — or build a better way to host.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--muted)]">Guests can browse published properties and book directly. Hospitality teams can create an organization, configure a property and invite their staff.</p></div><div className="flex flex-col gap-3 sm:flex-row lg:flex-col"><Link href="/properties" className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand-strong)] px-6 py-3.5 text-sm font-semibold text-white">Browse properties <Compass size={16}/></Link><Link href="/workspace/setup" className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-semibold">Create workspace <ArrowRight size={16}/></Link></div></div></section>
    <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8"><div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#171a35] p-8 text-white sm:p-10"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#b8b9ff]">Ready when you are</p><h2 className="mt-3 text-2xl font-semibold sm:text-3xl">A more considered way to run hospitality.</h2><p className="mt-3 text-sm leading-6 text-white/65">Start with one property. Grow into a connected portfolio.</p></div><Link href="/register?callbackUrl=/workspace/setup" className="inline-flex items-center gap-2 rounded-full bg-[#8586f6] px-6 py-3.5 text-sm font-bold text-[#10132a]">Get started <ArrowRight size={16}/></Link></div></section>
  </div>;
}
