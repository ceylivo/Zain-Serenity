import { NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import GuestWishlistShare from "@/models/GuestWishlistShare";
import Property from "@/models/Property";
import Tenant from "@/models/Tenant";

export const runtime = "nodejs";
type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return NextResponse.json({ error: { code: "SHARE_NOT_FOUND", message: "This saved-stay collection is unavailable or expired." } }, { status: 404 });
  await dbConnect();
  const shareTokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const share = await GuestWishlistShare.findOne({ shareTokenHash, expiresAt: { $gt: new Date() } }).select("title propertyRefs expiresAt").lean();
  if (!share) return NextResponse.json({ error: { code: "SHARE_NOT_FOUND", message: "This saved-stay collection is unavailable or expired." } }, { status: 404 });
  const propertyIds = share.propertyRefs.map(item => item.propertyId);
  const tenantIds = share.propertyRefs.map(item => item.tenantId);
  const [properties, tenants] = await Promise.all([
    Property.find({ _id: { $in: propertyIds }, tenantId: { $in: tenantIds }, status: "active" }).select("_id tenantId name slug description address currency").lean(),
    Tenant.find({ _id: { $in: tenantIds }, status: "active" }).select("_id name slug").lean(),
  ]);
  const tenantMap = new Map(tenants.map(item => [item._id.toString(), item]));
  const propertyMap = new Map(properties.map(item => [item._id.toString(), item]));
  const stays = share.propertyRefs.flatMap(ref => {
    const property = propertyMap.get(ref.propertyId.toString());
    const tenant = tenantMap.get(ref.tenantId.toString());
    if (!property || !tenant || property.tenantId.toString() !== ref.tenantId.toString()) return [];
    return [{
      id: property._id.toString(), name: property.name, slug: property.slug,
      tenantSlug: tenant.slug, tenantName: tenant.name,
      description: property.description, city: property.address.city,
      countryCode: property.address.countryCode, currency: property.currency,
    }];
  });
  return NextResponse.json({ data: { title: share.title, expiresAt: share.expiresAt, stays } }, {
    headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" },
  });
}
