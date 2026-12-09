import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import GuestCRMProfile from "@/models/GuestCRMProfile";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

async function resolveGuest(context: Context) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !mongoose.isValidObjectId(userId)) return { response: fail("UNAUTHENTICATED", "Sign in to manage your stay preferences.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) return { response: fail("PROPERTY_NOT_FOUND", "This property is not available.", 404) } as const;
  await dbConnect();
  const hasStay = await Booking.exists({ tenantId: property.tenantId, propertyId: property.propertyId, userId, bookingSource: "online", status: { $nin: ["cancelled", "no_show"] } });
  if (!hasStay) return { response: fail("VERIFIED_GUEST_REQUIRED", "A booking at this property is required to manage property-specific guest preferences.", 403) } as const;
  return { userId, property, tenantSlug, propertySlug } as const;
}

export async function GET(_request: Request, context: Context) {
  const resolved = await resolveGuest(context);
  if ("response" in resolved) return resolved.response;
  const profile = await GuestCRMProfile.findOne({
    tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId,
    guestUserId: new mongoose.Types.ObjectId(resolved.userId),
  }).select("preferences marketingConsent marketingConsentAt").lean();
  return NextResponse.json({
    data: {
      preferences: profile?.preferences ?? { bedType: "any", floor: "any", arrivalNotes: "" },
      marketingConsent: profile?.marketingConsent ?? false,
      marketingConsentAt: profile?.marketingConsentAt ?? null,
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: Context) {
  const resolved = await resolveGuest(context);
  if ("response" in resolved) return resolved.response;
  const limit = await rateLimit(`guest-preferences:${resolved.userId}:${resolved.property.propertyId.toString()}`, 10, 60 * 60_000);
  if (!limit.ok) return fail("RATE_LIMITED", "Too many preference changes. Please try again later.", 429);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const preferences = body.preferences;
  if (preferences !== undefined && !isRecord(preferences)) return fail("INVALID_PREFERENCES", "Stay preferences must be an object.", 422);
  const bedType = preferences === undefined || preferences.bedType === undefined ? undefined : preferences.bedType;
  const floor = preferences === undefined || preferences.floor === undefined ? undefined : preferences.floor;
  const arrivalNotes = preferences === undefined || preferences.arrivalNotes === undefined ? undefined : preferences.arrivalNotes;
  if ((bedType !== undefined && !["any", "king", "queen", "twin"].includes(String(bedType))) ||
      (floor !== undefined && !["any", "low", "high"].includes(String(floor))) ||
      (arrivalNotes !== undefined && (typeof arrivalNotes !== "string" || arrivalNotes.trim().length > 500)) ||
      (body.marketingConsent !== undefined && typeof body.marketingConsent !== "boolean")) {
    return fail("INVALID_PREFERENCES", "Choose valid bed/floor preferences, arrival notes up to 500 characters and an explicit marketing consent state.", 422);
  }
  if (bedType === undefined && floor === undefined && arrivalNotes === undefined && body.marketingConsent === undefined) return fail("EMPTY_UPDATE", "Provide at least one stay preference or a marketing consent choice.", 422);
  const userObjectId = new mongoose.Types.ObjectId(resolved.userId);
  const set: Record<string, unknown> = { updatedBy: userObjectId };
  if (bedType !== undefined) set["preferences.bedType"] = bedType;
  if (floor !== undefined) set["preferences.floor"] = floor;
  if (arrivalNotes !== undefined) set["preferences.arrivalNotes"] = arrivalNotes.trim();
  if (body.marketingConsent !== undefined) {
    set.marketingConsent = body.marketingConsent;
    set.marketingConsentAt = new Date();
    set.marketingConsentSource = "guest_preferences";
  }
  const profile = await GuestCRMProfile.findOneAndUpdate(
    { tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, guestUserId: userObjectId },
    { $set: set, $setOnInsert: { tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, guestUserId: userObjectId, label: "standard" } },
    { new: true, upsert: true, runValidators: true },
  ).select("preferences marketingConsent marketingConsentAt");
  await writeAuditLog({
    tenantId: resolved.property.tenantId, propertyId: resolved.property.propertyId, actorUserId: userObjectId,
    action: "guest.preferences_updated", resourceType: "guest_crm_profile", resourceId: profile._id.toString(), outcome: "success",
    metadata: { preferencesUpdated: preferences !== undefined, marketingConsentChanged: body.marketingConsent !== undefined, marketingConsent: body.marketingConsent ?? null },
  });
  return NextResponse.json({ data: { preferences: profile.preferences, marketingConsent: profile.marketingConsent, marketingConsentAt: profile.marketingConsentAt ?? null } }, { headers: { "Cache-Control": "private, no-store" } });
}
