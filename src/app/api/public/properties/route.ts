import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";

export const runtime = "nodejs";
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const limit = Math.max(1, Math.min(24, Number.parseInt(url.searchParams.get("limit") ?? "12", 10) || 12));
  await dbConnect();

  const tenants = await Tenant.find({ status: "active" }).select("_id name slug").lean();
  if (!tenants.length) return NextResponse.json({ data: [], pagination: { page, limit, total: 0, pages: 0 } }, { headers: { "Cache-Control": "no-store" } });
  const tenantIds = tenants.map((tenant) => tenant._id);
  const filter: Record<string, unknown> = { tenantId: { $in: tenantIds }, status: "active" };
  if (query) {
    const expression = new RegExp(escapeRegex(query), "i");
    filter.$or = [{ name: expression }, { description: expression }, { "address.city": expression }, { "address.region": expression }, { "address.countryCode": expression }];
  }

  const [items, total] = await Promise.all([
    Property.find(filter).select("tenantId name slug description timezone locale currency address").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Property.countDocuments(filter),
  ]);
  const tenantById = new Map(tenants.map((tenant) => [tenant._id.toString(), { name: tenant.name, slug: tenant.slug }]));
  const data = items.map((property) => ({
    id: property._id.toString(), name: property.name, slug: property.slug,
    description: property.description, currency: property.currency, locale: property.locale,
    address: property.address,
    tenant: tenantById.get(property.tenantId.toString()) ?? null,
  })).filter((property) => property.tenant !== null);

  return NextResponse.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, { headers: { "Cache-Control": "no-store" } });
}
