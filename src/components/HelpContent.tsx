"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck2, CircleHelp, CreditCard, MessageCircle, Search, ShieldCheck } from "lucide-react";
import { useLocale } from "@/components/LocaleProvider";

export default function HelpContent() {
  const { t } = useLocale();
  const steps = [
    { icon: Search, title: t("help.step1.title"), text: t("help.step1.body") },
    { icon: CalendarCheck2, title: t("help.step2.title"), text: t("help.step2.body") },
    { icon: CreditCard, title: t("help.step3.title"), text: t("help.step3.body") },
    { icon: ShieldCheck, title: t("help.step4.title"), text: t("help.step4.body") },
  ];
  return <div className="min-h-[70vh] bg-[var(--background)] px-4 py-12 text-[var(--foreground)] sm:px-7 sm:py-16">
    <div className="mx-auto max-w-7xl">
      <div className="zs-glass relative overflow-hidden rounded-[2rem] p-7 sm:p-10 lg:p-14">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/15 blur-3xl zs-soft-pulse"/>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]"><CircleHelp size={15}/>{t("help.eyebrow")}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{t("help.title")}</h1>
        <p className="mt-4 max-w-2xl text-base leading-8 text-[var(--muted)]">{t("help.description")}</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/properties" className="zs-button bg-[var(--action-bg)] text-[var(--action-fg)]">{t("help.explore")} <ArrowRight size={16}/></Link><Link href="/my-bookings" className="zs-button border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]">{t("help.viewBookings")}</Link></div>
      </div>
      <section className="mt-12">
        <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--accent-strong)]">{t("help.how")}</p><h2 className="mt-2 text-2xl font-semibold sm:text-3xl">{t("help.steps")}</h2></div>
        <div className="grid gap-4 md:grid-cols-2">{steps.map((step,index)=>{const Icon=step.icon;return <article key={step.title} className="zs-glass rounded-2xl p-6 transition duration-300 hover:-translate-y-1"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--accent-strong)]"><Icon size={19}/></span><span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">{t("common.step")} {index+1}</span></div><h3 className="mt-5 text-lg font-semibold">{step.title}</h3><p className="mt-2 text-sm leading-7 text-[var(--muted)]">{step.text}</p></article>})}</div>
      </section>
      <section className="mt-12 grid gap-5 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
        <div><div className="flex items-center gap-2 text-[var(--accent-strong)]"><MessageCircle size={18}/><p className="text-xs font-bold uppercase tracking-[.16em]">{t("help.human")}</p></div><h2 className="mt-3 text-2xl font-semibold">{t("help.talk")}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--muted)]">{t("help.message")}</p></div>
        <Link href="/contact" className="zs-button bg-[var(--brand-strong)] text-white">{t("help.contactSupport")} <ArrowRight size={15}/></Link>
      </section>
      <div className="mt-8 flex flex-wrap gap-5 text-sm font-semibold"><Link href="/my-wishlist" className="text-[var(--accent-strong)] hover:underline">{t("help.saved")}</Link><Link href="/privacy" className="text-[var(--muted)] hover:text-[var(--foreground)]">{t("help.privacy")}</Link><Link href="/terms" className="text-[var(--muted)] hover:text-[var(--foreground)]">{t("help.terms")}</Link></div>
    </div>
  </div>;
}
