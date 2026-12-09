import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole, canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import User from "@/models/User";
import PlatformTrustCase from "@/models/PlatformTrustCase";
import PlatformTrustConsole from "@/components/platform/PlatformTrustConsole";

export const metadata = { title: "Trust & disputes | Platform control", robots: { index: false, follow: false } };

export default async function PlatformTrustPage() {
  const session = await getServerSession(authOptions);
  const role = getPlatformRole(session?.user);
  if (!session?.user?.id || !role) redirect("/login?callbackUrl=/platform/trust");
  await dbConnect();
  const [tenantRows, staffRows, caseRows] = await Promise.all([
    Tenant.find({}).select("name slug").sort({ name: 1 }).limit(200).lean(),
    role === "owner" ? User.find({ platformRole: { $in: ["owner", "maintainer"] } }).select("name email").sort({ name: 1 }).limit(100).lean() : Promise.resolve([]),
    PlatformTrustCase.find().sort({ severity: -1, createdAt: -1 }).limit(100).populate("tenantId", "name slug").populate("propertyId", "name slug").populate("assignedToUserId", "name email").populate("internalNotes.actorId", "name").lean(),
  ]);
  const tenants = tenantRows.map(item => ({ id: item._id.toString(), name: item.name, slug: item.slug }));
  const staff = staffRows.map(item => ({ id: item._id.toString(), name: item.name, email: item.email }));
  const initialCases = caseRows.map(item => {
    const tenant = item.tenantId as unknown as { _id: { toString(): string }; name: string; slug: string } | null;
    const property = item.propertyId as unknown as { _id: { toString(): string }; name: string; slug: string } | null;
    const assigned = item.assignedToUserId as unknown as { _id: { toString(): string }; name: string; email: string } | null;
    return {
      id: item._id.toString(),
      tenant: tenant ? { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug } : { id: "", name: "Deleted workspace" },
      property: property ? { id: property._id.toString(), name: property.name, slug: property.slug } : null,
      caseType: item.caseType, subject: item.subject, summary: item.summary, severity: item.severity, status: item.status,
      assignedTo: assigned ? { id: assigned._id.toString(), name: assigned.name, email: assigned.email } : null,
      revision: item.revision, createdAt: item.createdAt.toISOString(),
      internalNotes: item.internalNotes.map(note => {
        const actor = note.actorId as unknown as { name?: string } | null;
        return { body: note.body, createdAt: note.createdAt.toISOString(), actorName: actor?.name ?? "Platform staff" };
      }),
    };
  });
  return <div className="space-y-6"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Marketplace integrity</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Trust & disputes</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">A private platform case register for workspace reviews, guest disputes, payment disputes and abuse reports. All case changes are audited; notes are internal to platform staff.</p></header><PlatformTrustConsole tenants={tenants} staff={staff} initialCases={initialCases} canManage={canManagePlatform(session.user)}/></div>;
}
