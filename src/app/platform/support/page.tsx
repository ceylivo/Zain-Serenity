import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import User from "@/models/User";
import PlatformSupportGrant from "@/models/PlatformSupportGrant";
import PlatformSupportConsole from "@/components/platform/PlatformSupportConsole";

export const metadata = { title: "Temporary support access | Platform control", robots: { index: false, follow: false } };

export default async function PlatformSupportPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || getPlatformRole(session.user) !== "owner") redirect("/platform");
  await dbConnect();
  const [tenantRows, maintainerRows, grantRows] = await Promise.all([
    Tenant.find({}).select("name slug").sort({ name: 1 }).limit(200).lean(),
    User.find({ platformRole: "maintainer" }).select("name email").sort({ name: 1 }).limit(100).lean(),
    PlatformSupportGrant.find().sort({ createdAt: -1 }).limit(50).populate("tenantId", "name slug").populate("grantedToUserId", "name email").lean(),
  ]);
  const tenants = tenantRows.map(item => ({ id: item._id.toString(), name: item.name, slug: item.slug }));
  const maintainers = maintainerRows.map(item => ({ id: item._id.toString(), name: item.name, email: item.email }));
  const initialGrants = grantRows.map(item => {
    const tenant = item.tenantId as unknown as { _id: { toString(): string }; name: string; slug: string } | null;
    const grantedTo = item.grantedToUserId as unknown as { _id: { toString(): string }; name: string; email: string } | null;
    return {
    id: item._id.toString(),
    tenant: tenant ? { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug } : { id: "", name: "Deleted workspace" },
    grantedTo: grantedTo ? { id: grantedTo._id.toString(), name: grantedTo.name, email: grantedTo.email } : { id: "", name: "Deleted maintainer" },
    reason: item.reason,
    expiresAt: item.expiresAt.toISOString(),
    revokedAt: item.revokedAt?.toISOString() ?? null,
    revocationReason: item.revocationReason ?? null,
    createdAt: item.createdAt.toISOString(),
    active: !item.revokedAt && item.expiresAt.getTime() > new Date().getTime(),
  }; });
  return <div className="space-y-6"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Security & trust</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Temporary support access</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">Grant a named platform maintainer short-lived, read-only access to one workspace for a documented support task. No impersonation or mutation privileges are provided.</p></header><PlatformSupportConsole tenants={tenants} maintainers={maintainers} initialGrants={initialGrants}/></div>;
}
