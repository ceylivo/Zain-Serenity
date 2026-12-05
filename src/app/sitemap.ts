import type { MetadataRoute } from "next";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://zainserenity.vercel.app").replace(/\/$/, "");
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/properties`, lastModified: now, changeFrequency: "daily", priority: 0.95 },
    { url: `${baseUrl}/help`, lastModified: now, changeFrequency: "monthly", priority: 0.65 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  try {
    await dbConnect();
    const tenants = await Tenant.find({ status: "active" }).select("_id slug").lean();
    if (!tenants.length) return staticRoutes;
    const properties = await Property.find({ tenantId: { $in: tenants.map(item => item._id) }, status: "active" })
      .select("tenantId slug updatedAt")
      .lean();
    const tenantById = new Map(tenants.map(item => [item._id.toString(), item.slug]));
    return [
      ...staticRoutes,
      ...properties
        .filter(property => tenantById.has(property.tenantId.toString()))
        .map(property => ({
          url: `${baseUrl}/properties/${encodeURIComponent(tenantById.get(property.tenantId.toString()) ?? "")}/${encodeURIComponent(property.slug)}`,
          lastModified: property.updatedAt ?? now,
          changeFrequency: "weekly" as const,
          priority: 0.8,
        })),
    ];
  } catch {
    // Keep core public URLs available to crawlers during a temporary database outage.
    return staticRoutes;
  }
}
