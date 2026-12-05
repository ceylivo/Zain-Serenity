"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";
import { ArrowUpRight, Bookmark, CalendarCheck2, CircleHelp, Bell, Menu, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLocale } from "@/components/LocaleProvider";
import NotificationUnreadBadge from "@/components/NotificationUnreadBadge";

const links = [
  { href: "/properties", labelKey: "nav.explore" as const },
  { href: "/my-bookings", labelKey: "nav.bookings" as const, icon: CalendarCheck2 },
  { href: "/notifications", labelKey: "nav.notifications" as const, icon: Bell },
  { href: "/my-wishlist", labelKey: "nav.saved" as const, icon: Bookmark },
  { href: "/help", labelKey: "nav.help" as const, icon: CircleHelp },
];

export default function Navbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const { t } = useLocale();
  const isActive = (href: string) => pathname === href || (href === "/properties" && pathname.startsWith("/properties/"));
  return <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/85 shadow-[0_8px_30px_rgba(20,24,60,.04)] backdrop-blur-2xl">
    <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-7">
      <Link href="/" aria-label="Zain Serenity home" className="shrink-0"><><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity — Hospitality Platform" width={270} height={64} priority className="brand-logo-light h-11 w-auto"/><Image src="/brand/zain-serenity-logo-dark.svg" alt="Zain Serenity — Hospitality Platform" width={270} height={64} className="brand-logo-dark h-11 w-auto"/></></Link>
      <nav aria-label="Main navigation" className="hidden items-center gap-5 lg:flex xl:gap-7">{links.map(link=><Link key={link.href} href={link.href} aria-current={isActive(link.href)?"page":undefined} className={`rounded-full px-2 py-2 text-[13px] font-semibold transition-colors hover:text-[var(--accent-strong)] ${isActive(link.href)?"text-[var(--accent-strong)]":"text-[var(--muted)]"}`}><span>{t(link.labelKey)}</span>{link.href === "/notifications" ? <NotificationUnreadBadge /> : null}</Link>)}</nav>
      <div className="hidden items-center gap-2 lg:flex"><ThemeToggle compact/><LanguageSwitcher compact/>{status==="loading"?<span className="h-10 w-24 animate-pulse rounded-full bg-[var(--surface-muted)]"/>:session?.user?<><Link href="/workspace" className="zs-button border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--accent)]">{t("nav.workspace")} <ArrowUpRight size={14}/></Link><button type="button" onClick={()=>void signOut({callbackUrl:"/"})} className="zs-button bg-[var(--brand-strong)] text-white hover:opacity-90">{t("nav.signOut")}</button></>:<><Link href="/login" className="rounded-full px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)]">{t("nav.signIn")}</Link><Link href="/register?callbackUrl=/workspace/setup" className="zs-button bg-[var(--brand-strong)] text-white shadow-md shadow-indigo-950/10 hover:-translate-y-0.5 hover:opacity-95">{t("nav.forProperties")} <ArrowUpRight size={15}/></Link></>}</div>
      <div className="flex items-center gap-2 lg:hidden"><ThemeToggle compact/><LanguageSwitcher compact/><button type="button" onClick={()=>setOpen(value=>!value)} aria-label={open?"Close menu":"Open menu"} aria-expanded={open} className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] transition hover:bg-[var(--surface-muted)]">{open?<X size={19}/>:<Menu size={19}/>}</button></div>
    </div>
    {open&&<nav aria-label="Mobile navigation" className="zs-glass border-t border-[var(--border)] px-4 py-4 lg:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-1">{links.map(link=>{const Icon=link.icon;return <Link key={link.href} href={link.href} onClick={()=>setOpen(false)} aria-current={isActive(link.href)?"page":undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${isActive(link.href)?"bg-[var(--surface-muted)] text-[var(--accent-strong)]":"text-[var(--foreground)] hover:bg-[var(--surface-muted)]"}`}>{Icon && <Icon size={17} />}<span>{t(link.labelKey)}</span>{link.href === "/notifications" ? <NotificationUnreadBadge /> : null}</Link>;})}<div className="my-2 border-t border-[var(--border)]"/>{session?.user?<><Link href="/workspace" onClick={()=>setOpen(false)} className="flex min-h-12 items-center rounded-xl px-4 py-3 text-sm font-semibold">{t("nav.workspace")}</Link><button type="button" onClick={()=>void signOut({callbackUrl:"/"})} className="min-h-12 rounded-xl bg-[var(--brand-strong)] px-4 py-3 text-left text-sm font-semibold text-white">Sign out</button></>:<><Link href="/login" onClick={()=>setOpen(false)} className="flex min-h-12 items-center rounded-xl px-4 py-3 text-sm font-semibold">Sign in</Link><Link href="/register?callbackUrl=/workspace/setup" onClick={()=>setOpen(false)} className="flex min-h-12 items-center rounded-xl bg-[var(--brand-strong)] px-4 py-3 text-sm font-semibold text-white">{t("nav.forProperties")}</Link></>}</div></nav>}
  </header>;
}
