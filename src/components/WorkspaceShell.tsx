"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BedDouble, Boxes, CreditCard, Settings2, SprayCan, ChartNoAxesCombined, Star, Wrench, ClipboardList, CalendarClock, Menu, X, LayoutDashboard, Users, ArrowUpRight, Globe2, DoorOpen, BookOpen, MessageSquare, BadgePercent, Bell, Headset, Gauge, UserRound, MapPin, Database, FileText, Clock3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLocale } from "@/components/LocaleProvider";
import NotificationUnreadBadge from "@/components/NotificationUnreadBadge";

const navigation = [
  { href: "/workspace", labelKey: "workspace.overview", descriptionKey: "workspace.overviewDesc", icon: LayoutDashboard, roles: ["tenant_owner","property_manager","booking_manager","payment_verifier","receptionist"] },
  { href: "/workspace/guide", labelKey: "workspace.guide", descriptionKey: "workspace.guideDesc", icon: BookOpen, roles: ["tenant_owner","property_manager","booking_manager","payment_verifier","receptionist","housekeeping","analyst"] },
  { href: "/workspace/insights", labelKey: "workspace.insights", descriptionKey: "workspace.insightsDesc", icon: ChartNoAxesCombined, roles: ["tenant_owner","property_manager","payment_verifier","analyst"] },
  { href: "/workspace/command-center", labelKey: "workspace.commandCenter", descriptionKey: "workspace.commandCenterDesc", icon: Gauge, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/attendance", labelKey: "attendance.title", descriptionKey: "attendance.description", icon: Clock3, roles: ["tenant_owner","property_manager","booking_manager","payment_verifier","receptionist","housekeeping"] },
  { href: "/workspace/finance", labelKey: "workspace.finance", descriptionKey: "workspace.financeDesc", icon: CreditCard, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/reviews", labelKey: "workspace.reviews", descriptionKey: "workspace.reviewsDesc", icon: Star, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/guests", labelKey: "workspace.guests", descriptionKey: "workspace.guestsDesc", icon: UserRound, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/property-guide", labelKey: "workspace.propertyGuide", descriptionKey: "workspace.propertyGuideDesc", icon: MapPin, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/messages", labelKey: "workspace.messages", descriptionKey: "workspace.messagesDesc", icon: MessageSquare, roles: ["tenant_owner","property_manager","booking_manager","receptionist"] },
  { href: "/workspace/guest-requests", labelKey: "workspace.guestRequests", descriptionKey: "workspace.guestRequestsDesc", icon: Headset, roles: ["tenant_owner","property_manager","booking_manager","receptionist"] },
  { href: "/workspace/setup", labelKey: "workspace.setup", descriptionKey: "workspace.setupDesc", icon: Settings2, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/staff", labelKey: "workspace.staff", descriptionKey: "workspace.staffDesc", icon: Users, roles: ["tenant_owner"] },
  { href: "/workspace/bookings", labelKey: "workspace.bookings", descriptionKey: "workspace.bookingsDesc", icon: BedDouble, roles: ["tenant_owner","property_manager","booking_manager","receptionist","payment_verifier"] },
  { href: "/workspace/rooms", labelKey: "workspace.rooms", descriptionKey: "workspace.roomsDesc", icon: DoorOpen, roles: ["tenant_owner","property_manager","booking_manager","receptionist","housekeeping"] },
  { href: "/workspace/room-timeline", labelKey: "workspace.timeline", descriptionKey: "workspace.timelineDesc", icon: CalendarClock, roles: ["tenant_owner","property_manager","booking_manager","receptionist","housekeeping"] },
  { href: "/workspace/inventory", labelKey: "workspace.inventory", descriptionKey: "workspace.inventoryDesc", icon: Boxes, roles: ["tenant_owner","property_manager","booking_manager","housekeeping"] },
  { href: "/workspace/promotions", labelKey: "workspace.promotions", descriptionKey: "workspace.promotionsDesc", icon: BadgePercent, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/notifications", labelKey: "workspace.notifications", descriptionKey: "workspace.notificationsDesc", icon: Bell, roles: ["tenant_owner","property_manager","booking_manager","payment_verifier","receptionist","housekeeping","analyst"] },
  { href: "/workspace/inventory-reconciliation", labelKey: "workspace.inventoryAudit", descriptionKey: "workspace.inventoryAuditDesc", icon: ClipboardList, roles: ["tenant_owner","property_manager","analyst"] },
  { href: "/workspace/housekeeping", labelKey: "workspace.housekeeping", descriptionKey: "workspace.housekeepingDesc", icon: SprayCan, roles: ["tenant_owner","property_manager","housekeeping"] },
  { href: "/workspace/maintenance", labelKey: "workspace.maintenance", descriptionKey: "workspace.maintenanceDesc", icon: Wrench, roles: ["tenant_owner","property_manager"] },
  { href: "/workspace/payments", labelKey: "workspace.payments", descriptionKey: "workspace.paymentsDesc", icon: CreditCard, roles: ["tenant_owner","property_manager","payment_verifier"] },
  { href: "/workspace/reconciliation", labelKey: "workspace.reconciliation", descriptionKey: "workspace.reconciliationDesc", icon: ChartNoAxesCombined, roles: ["tenant_owner","property_manager","payment_verifier","analyst"] },
  { href: "/workspace/refunds", labelKey: "workspace.refunds", descriptionKey: "workspace.refundsDesc", icon: CreditCard, roles: ["tenant_owner"] },
  { href: "/workspace/payment-settings", labelKey: "workspace.paymentSettings", descriptionKey: "workspace.paymentSettingsDesc", icon: Settings2, roles: ["tenant_owner"] },
  { href: "/workspace/data", labelKey: "workspace.dataExport", descriptionKey: "workspace.dataExportDesc", icon: Database, roles: ["tenant_owner"] },
  { href: "/workspace/invoice-settings", labelKey: "workspace.invoiceSettings", descriptionKey: "workspace.invoiceSettingsDesc", icon: FileText, roles: ["tenant_owner"] },
] as const;

export default function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [memberRoles, setMemberRoles] = useState<string[]>([]);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const { t } = useLocale();

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/tenants", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return [];
        const body = await response.json() as { data?: Array<{ role?: string }> };
        return Array.isArray(body.data) ? body.data.map((item) => item.role ?? "") : [];
      })
      .then((roles) => setMemberRoles([...new Set(roles.filter(Boolean))]))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = drawerRef.current;
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [mobileOpen]);

  const visibleNavigation = navigation.filter((item) => item.roles.some((role) => memberRoles.includes(role)));
  const active = visibleNavigation.find(item => item.href === "/workspace" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"));

  const links = (mobile = false) => visibleNavigation.map(item => {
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
          <button ref={menuButtonRef} type="button" aria-label="Toggle workspace navigation" aria-haspopup="dialog" aria-controls="workspace-mobile-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(value => !value)} className="rounded-xl border border-[var(--border)] p-2 text-[var(--muted)] lg:hidden">{mobileOpen ? <X size={19} /> : <Menu size={19} />}</button>
          <div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[var(--muted)]">Zain Serenity</p><p className="text-sm font-semibold">{active ? t(active.labelKey) : t("nav.workspace")}</p></div>
        </div>
        <div className="flex items-center gap-2"><ThemeToggle compact /><LanguageSwitcher compact /><Link href="/" className="hidden items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-semibold sm:inline-flex">{t("workspace.publicSite")} <ArrowUpRight size={14} /></Link></div>
      </header>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" role="presentation" onClick={() => setMobileOpen(false)}>
        <aside id="workspace-mobile-navigation" ref={drawerRef} role="dialog" aria-modal="true" aria-label="Workspace navigation" className="flex h-full w-[min(20rem,88vw)] flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl" onClick={event => event.stopPropagation()}>
          <div className="mb-5 flex shrink-0 items-center justify-between"><Image src="/brand/zain-serenity-logo.svg" alt="Zain Serenity" width={230} height={54} className="h-10 w-auto" /><button ref={closeButtonRef} type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="rounded-lg p-2 hover:bg-[var(--surface-muted)]"><X size={18} /></button></div>
          <nav aria-label="Mobile workspace navigation" className="space-y-1">{links(true)}</nav>
        </aside>
      </div>}
      <main id="main-content" tabIndex={-1} className="min-h-[calc(100vh-4.75rem)] w-full px-3 py-5 sm:px-5 lg:px-7 xl:px-9 2xl:px-12 lg:py-8">{children}</main>
    </div>
  </div>;
}
