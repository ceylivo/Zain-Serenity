import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import PhysicalRoom from "@/models/PhysicalRoom";
import Membership from "@/models/Membership";
import MaintenanceWorkOrder, { MAINTENANCE_CATEGORIES, MAINTENANCE_PRIORITIES } from "@/models/MaintenanceWorkOrder";
import { toMinorUnits, fromMinorUnits } from "@/lib/money";
import AuditLog from "@/models/AuditLog";
import { synchronizePhysicalRoomOperationalStatus } from "@/lib/roomOperationalSync";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

async function validAssignee(userId: string, tenantId: mongoose.Types.ObjectId, propertyId: mongoose.Types.ObjectId) {
  if (!mongoose.isValidObjectId(userId)) return false;
  const member = await Membership.findOne({
    tenantId, userId: new mongoose.Types.ObjectId(userId), status: "active",
    role: { $in: ["tenant_owner", "property_manager", "housekeeping"] },
    $or: [{ role: "tenant_owner" }, { propertyIds: propertyId }],
  }).select("_id").lean();
  return Boolean(member);
}

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:read" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Maintenance access denied", 403);
  await dbConnect();
  const orders = await MaintenanceWorkOrder.find({ tenantId: access.tenantId, propertyId: access.propertyId })
    .sort({ dueAt: 1, createdAt: -1 }).limit(200).lean();
  return NextResponse.json({ data: orders.map((order) => ({
    id: order._id.toString(), physicalRoomId: order.physicalRoomId?.toString() ?? null,
    title: order.title, description: order.description, category: order.category ?? "other",
    estimatedCost: order.estimatedCostMinor === undefined ? null : fromMinorUnits(order.estimatedCostMinor, order.costCurrency ?? "PKR"),
    actualCost: order.actualCostMinor === undefined ? null : fromMinorUnits(order.actualCostMinor, order.costCurrency ?? "PKR"),
    costCurrency: order.costCurrency ?? "PKR", issueFingerprint: order.issueFingerprint, repeatIssueCount: order.repeatIssueCount ?? 0,
    relatedWorkOrderCount: order.relatedWorkOrderIds?.length ?? 0, resolutionNotes: order.resolutionNotes ?? "",
    media: (order.media ?? []).map((item) => ({ phase: item.phase, url: item.url, mimeType: item.mimeType, sizeBytes: item.sizeBytes, uploadedAt: item.uploadedAt })),
    resolutionApprovedAt: order.resolutionApprovedAt ?? null, priority: order.priority, status: order.status,
    dueAt: order.dueAt ?? null, assignedTo: order.assignedTo?.toString() ?? null,
    createdBy: order.createdBy.toString(), completedAt: order.completedAt ?? null,
    statusHistory: (order.statusHistory ?? []).map((entry) => ({ status: entry.status, changedBy: entry.changedBy.toString(), changedAt: entry.changedAt, note: entry.note ?? "" })),
    createdAt: order.createdAt, updatedAt: order.updatedAt,
  })) });
}

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:manage" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Maintenance management permission is required", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required", 422);
  const title = readString(body.title, { min: 3, max: 120 });
  const description = body.description === undefined ? "" : readString(body.description, { max: 2000 });
  const physicalRoomId = body.physicalRoomId === undefined || body.physicalRoomId === "" ? undefined : readString(body.physicalRoomId, { min: 24, max: 24 });
  const assignedTo = body.assignedTo === undefined || body.assignedTo === "" ? undefined : readString(body.assignedTo, { min: 24, max: 24 });
  const priority = body.priority === undefined ? "normal" : readString(body.priority, { min: 3, max: 10 });
  const category = body.category === undefined ? "other" : readString(body.category, { min: 3, max: 20 });
  const costCurrency = body.costCurrency === undefined ? "PKR" : readString(body.costCurrency, { min: 3, max: 3 })?.toUpperCase();
  let estimatedCostMinor: number | undefined;
  try {
    if (body.estimatedCost !== undefined && body.estimatedCost !== null && body.estimatedCost !== "") {
      if (!costCurrency) throw new RangeError("A valid currency is required.");
      estimatedCostMinor = toMinorUnits(String(body.estimatedCost), costCurrency);
      if (estimatedCostMinor < 0) throw new RangeError("Estimated cost cannot be negative.");
    }
  } catch { return fail("VALIDATION_ERROR", "Estimated cost must be a valid non-negative amount for the selected currency.", 422); }
  const dueAt = body.dueAt === undefined || body.dueAt === "" ? undefined : typeof body.dueAt === "string" ? new Date(body.dueAt) : null;
  if (!title || description === null || (physicalRoomId && !mongoose.isValidObjectId(physicalRoomId)) ||
      (assignedTo && !mongoose.isValidObjectId(assignedTo)) || !priority || !MAINTENANCE_PRIORITIES.includes(priority as (typeof MAINTENANCE_PRIORITIES)[number]) ||
      !category || !MAINTENANCE_CATEGORIES.includes(category as (typeof MAINTENANCE_CATEGORIES)[number]) || !costCurrency || !/^[A-Z]{3}$/.test(costCurrency) ||
      (dueAt !== undefined && (dueAt === null || Number.isNaN(dueAt.getTime())))) {
    return fail("VALIDATION_ERROR", "Provide a title, valid priority and optional room, assignee and deadline", 422);
  }
  await dbConnect();
  if (physicalRoomId) {
    const room = await PhysicalRoom.findOne({ _id: physicalRoomId, tenantId: access.tenantId, propertyId: access.propertyId }).select("_id").lean();
    if (!room) return fail("ROOM_NOT_FOUND", "Physical room does not belong to this property", 404);
  }
  if (assignedTo && !(await validAssignee(assignedTo, access.tenantId, access.propertyId))) {
    return fail("INVALID_ASSIGNEE", "Assignee must be an active owner, property manager or housekeeping member assigned to this property", 422);
  }
  const sessionDb = await mongoose.startSession();
  let createdOrder: Record<string, unknown> | null = null;
  try {
    await sessionDb.withTransaction(async () => {
      const issueFingerprint = `${category}:${physicalRoomId ?? "property"}:${title.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120)}`;
      const priorIssues = await MaintenanceWorkOrder.find({ tenantId: access.tenantId, propertyId: access.propertyId, issueFingerprint })
        .sort({ createdAt: -1 }).limit(10).select("_id").session(sessionDb).lean();
      const [order] = await MaintenanceWorkOrder.create([{
        tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
        physicalRoomId: physicalRoomId ? new mongoose.Types.ObjectId(physicalRoomId) : undefined,
        title, description: description ?? "", category: category as (typeof MAINTENANCE_CATEGORIES)[number],
        estimatedCostMinor, costCurrency, issueFingerprint, repeatIssueCount: priorIssues.length,
        relatedWorkOrderIds: priorIssues.map((item) => item._id), media: [], priority: priority as (typeof MAINTENANCE_PRIORITIES)[number], dueAt,
        assignedTo: assignedTo ? new mongoose.Types.ObjectId(assignedTo) : undefined,
        createdBy: new mongoose.Types.ObjectId(session.user.id),
        statusHistory: [{ status: "open", changedBy: new mongoose.Types.ObjectId(session.user.id), changedAt: new Date(), note: "Work order created" }],
      }], { session: sessionDb });
      if (order.physicalRoomId) {
        await synchronizePhysicalRoomOperationalStatus({
          tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
          physicalRoomId: order.physicalRoomId, actorUserId: new mongoose.Types.ObjectId(session.user.id),
          session: sessionDb, source: "maintenance_work_order",
        });
      }
      await AuditLog.create([{
        tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "maintenance.work_order.created", resourceType: "maintenance_work_order",
        resourceId: order._id.toString(), outcome: "success",
        metadata: { physicalRoomId: physicalRoomId ?? null, priority, category, estimatedCostMinor: estimatedCostMinor ?? null, costCurrency, repeatIssueCount: priorIssues.length, relatedWorkOrderIds: priorIssues.map((item) => item._id.toString()), assignedTo: assignedTo ?? null, dueAt: dueAt?.toISOString() ?? null },
      }], { session: sessionDb });
      createdOrder = order.toObject() as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    console.error("Maintenance work order creation failed", error);
    return fail("WORK_ORDER_CREATE_FAILED", "Unable to create the work order and update room state atomically. Refresh and retry.", 503);
  } finally {
    await sessionDb.endSession();
  }
  return NextResponse.json({ data: createdOrder }, { status: 201 });
}
