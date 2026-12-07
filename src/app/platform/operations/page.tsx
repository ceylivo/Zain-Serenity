import PlatformAuditConsole from "@/components/platform/PlatformAuditConsole";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import { Activity, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Operations & audit trail | Zain Serenity",
  robots: { index: false, follow: false },
};

export default async function PlatformOperationsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !getPlatformRole(session.user)) redirect("/login?callbackUrl=/platform/operations");
  return <div className="space-y-7">
    <div>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Platform governance</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Operations & audit trail</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">Search security-sensitive and operational events across the platform. Review denied and failed actions, narrow activity by time and resource, and export a bounded CSV evidence set for incident review.</p>
    </div>
    <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <ShieldCheck size={22} className="mt-0.5 shrink-0 text-[var(--accent-strong)]"/>
      <div><p className="font-semibold">Access-controlled audit evidence</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">Platform owner and maintainer access is required. Sensitive network fingerprints and arbitrary metadata are not exposed in this general-purpose ledger. CSV exports are capped at 5,000 matching records.</p></div>
    </div>
    <PlatformAuditConsole />
    <div className="flex items-center gap-2 text-[11px] leading-5 text-[var(--muted)]"><Activity size={13}/> Audit completeness depends on each workflow emitting an audit event. This console does not imply that every read-only request or infrastructure event is currently logged.</div>
  </div>;
}
