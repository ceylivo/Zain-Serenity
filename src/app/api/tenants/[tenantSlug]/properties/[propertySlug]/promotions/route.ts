import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString, readInteger } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Promotion from "@/models/Promotion";
import RoomType from "@/models/RoomType";
import RatePlan from "@/models/RatePlan";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };

function error(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

async function access(context: Context, userId: string) {
  const { tenantSlug, propertySlug } = await context.params;
  const result = await resolveTenantAccess({
    userId, tenantSlug, propertySlug, permission: "promotion:manage",
  });
  return result.ok && result.propertyId
    ? { tenantSlug, propertySlug, tenantId: result.tenantId, propertyId: result.propertyId }
    : null;
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return error("UNAUTHENTICATED", "Authentication required", 401);
  const scope = await access(context, session.user.id);
  if (!scope) return error("FORBIDDEN", "Promotion management permission is required.", 403);
  await dbConnect();
  const promotions = await Promotion.find({ tenantId: scope.tenantId, propertyId: scope.propertyId })
    .select("code name description status discountType value maxDiscount minimumSubtotal currency startsAt endsAt usageLimit redemptionCount roomTypeIds ratePlanIds createdAt updatedAt")
    .sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json({ data: promotions }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return error("UNAUTHENTICATED", "Authentication required", 401);
  const scope = await access(context, session.user.id);
  if (!scope) return error("FORBIDDEN", "Promotion management permission is required.", 403);

  let body: unknown;
  try { body = await request.json(); } catch { return error("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return error("VALIDATION_ERROR", "A JSON object is required.", 422);

  const code = readString(body.code, { min: 3, max: 32 })?.toUpperCase() ?? null;
  const name = readString(body.name, { min: 2, max: 120 });
  const description = body.description === undefined ? "" : readString(body.description, { max: 500 });
  const discountType = body.discountType;
  const value = typeof body.value === "number" ? body.value : Number.NaN;
  const maxDiscount = body.maxDiscount === undefined || body.maxDiscount === "" ? undefined : Number(body.maxDiscount);
  const minimumSubtotal = body.minimumSubtotal === undefined || body.minimumSubtotal === "" ? 0 : Number(body.minimumSubtotal);
  const currency = readString(body.currency, { min: 3, max: 3 })?.toUpperCase() ?? null;
  const startsAt = typeof body.startsAt === "string" ? new Date(body.startsAt) : new Date(Number.NaN);
  const endsAt = typeof body.endsAt === "string" ? new Date(body.endsAt) : new Date(Number.NaN);
  const usageLimit = body.usageLimit === undefined || body.usageLimit === "" ? undefined : readInteger(body.usageLimit, { min: 1, max: 1_000_000 });
  const roomTypeIds = body.roomTypeIds === undefined ? [] : body.roomTypeIds;
  const ratePlanIds = body.ratePlanIds === undefined ? [] : body.ratePlanIds;

  if (!code || !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) || !name || description === null ||
      (discountType !== "percentage" && discountType !== "fixed") ||
      !Number.isFinite(value) || value <= 0 || (discountType === "percentage" && value > 100) ||
      (maxDiscount !== undefined && (!Number.isFinite(maxDiscount) || maxDiscount < 0)) ||
      !Number.isFinite(minimumSubtotal) || minimumSubtotal < 0 ||
      !currency || !/^[A-Z]{3}$/.test(currency) ||
      !Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt ||
      (body.usageLimit !== undefined && body.usageLimit !== "" && usageLimit === null) ||
      !Array.isArray(roomTypeIds) || roomTypeIds.length > 100 ||
      !roomTypeIds.every((id) => typeof id === "string" && mongoose.isValidObjectId(id)) ||
      !Array.isArray(ratePlanIds) || ratePlanIds.length > 100 ||
      !ratePlanIds.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))) {
    return error("VALIDATION_ERROR", "Provide a valid code, discount, currency, schedule and optional eligible room/rate-plan IDs.", 422);
  }

  await dbConnect();
  const [rooms, rates] = await Promise.all([
    roomTypeIds.length ? RoomType.countDocuments({ _id: { $in: roomTypeIds }, tenantId: scope.tenantId, propertyId: scope.propertyId }) : Promise.resolve(0),
    ratePlanIds.length ? RatePlan.countDocuments({ _id: { $in: ratePlanIds }, tenantId: scope.tenantId, propertyId: scope.propertyId }) : Promise.resolve(0),
  ]);
  if (rooms !== roomTypeIds.length || rates !== ratePlanIds.length) {
    return error("INVALID_SCOPE", "Every eligible room type and rate plan must belong to this property.", 422);
  }

  try {
    const [promotion] = await Promotion.create([{
      tenantId: scope.tenantId, propertyId: scope.propertyId,
      code, name, description: description ?? "", status: "active",
      discountType, value, maxDiscount, minimumSubtotal, currency,
      startsAt, endsAt, usageLimit: usageLimit ?? undefined, redemptionCount: 0,
      roomTypeIds: roomTypeIds.map((id: string) => new mongoose.Types.ObjectId(id)),
      ratePlanIds: ratePlanIds.map((id: string) => new mongoose.Types.ObjectId(id)),
      createdByUserId: new mongoose.Types.ObjectId(session.user.id),
    }]);
    await AuditLog.create({
      tenantId: scope.tenantId, propertyId: scope.propertyId,
      actorUserId: new mongoose.Types.ObjectId(session.user.id),
      action: "promotion.created", resourceType: "promotion",
      resourceId: promotion._id.toString(), outcome: "success",
    });
    return NextResponse.json({ data: promotion }, { status: 201 });
  } catch (cause) {
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === 11000) {
      return error("PROMOTION_CODE_EXISTS", "A promotion with this code already exists for this property.", 409);
    }
    console.error("Promotion creation failed", cause);
    return error("PROMOTION_CREATE_FAILED", "Unable to create promotion.", 500);
  }
}

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return error("UNAUTHENTICATED", "Authentication required", 401);
  const scope = await access(context, session.user.id);
  if (!scope) return error("FORBIDDEN", "Promotion management permission is required.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.id !== "string" || !mongoose.isValidObjectId(body.id) ||
      !["active", "paused", "archived"].includes(String(body.status))) {
    return error("VALIDATION_ERROR", "Provide a valid promotion ID and status (active, paused or archived).", 422);
  }
  await dbConnect();
  const promotion = await Promotion.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(body.id), tenantId: scope.tenantId, propertyId: scope.propertyId },
    { $set: { status: body.status } },
    { new: true, runValidators: true },
  );
  if (!promotion) return error("PROMOTION_NOT_FOUND", "Promotion was not found for this property.", 404);
  await AuditLog.create({
    tenantId: scope.tenantId, propertyId: scope.propertyId,
    actorUserId: new mongoose.Types.ObjectId(session.user.id),
    action: `promotion.${body.status}`, resourceType: "promotion",
    resourceId: promotion._id.toString(), outcome: "success",
  });
  return NextResponse.json({ data: promotion });
}
