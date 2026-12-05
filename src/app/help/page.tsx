import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, CircleHelp, CreditCard, MessageCircle, Search, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Traveller help centre",
  description: "A simple guide to discovering stays, checking availability, making a reservation and managing your trip with Zain Serenity.",
};

const steps = [
  { icon: Search, title: "Find the right stay", text: "Search by destination or property name. Open a listing to compare room types, amenities, location and published rates." },
  { icon: CalendarCheck2, title: "Choose dates and guests", text: "Select your check-in and check-out dates and guest count. Availability is checked in the reservation flow before you submit." },
  { icon: CreditCard, title: "Review payment details", text: "Read the property's accepted payment methods and instructions before you confirm. Keep any transfer receipt until the property verifies it." },
  { icon: ShieldCheck, title: "Keep your trip organised", text: "Sign in to review your bookings, payment status and saved stays. Contact the property if you need help with a specific reservation." },
];

export default function HelpPage() {
  return <div className="min-h-[70vh] bg-[var(--background)] px-4 py-12 text-[var(--foreground)] sm:px-7 sm:py-16">
    <div className="mx-auto max-w-7xl">
      <div className="zs-glass relative overflow-hidden rounded-[2rem] p-7 sm:p-10 lg:p-14">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/15 blur-3xl zs-soft-pulse"/>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]"><CircleHelp size={15}/> Traveller help centre</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">Your next trip, made simpler.</h1>
        <p className="mt-4 max-w-2xl text-base leading-8 text-[var(--muted)]">A clear guide to finding a place, understanding the booking steps and keeping your reservation close.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/properties" className="zs-button bg-[var(--action-bg)] text-[var(--action-fg)]">Explore stays <ArrowRight size={16}/></Link><Link href="/my-bookings" className="zs-button border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]">View my bookings</Link></div>
      </div>
      <section className="mt-12">
        <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">How it works</p><h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Four simple steps</h2></div>
        <div className="grid gap-4 md:grid-cols-2">{steps.map((step,index)=>{const Icon=step.icon;return <article key={step.title} className="zs-glass rounded-2xl p-6 transition duration-300 hover:-translate-y-1"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--accent-strong)]"><Icon size={19}/></span><span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Step {index+1}</span></div><h3 className="mt-5 text-lg font-semibold">{step.title}</h3><p className="mt-2 text-sm leading-7 text-[var(--muted)]">{step.text}</p></article>})}</div>
      </section>
      <section className="mt-12 grid gap-5 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
        <div><div className="flex items-center gap-2 text-[var(--accent-strong)]"><MessageCircle size={18}/><p className="text-xs font-bold uppercase tracking-[.16em]">Need a human answer?</p></div><h2 className="mt-3 text-2xl font-semibold">Talk to the property or our team.</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--muted)]">For room details or a reservation question, use the messaging option on the property's page when available. For general help, contact our team.</p></div>
        <Link href="/contact" className="zs-button bg-[var(--brand-strong)] text-white">Contact support <ArrowRight size={15}/></Link>
      </section>
      <div className="mt-8 flex flex-wrap gap-5 text-sm font-semibold"><Link href="/my-wishlist" className="text-[var(--accent-strong)] hover:underline">Your saved stays</Link><Link href="/privacy" className="text-[var(--muted)] hover:text-[var(--foreground)]">Privacy</Link><Link href="/terms" className="text-[var(--muted)] hover:text-[var(--foreground)]">Booking terms</Link></div>
    </div>
  </div>;
}
