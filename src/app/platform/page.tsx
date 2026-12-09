import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import Booking from "@/models/Booking";
import PlatformEvent from "@/models/PlatformEvent";
import MessageConversation from "@/models/MessageConversation";
import ConversationMessage from "@/models/ConversationMessage";
import { getPlatformRole } from "@/lib/platformAccess";
import { redirect } from "next/navigation";
import { ArrowUpRight, Building2, CalendarCheck, Eye, Globe2, Users, Activity, MessageCircle } from "lucide-react";
import PlatformRankingPanel from "@/components/platform/PlatformRankingPanel";
import PlatformLivePulse from "@/components/platform/PlatformLivePulse";
import { getRollingWindowStart } from "@/lib/dateWindows";

const fmt = (value: number) => new Intl.NumberFormat().format(value);

export default async function PlatformOverviewPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !getPlatformRole(session.user)) {
    redirect("/login?callbackUrl=/platform");
  }

  await dbConnect();
  const since = getRollingWindowStart(30);
  const [tenants, properties, pending, bookings, views, visitorCounts, eventGroups, openConversations, messages] = await Promise.all([
    Tenant.countDocuments({}),
    Property.countDocuments({}),
    Tenant.countDocuments({ status: "pending" }),
    Booking.countDocuments({ createdAt: { $gte: since }, status: { $nin: ["cancelled", "no_show"] } }),
    PlatformEvent.countDocuments({ createdAt: { $gte: since }, eventName: "page_view" }),
    PlatformEvent.aggregate([
      { $match: { createdAt: { $gte: since }, eventName: "page_view", visitorId: { $type: "string", $ne: "" } } },
      { $group: { _id: "$visitorId" } },
      { $count: "total" },
    ]),
    PlatformEvent.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$eventName", count: { $sum: 1 } } },
    ]),
    MessageConversation.countDocuments({ status: "open" }),
    ConversationMessage.countDocuments({ createdAt: { $gte: since } }),
  ]);

  const uniqueVisitors = Number(visitorCounts[0]?.total ?? 0);
  const eventMap = new Map<string, number>(eventGroups.map((row: { _id: string; count: number }) => [row._id, row.count]));
  const cards = [
    { label: "Hospitality workspaces", value: tenants, icon: Building2, hint: "All tenant accounts" },
    { label: "Property listings", value: properties, icon: Globe2, hint: "All property records" },
    { label: "Awaiting review", value: pending, icon: Users, hint: "Pending workspace approvals" },
    { label: "Bookings · 30 days", value: bookings, icon: CalendarCheck, hint: "Non-cancelled reservations created" },
    { label: "Public page views · 30 days", value: views, icon: Eye, hint: "First-party measured page views" },
    { label: "Unique visitors · 30 days", value: uniqueVisitors, icon: Activity, hint: "Pseudonymous browser identifiers" },
    { label: "Open guest conversations", value: openConversations, icon: MessageCircle, hint: "Active property inbox threads" },
    { label: "Guest messages · 30 days", value: messages, icon: MessageCircle, hint: "Guest and property team messages" },
  ];
  const journeyEvents = [
    { label: "Property detail views", event: "property_view" },
    { label: "Booking flow opens", event: "booking_started" },
    { label: "Bookings created", event: "booking_created" },
    { label: "Payment method selections", event: "payment_method_selected" },
    { label: "Payment attempts", event: "payment_attempt_created" },
    { label: "Payment proofs submitted", event: "payment_proof_submitted" },
    { label: "Saved-stay actions", event: "wishlist_saved" },
    { label: "Reviews submitted", event: "review_submitted" },
    { label: "Search actions", event: "search" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--accent-strong)]">Platform intelligence</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">The whole hospitality network, at a glance.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">A global operating view for approvals, marketplace health and real guest demand. Reports use recorded platform data, not estimates.</p>
        </div>
        <Link href="/platform/listings" className="inline-flex items-center gap-2 rounded-full bg-[var(--action-bg)] px-5 py-3 text-sm font-semibold text-[var(--action-fg)]">
          Review listings <ArrowUpRight size={16}/>
        </Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[1800px]:grid-cols-6 min-[2560px]:grid-cols-8">
        {cards.map(({ label, value, icon: Icon, hint }) => (
          <article key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-[var(--muted)]">{label}</p><Icon size={17} className="text-[var(--accent-strong)]"/></div>
            <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight">{fmt(value)}</p>
            <p className="mt-2 text-[11px] text-[var(--muted)]">{hint}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <article className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-[var(--surface-muted)] p-2.5 text-[var(--accent-strong)]"><Activity size={20}/></span>
            <div><h2 className="text-lg font-semibold">Guest journey signals</h2><p className="text-xs text-[var(--muted)]">Recorded over the last 30 days</p></div>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {journeyEvents.map(item => (
              <div key={item.event} className="rounded-2xl bg-[var(--surface-muted)] p-5">
                <p className="text-2xl font-semibold tabular-nums">{fmt(eventMap.get(item.event) ?? 0)}</p>
                <p className="mt-2 text-xs text-[var(--muted)]">{item.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs leading-6 text-[var(--muted)]">Analytics uses pseudonymous visitor/session identifiers and event names only. It does not record names, email addresses, payment details, guest message bodies or raw search text. Funnel events are directional signals, not verified revenue or unique people.</p>
        </article>

        <article className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Platform owner promise</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">Free to operate. Serious about trust.</h2>
          <p className="mt-4 text-sm leading-7 text-[var(--muted)]">The core owner workspace and ordinary property listings are free to use. Platform source code remains proprietary; external infrastructure, payment processing and email providers may have their own costs.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/platform/listings" className="rounded-full border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Marketplace approvals</Link>
            <Link href="/about" className="rounded-full border border-[var(--border)] px-4 py-2.5 text-xs font-semibold">Read our story</Link>
          </div>
        </article>
      </section>

      <PlatformLivePulse/>
      <PlatformRankingPanel/>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-4 text-xs leading-6 text-[var(--muted)]">
        This is an internal discovery signal, not a paid placement or a definitive quality ranking. Verified review quality, cancellation rate, availability reliability, verification and fair-exposure controls remain part of the next ranking iteration.
      </div>
    </div>
  );
}
