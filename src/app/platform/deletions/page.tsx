import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";
import "@/models/Tenant";
import "@/models/User";
import PlatformDeletionQueue from "@/components/platform/PlatformDeletionQueue";

export const metadata = { title: "Tenant deletion review | Platform control", robots: { index: false, follow: false } };

export default async function PlatformDeletionPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) redirect("/platform");
  await dbConnect();
  const rows = await TenantDeletionRequest.find().sort({ createdAt: -1 }).limit(100)
    .populate("tenantId", "name slug status")
    .populate("requestedByUserId", "name email")
    .lean();
  const initialRequests = rows.map(row => {
    const tenant = row.tenantId as unknown as { _id: { toString(): string }; name: string; slug: string; status: string } | null;
    const requester = row.requestedByUserId as unknown as { name: string; email: string } | null;
    return {
      id: row._id.toString(),
      tenant: tenant ? { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug, status: tenant.status } : { id: "", name: "Deleted workspace", slug: "", status: "unknown" },
      requestedBy: requester ? { name: requester.name, email: requester.email } : { name: "Deleted user", email: "" },
      reason: row.reason, status: row.status, createdAt: row.createdAt.toISOString(), reviewNote: row.reviewNote ?? null,
    };
  });
  return <div className="space-y-6"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Privacy governance</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Tenant deletion review</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">Review owner-submitted deletion requests. Approval archives the workspace and disables public listings; it does not physically erase financial, audit or guest records. Those require a separate legal retention and erasure process.</p></header><PlatformDeletionQueue initialRequests={initialRequests}/></div>;
}
