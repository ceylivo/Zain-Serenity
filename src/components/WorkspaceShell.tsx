"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BedDouble, Boxes, CreditCard, Settings2, SprayCan, ChartNoAxesCombined, Star, Wrench, ClipboardList, CalendarClock, Menu, X, LayoutDashboard, Users, ArrowUpRight, Globe2, DoorOpen, BookOpen, MessageSquare, BadgePercent, Bell } from "lucide-react";
import { useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLocale } from "@/components/LocaleProvider";
import NotificationUnreadBadge from "@/components/NotificationUnreadBadge";

const navigation = [
  { href: "/workspace", labelKey: "workspace.overview", descriptionKey: "workspace.overviewDesc", icon: LayoutDashboard },
  { href: "/workspace/guide", labelKey: "workspace.guide", descriptionKey: "workspace.guideDesc", icon: BookOpen },
  { href: "/workspace/insights", labelKey: "workspace.insights", descriptionKey: "workspace.insightsDesc", icon: ChartNoAxesCombined },
  { href: "/workspace/reviews", labelKey: "workspace.reviews", descriptionKey: "workspace.reviewsDesc", icon: Star },
  { href: "/workspace/messages", labelKey: "workspace.messages", descriptionKey: "workspace.messagesDesc", icon: MessageSquare },
  { href: "/workspace/setup", labelKey: "workspace.setup", descriptionKey: "workspace.setupDesc", icon: Settings2 },
  { href: "/workspace/staff", labelKey: "workspace.staff", descriptionKey: "workspace.staffDesc", icon: Users },
  { href: "/workspace/bookings", labelKey: "workspace.bookings", descriptionKey: "workspace.bookingsDesc", icon: BedDouble },
  { href: "/workspace/rooms", labelKey: "workspace.rooms", descriptionKey: "workspace.roomsDesc", icon: DoorOpen },
  { href: "/workspace/room-timeline", labelKey: "workspace.timeline", descriptionKey: "workspace.timelineDesc", icon: CalendarClock },
  { href: "/workspace/inventory", labelKey: "workspace.inventory", descriptionKey: "workspace.inventoryDesc", icon: Boxes },
  { href: "/workspace/promotions", labelKey: "workspace.promotions", descriptionKey: "workspace.promotionsDesc", icon: BadgePercent },
  { href: "/workspace/notifications", labelKey: "workspace.notifications", descriptionKey: "workspace.notificationsDesc", icon: Bell },
  { href: "/workspace/inventory-reconciliation", labelKey: "workspace.inventoryAudit", descriptionKey: "workspace.inventoryAuditDesc", icon: ClipboardList },
  { href: "/workspace/housekeeping", labelKey: "workspace.housekeeping", descriptionKey: "workspace.housekeepingDesc", icon: SprayCan },
  { href: "/workspace/maintenance", labelKey: "workspace.maintenance", descriptionKey: "workspace.maintenanceDesc", icon: Wrench },
  { href: "/workspace/payments", labelKey: "workspace.payments", descriptionKey: "workspace.paymentsDesc", icon: CreditCard },
  { href: "/workspace/reconciliation", labelKey: "workspace.reconciliation", descriptionKey: "workspace.reconciliationDesc", icon: ChartNoAxesCombined },
  { href: "/workspace/refunds", labelKey: "workspace.refunds", descriptionKey: "workspace.refundsDesc", icon: CreditCard },
  { href: "/workspace/payment-settings", labelKey: "workspace.paymentSettings", descriptionKey: "workspace.paymentSettingsDesc", icon: Settings2 },
] as const;

export default function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useLocale();
  const active = navigation.find(item => item.href === "/workspace" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"));

  const links = (mobile = false) => navigation.map(item => {
    const selected = item.href === "/workspace" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
    const Icon = item.icon;
    return <Link key={item.href} href={item.href} onClick={() => mobile && setMobileOpen(false)} aria-current={selected ? "page" : undefined}
      className={`group flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors duration-200 ${selected ? "bg-[var(--surface-muted)] text-[var(--foreground)] ring-1 ring-[var(--accent)]/30" : "text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"}`}>
      <Icon size={18} className={selected ? "mt-0.5 shrink-0 text-[var(--accent-strong)]" : "mt-0.5 shrink-0 opacity-65"} />
      <span className="min-w-0"><span className="flex items-center gap-2 font-semibold">{t(item.labelKey)}{item.href === "/workspace/notifications" ? <NotificationUnreadBadge /> : null}</span><span className="mt-0.5 block text-xs font-normal opacity-70">{t(item.descriptionKey)}</span></span>
    </Link>;
  });

  return <div className="workspace-shell min-h-screen bg-[var(--background)] text-[var(--foreground)]">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[276px] flex-col overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
      <Link href="/workspace" className="flex h-[76px] shrink-0 items-center border-b border-[var(--border)] px-5">
        <><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity" width={270} height={64} className="brand-logo-light h-11 w-auto" priority /><Image src="/brand/zain-serenity-logo-dark.svg" alt="Zain Serenity" width={270} height={64} className="brand-logo-dark h-11 w-auto" priority /></>
      </Link>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-6">
        <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--muted)]">Property workspace</p>
        <nav aria-label="Workspace navigation" className="space-y-1 pb-4">{links()}</nav>
      </div>
      <div className="shrink-0 border-t border-[var(--border)] p-4">
        <Link href="/properties" className="flex items-center justify-between rounded-xl bg-[var(--surface-muted)] px-3 py-3 text-xs font-semibold">
          <span className="inline-flex items-center gap-2"><Globe2 size={15} /> {t("workspace.publicDirectory")}</span><ArrowUpRight size={14} />
        </Link>
      </div>
    </aside>
    <div className="lg:pl-[276px]">
      <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/90 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Toggle workspace navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)} className="rounded-xl border border-[var(--border)] p-2 text-[var(--muted)] lg:hidden">{mobileOpen ? <X size={19} /> : <Menu size={19} />}</button>
          <div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[var(--muted)]">Zain Serenity</p><p className="text-sm font-semibold">{active ? t(active.labelKey) : t("nav.workspace")}</p></div>
        </div>
        <div className="flex items-center gap-2"><ThemeToggle compact /><LanguageSwitcher compact /><Link href="/" className="hidden items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold sm:inline-flex">{t("workspace.publicSite")} <ArrowUpRight size={14} /></Link></div>
      </header>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)}>
        <aside className="flex h-full w-[min(20rem,88vw)] flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl" onClick={event => event.stopPropagation()}>
          <div className="mb-5 flex shrink-0 items-center justify-between"><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity" width={230} height={54} className="h-10 w-auto" /><button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="rounded-lg p-2 hover:bg-[var(--surface-muted)]"><X size={18} /></button></div>
          <nav aria-label="Mobile workspace navigation" className="space-y-1">{links(true)}</nav>
        </aside>
      </div>}
      <main id="main-content" tabIndex={-1} className="min-h-[calc(100vh-4.75rem)] w-full px-3 py-5 sm:px-5 lg:px-7 xl:px-9 2xl:px-12 lg:py-8">{children}</main>
    </div>
  </div>;
}
