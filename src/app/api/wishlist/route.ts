import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import GuestWishlistEntry from "@/models/GuestWishlistEntry";
import Property from "@/models/Property";
import Tenant from "@/models/Tenant";

export const runtime = "nodejs";
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
async function userId() {
  const session = await getServerSession(authOptions);
  return session?.user?.id && mongoose.isValidObjectId(session.user.id) ? session.user.id : null;
}

export async function GET() {
  const id = await userId();
  if (!id) return fail("Sign in to view your saved stays.", 401);
  await dbConnect();
  const entries = await GuestWishlistEntry.find({ userId: new mongoose.Types.ObjectId(id) }).sort({ createdAt: -1 }).limit(200).lean();
  const propertyIds = entries.map(entry => entry.propertyId);
  const tenantIds = [...new Set(entries.map(entry => entry.tenantId.toString()))].map(value => new mongoose.Types.ObjectId(value));
  const [properties, tenants] = await Promise.all([
    Property.find({ _id: { $in: propertyIds }, status: "active" }).select("_id tenantId name slug description address.city address.countryCode currency").lean(),
    Tenant.find({ _id: { $in: tenantIds }, status: "active" }).select("_id slug name").lean(),
  ]);
  const tenantMap = new Map(tenants.map(tenant => [tenant._id.toString(), tenant]));
  const data = properties.flatMap(property => {
    const tenant = tenantMap.get(property.tenantId.toString());
    if (!tenant) return [];
    return [{ id: property._id.toString(), name: property.name, slug: property.slug, tenantSlug: tenant.slug, tenantName: tenant.name, description: property.description, city: property.address.city, countryCode: property.address.countryCode, currency: property.currency }];
  });
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const id = await userId();
  if (!id) return fail("Sign in to save a stay.", 401);
  const limited = await rateLimit("wishlist:" + id, 60, 60 * 60 * 1000);
  if (!limited.ok) return fail("You have reached the saved-stays limit. Try again later.", 429);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("A property reference is required.", 422);
  const input = body as Record<string, unknown>;
  if (typeof input.tenantSlug !== "string" || typeof input.propertySlug !== "string") return fail("A valid property reference is required.", 422);
  const resolved = await resolvePublicProperty({ tenantSlug: input.tenantSlug, propertySlug: input.propertySlug });
  if (!resolved.ok) return fail("This property is not available.", 404);
  await dbConnect();
  await GuestWishlistEntry.updateOne(
    { userId: new mongoose.Types.ObjectId(id), tenantId: resolved.tenantId, propertyId: resolved.propertyId },
    { $setOnInsert: { userId: new mongoose.Types.ObjectId(id), tenantId: resolved.tenantId, propertyId: resolved.propertyId } },
    { upsert: true }
  );
  return NextResponse.json({ data: { saved: true } }, { status: 200 });
}

export async function DELETE(request: Request) {
  const id = await userId();
  if (!id) return fail("Sign in to manage saved stays.", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("A property reference is required.", 422);
  const input = body as Record<string, unknown>;
  if (typeof input.tenantSlug !== "string" || typeof input.propertySlug !== "string") return fail("A valid property reference is required.", 422);
  const resolved = await resolvePublicProperty({ tenantSlug: input.tenantSlug, propertySlug: input.propertySlug });
  if (!resolved.ok) return fail("This property is not available.", 404);
  await dbConnect();
  await GuestWishlistEntry.deleteOne({ userId: new mongoose.Types.ObjectId(id), tenantId: resolved.tenantId, propertyId: resolved.propertyId });
  return NextResponse.json({ data: { saved: false } });
}
