import Link from "next/link";
import { ArrowRight, BedDouble, Boxes, CalendarCheck2, CreditCard, DoorOpen, Settings2, ShieldCheck, SprayCan, Users, Wrench, Compass } from "lucide-react";

const steps = [
  { title: "Create your business", href: "/workspace/setup", description: "Set your organization name, first property, city, currency and local timezone.", icon: Settings2, detail: "Do this once for each hospitality business. You can add more properties later." },
  { title: "Add room categories and photos", href: "/workspace/rooms", description: "Create the guest-facing room types, upload up to 20 photos per category and register actual room numbers.", icon: BedDouble, detail: "A room category is what guests book. A physical room is the real unit your staff assigns." },
  { title: "Set rates and availability", href: "/workspace/inventory", description: "Create rate plans, nightly prices, restrictions and sellable inventory.", icon: Boxes, detail: "A room can exist without being bookable until its rate plan and date inventory are ready." },
  { title: "Configure payments", href: "/workspace/payment-settings", description: "Choose the payment methods your property accepts and write clear guest instructions.", icon: CreditCard, detail: "Manual bank and wallet payments need staff verification. Cash is collected only when staff record it." },
  { title: "Invite your team", href: "/workspace/staff", description: "Invite trusted staff and grant only the roles and property access they need.", icon: Users, detail: "Keep owner, manager, front desk, housekeeping and maintenance responsibilities separate." },
  { title: "Review your first reservations", href: "/workspace/bookings", description: "Manage online bookings and record reservations received by phone, WhatsApp or walk-in.", icon: CalendarCheck2, detail: "The server calculates booking totals and protects the property's inventory." },
  { title: "Run daily operations", href: "/workspace/room-timeline", description: "Coordinate arrivals, departures, room assignment and room readiness.", icon: DoorOpen, detail: "Use housekeeping and maintenance to keep the front desk informed." },
  { title: "Track the business", href: "/workspace/insights", description: "Review demand, booking activity and guest feedback.", icon: Compass, detail: "Use payments, reconciliation and refunds for financial operations; the ledger does not transfer money." },
];

const daily = [
  { title: "Housekeeping", href: "/workspace/housekeeping", icon: SprayCan, copy: "Assign cleaning and mark rooms ready." },
  { title: "Maintenance", href: "/workspace/maintenance", icon: Wrench, copy: "Record issues and track repair work." },
  { title: "Reviews", href: "/workspace/reviews", icon: ShieldCheck, copy: "Moderate feedback from completed stays." },
];

export default function WorkspaceGuidePage() {
  return <div className="mx-auto w-full max-w-[1680px] space-y-9">
    <header className="relative overflow-hidden rounded-[2rem] bg-[#142b2a] p-7 text-white sm:p-10 lg:p-14">
      <div className="absolute -right-24 -top-32 h-96 w-96 rounded-full border border-white/10" />
      <div className="relative max-w-3xl">
        <p className="text-sm font-semibold text-[#d8b77c]">Your operating handbook</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Know what to do next.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">Zain Serenity connects guest bookings to rooms, people, payments and daily operations. Follow this guide in order the first time. After setup, use the daily tools as your front-desk routine.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/workspace/setup" className="inline-flex items-center gap-2 rounded-xl bg-[#d8b77c] px-5 py-3 text-sm font-bold text-[#142b2a]">Start setup <ArrowRight size={16}/></Link><Link href="/properties" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white">View public listings <ArrowRight size={16}/></Link></div>
      </div>
    </header>
    <section className="space-y-4">
      <div><h2 className="text-2xl font-semibold">First-time setup</h2><p className="mt-1 text-sm text-[var(--muted)]">Complete these in order before sharing your property with guests.</p></div>
      <div className="grid gap-3 lg:grid-cols-2">
        {steps.map((step, index) => <article key={step.href} className="flex gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--accent)]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--surface-muted)] text-[var(--accent-strong)]"><step.icon size={21}/></span>
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-[var(--muted)]">STEP {index + 1}</p><Link href={step.href} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-strong)]">Open tool <ArrowRight size={13}/></Link></div><h3 className="mt-1 font-semibold">{step.title}</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{step.description}</p><p className="mt-3 rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-xs leading-5 text-[var(--muted)]">{step.detail}</p></div>
        </article>)}
      </div>
    </section>
    <section className="space-y-4"><div><h2 className="text-2xl font-semibold">Daily operations</h2><p className="mt-1 text-sm text-[var(--muted)]">The pages your team will return to throughout the day.</p></div><div className="grid gap-3 md:grid-cols-3">{daily.map(item=><Link key={item.href} href={item.href} className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent)]"><item.icon className="text-[var(--accent-strong)]" size={22}/><h3 className="mt-4 font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{item.copy}</p></Link>)}</div></section>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-5 sm:p-7"><h2 className="font-semibold">A few important rules</h2><ul className="mt-3 grid gap-2 text-sm leading-6 text-[var(--muted)] sm:grid-cols-2"><li>• A property must be active and publish room types and rates before guests can book online.</li><li>• Availability is checked for the exact dates during the booking flow.</li><li>• Payment status and booking status are separate. A reservation is not automatically paid.</li><li>• Refund records document approvals and settlement evidence; staff still perform the external transfer.</li><li>• Staff permissions are enforced by the server, not just by hiding navigation links.</li><li>• Use the property timezone for arrivals, departures and inventory dates.</li></ul><p className="mt-5 text-xs text-[var(--muted)]">For the complete route catalogue and platform limits, read <Link href="https://github.com/ceylivo/Zain-Serenity/blob/main/docs/PRODUCT_GUIDE.md" className="font-semibold text-[var(--accent-strong)]">the product guide</Link>.</p></section>
  </div>;
}
