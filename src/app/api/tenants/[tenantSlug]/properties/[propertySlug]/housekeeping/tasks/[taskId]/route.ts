import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord, readString } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Membership from "@/models/Membership";
import HousekeepingTask, { HOUSEKEEPING_TASK_STATUSES } from "@/models/HousekeepingTask";
import Notification from "@/models/Notification";
import AuditLog from "@/models/AuditLog";
import { synchronizePhysicalRoomOperationalStatus } from "@/lib/roomOperationalSync";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string; taskId: string }> };
const fail = (code: string, message: string, status: number) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required", 401);
  const { tenantSlug, propertySlug, taskId } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "inventory:housekeeping" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Housekeeping task management permission is required", 403);
  if (!mongoose.isValidObjectId(taskId)) return fail("INVALID_TASK_ID", "A valid task ID is required", 422);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required", 422);
  const allowed = ["open", "in_progress", "completed", "cancelled"];
  const status = body.status === undefined ? undefined : readString(body.status, { min: 4, max: 16 });
  const assignedTo = body.assignedTo === undefined ? undefined : body.assignedTo === "" || body.assignedTo === null ? null : readString(body.assignedTo, { min: 24, max: 24 });
  const dueAt = body.dueAt === undefined ? undefined : body.dueAt === "" || body.dueAt === null ? null : typeof body.dueAt === "string" ? new Date(body.dueAt) : undefined;
  if ((status !== undefined && (!status || !allowed.includes(status))) ||
      (body.assignedTo !== undefined && assignedTo !== null && (!assignedTo || !mongoose.isValidObjectId(assignedTo))) ||
      (body.dueAt !== undefined && dueAt !== null && (!dueAt || Number.isNaN(dueAt.getTime())))) {
    return fail("VALIDATION_ERROR", "Provide a valid task status, assignee or deadline", 422);
  }
  if (status === undefined && body.assignedTo === undefined && body.dueAt === undefined && !["inspection_item", "approve_inspection"].includes(String(body.action))) {
    return fail("EMPTY_UPDATE", "At least one task field must be updated", 422);
  }
  await dbConnect();
  const task = await HousekeepingTask.findOne({ _id: taskId, tenantId: access.tenantId, propertyId: access.propertyId });
  if (!task) return fail("TASK_NOT_FOUND", "Housekeeping task was not found in this property", 404);
  if (body.action === "inspection_item") {
    if (!Number.isInteger(body.itemIndex) || Number(body.itemIndex) < 0 || Number(body.itemIndex) >= task.inspectionChecklist.length || typeof body.checked !== "boolean") {
      return fail("VALIDATION_ERROR", "Provide a valid inspection checklist item and checked state", 422);
    }
    const item = task.inspectionChecklist[Number(body.itemIndex)];
    if (!item) return fail("CHECKLIST_ITEM_NOT_FOUND", "Inspection checklist item was not found", 404);
    if (task.status === "completed") return fail("INSPECTION_ALREADY_COMPLETED", "Completed inspections are immutable.", 409);
    item.checked = body.checked;
    item.checkedBy = body.checked ? new mongoose.Types.ObjectId(session.user.id) : undefined;
    item.checkedAt = body.checked ? new Date() : undefined;
    task.inspectionNotes = "";
    task.inspectionApprovedAt = undefined;
    task.inspectionApprovedBy = undefined;
    await task.save();
    await AuditLog.create({ tenantId: access.tenantId, propertyId: access.propertyId, actorUserId: new mongoose.Types.ObjectId(session.user.id), action: "housekeeping.inspection_item_updated", resourceType: "housekeeping_task", resourceId: task._id.toString(), outcome: "success", metadata: { itemIndex: Number(body.itemIndex), checked: body.checked } });
    return NextResponse.json({ data: task }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (body.action === "approve_inspection") {
    const approval = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "property:update" });
    if (!approval.ok || !approval.propertyId?.equals(access.propertyId)) return fail("INSPECTION_APPROVAL_REQUIRED", "Only a property owner or manager can approve room inspections.", 403);
    if (!task.inspectionChecklist.length || task.inspectionChecklist.some((item) => !item.checked)) return fail("INSPECTION_INCOMPLETE", "Complete every inspection item before approval.", 409);
    task.inspectionNotes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : task.inspectionNotes ?? "";
    task.inspectionApprovedBy = new mongoose.Types.ObjectId(session.user.id);
    task.inspectionApprovedAt = new Date();
    await task.save();
    await AuditLog.create({ tenantId: access.tenantId, propertyId: access.propertyId, actorUserId: new mongoose.Types.ObjectId(session.user.id), action: "housekeeping.inspection_approved", resourceType: "housekeeping_task", resourceId: task._id.toString(), outcome: "success", metadata: { checklistItems: task.inspectionChecklist.length, notesLength: task.inspectionNotes.length } });
    return NextResponse.json({ data: task }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (assignedTo) {
    const member = await Membership.findOne({
      tenantId: access.tenantId, userId: new mongoose.Types.ObjectId(assignedTo), status: "active",
      role: { $in: ["tenant_owner", "property_manager", "housekeeping"] },
      $or: [{ role: "tenant_owner" }, { propertyIds: access.propertyId }],
    }).select("_id").lean();
    if (!member) return fail("INVALID_ASSIGNEE", "Assignee must be an active member assigned to this property", 422);
  }
  const sessionDb = await mongoose.startSession();
  try {
    await sessionDb.withTransaction(async () => {
      const current = await HousekeepingTask.findOne({
        _id: taskId, tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
      }).session(sessionDb);
      if (!current) throw new Error("TASK_NOT_FOUND");
      const before = { status: current.status, assignedTo: current.assignedTo?.toString() ?? null, dueAt: current.dueAt?.toISOString() ?? null };
      if (status === "completed" && current.inspectionChecklist.length > 0 && !current.inspectionApprovedAt) {
        throw new Error("INSPECTION_APPROVAL_REQUIRED");
      }
      if (status !== undefined && status !== current.status) {
        current.status = status as (typeof HOUSEKEEPING_TASK_STATUSES)[number];
        current.statusHistory.push({ status: current.status, changedBy: new mongoose.Types.ObjectId(session.user.id), changedAt: new Date() });
      }
      if (body.assignedTo !== undefined) current.assignedTo = assignedTo ? new mongoose.Types.ObjectId(assignedTo) : undefined;
      if (body.dueAt !== undefined) current.dueAt = dueAt ?? undefined;
      current.completedAt = current.status === "completed" ? current.completedAt ?? new Date() : undefined;
      if (!current.physicalRoomId) throw new Error("TASK_ROOM_MISSING");
      await current.save({ session: sessionDb });
      const previousAssignee = before.assignedTo;
      const nextAssignee = current.assignedTo?.toString() ?? null;
      if (nextAssignee && nextAssignee !== previousAssignee) {
        await Notification.create([{
          recipientUserId: current.assignedTo!,
          tenantId: access.tenantId,
          propertyId: access.propertyId as mongoose.Types.ObjectId,
          type: "system",
          title: "Housekeeping task assigned",
          body: current.title,
          href: "/workspace/housekeeping",
          dedupeKey: "housekeeping-assigned:" + current._id.toString() + ":" + nextAssignee + ":" + Date.now().toString(),
        }], { session: sessionDb });
      }
      await synchronizePhysicalRoomOperationalStatus({
        tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
        physicalRoomId: current.physicalRoomId, actorUserId: new mongoose.Types.ObjectId(session.user.id),
        session: sessionDb, source: "housekeeping_task",
      });
      await AuditLog.create([{
        tenantId: access.tenantId, propertyId: access.propertyId as mongoose.Types.ObjectId,
        actorUserId: new mongoose.Types.ObjectId(session.user.id),
        action: "housekeeping.task.updated", resourceType: "housekeeping_task",
        resourceId: current._id.toString(), outcome: "success",
        metadata: { before, after: { status: current.status, assignedTo: current.assignedTo?.toString() ?? null, dueAt: current.dueAt?.toISOString() ?? null } },
      }], { session: sessionDb });
      Object.assign(task, current.toObject());
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    if (error instanceof Error && error.message === "TASK_NOT_FOUND") return fail("TASK_NOT_FOUND", "Housekeeping task was not found in this property", 404);
    if (error instanceof Error && error.message === "INSPECTION_APPROVAL_REQUIRED") return fail("INSPECTION_APPROVAL_REQUIRED", "A property owner or manager must approve the completed inspection before the room can be marked ready.", 409);
    console.error("Housekeeping task update failed", error);
    return fail("TASK_UPDATE_FAILED", "Unable to update the task and room state atomically. Refresh and retry.", 503);
  } finally {
    await sessionDb.endSession();
  }
  return NextResponse.json({ data: task });
}
