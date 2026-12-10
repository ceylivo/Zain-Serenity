import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/dbConnect";
import Membership from "@/models/Membership";
import Property from "@/models/Property";
import "@/models/Tenant";
import PropertyInvoiceProfileEditor from "@/components/PropertyInvoiceProfileEditor";

export const metadata = { title: "Invoice settings | Zain Serenity", robots: { index: false, follow: false } };

export default async function WorkspaceInvoiceSettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login?callbackUrl=/workspace/invoice-settings");
  await dbConnect();
  const memberships = await Membership.find({ userId: session.user.id, role: "tenant_owner", status: "active" }).select("tenantId").populate("tenantId", "name slug").lean();
  const tenants = memberships.map(item => item.tenantId as unknown as { _id: mongoose.Types.ObjectId; name: string; slug: string } | null).filter((item): item is { _id: mongoose.Types.ObjectId; name: string; slug: string } => Boolean(item));
  const properties = tenants.length ? await Property.find({ tenantId: { $in: tenants.map(item => item._id) }, status: "active" }).select("tenantId name slug currency invoiceProfile").sort({ name: 1 }).lean() : [];
  const tenantById = new Map(tenants.map(item => [item._id.toString(), item]));
  const rows = properties.map(property => {
    const tenant = tenantById.get(property.tenantId.toString());
    return tenant ? { id: property._id.toString(), name: property.name, slug: property.slug, tenantName: tenant.name, tenantSlug: tenant.slug, currency: property.currency, invoiceProfile: property.invoiceProfile ?? {} } : null;
  }).filter((item): item is NonNullable<typeof item> => Boolean(item));
  return <div className="mx-auto max-w-4xl space-y-7"><header><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--accent-strong)]">Billing identity</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Invoice settings</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">Configure the legal business name, registration label/number, jurisdiction, invoice prefix and footer note shown on booking statements. These are property-supplied identity details; the platform does not certify tax compliance or calculate jurisdiction-specific statutory obligations. The prefix is attached to the booking ID suffix, not a sequential fiscal invoice ledger.</p></header>{rows.length ? <PropertyInvoiceProfileEditor properties={rows}/> : <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-sm text-[var(--muted)]">Create a property in a workspace you own before configuring invoice identity.</p>}</div>;
}
