import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import ShiftHandover from "@/models/ShiftHandover";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
async function resolve(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "booking:read" });
  if (!access.ok) return { response: fail("You do not have access to this property's shift handovers.", access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403) } as const;
  await dbConnect();
  return { session, access } as const;
}
export async function GET(_request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  const items = await ShiftHandover.find({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId })
    .select("shiftLabel shiftDate summary outstandingItems attendanceNotes status createdBy acknowledgedBy acknowledgedAt closedBy closedAt createdAt updatedAt")
    .sort({ shiftDate: -1, createdAt: -1 }).limit(60).lean();
  return NextResponse.json({ data: items }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const shiftLabel = typeof body.shiftLabel === "string" ? body.shiftLabel.trim() : "";
  const shiftDate = typeof body.shiftDate === "string" ? body.shiftDate : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const rawItems = Array.isArray(body.outstandingItems) ? body.outstandingItems : [];
  const rawAttendance = Array.isArray(body.attendanceNotes) ? body.attendanceNotes : [];
  if (rawAttendance.length > 30) return fail("A handover can record at most 30 attendance notes.", 422);
  const attendanceNotes: { staffName: string; status: "present" | "late" | "absent" | "leave"; note: string; recordedBy: mongoose.Types.ObjectId; recordedAt: Date }[] = [];
  for (const item of rawAttendance) {
    if (!isRecord(item) || typeof item.staffName !== "string" || item.staffName.trim().length < 2 || item.staffName.length > 80 ||
        !["present", "late", "absent", "leave"].includes(String(item.status)) ||
        (item.note !== undefined && (typeof item.note !== "string" || item.note.length > 300))) return fail("Attendance notes need a staff name, valid attendance status and a note up to 300 characters.", 422);
    attendanceNotes.push({ staffName: item.staffName.trim(), status: item.status as "present" | "late" | "absent" | "leave", note: typeof item.note === "string" ? item.note.trim() : "", recordedBy: new mongoose.Types.ObjectId(auth.session.user.id), recordedAt: new Date() });
  }
  if (shiftLabel.length < 2 || shiftLabel.length > 60 || !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ||
      !Number.isFinite(Date.parse(shiftDate + "T00:00:00Z")) || summary.length < 2 || summary.length > 2000 || rawItems.length > 50) {
    return fail("Provide a shift label, valid date, summary and at most 50 outstanding items.", 422);
  }
  const outstandingItems: { title: string; detail: string; priority: "low" | "normal" | "high" | "urgent"; completed: boolean }[] = [];
  for (const item of rawItems) {
    if (!isRecord(item) || typeof item.title !== "string" || item.title.trim().length < 2 || item.title.length > 120 ||
        (item.detail !== undefined && (typeof item.detail !== "string" || item.detail.length > 500)) ||
        (item.priority !== undefined && !["low", "normal", "high", "urgent"].includes(String(item.priority)))) {
      return fail("Each handover item must have a valid title, detail and priority.", 422);
    }
    const priority = item.priority === "low" || item.priority === "high" || item.priority === "urgent" ? item.priority : "normal";
    outstandingItems.push({ title: item.title.trim(), detail: typeof item.detail === "string" ? item.detail.trim() : "", priority, completed: false });
  }
  const handover = await ShiftHandover.create({
    tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, shiftLabel, shiftDate, summary,
    outstandingItems, attendanceNotes, createdBy: new mongoose.Types.ObjectId(auth.session.user.id),
  });
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: new mongoose.Types.ObjectId(auth.session.user.id), action: "operations.shift_handover.created", resourceType: "shift_handover", resourceId: handover._id.toString(), outcome: "success", metadata: { shiftLabel, shiftDate, outstandingCount: outstandingItems.length, attendanceCount: attendanceNotes.length } });
  return NextResponse.json({ data: handover }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
export async function PATCH(request: Request, context: Context) {
  const auth = await resolve(context);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.id !== "string" || !mongoose.isValidObjectId(body.id) || typeof body.updatedAt !== "string" || !Number.isFinite(new Date(body.updatedAt).getTime())) {
    return fail("Provide a handover id and the version timestamp.", 422);
  }
  const actorUserId = new mongoose.Types.ObjectId(auth.session.user.id);
  const versionFilter = { _id: new mongoose.Types.ObjectId(body.id), tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, updatedAt: new Date(body.updatedAt) };
  if (body.action === "complete_item" || body.action === "reopen_item") {
    if (!Number.isInteger(body.itemIndex) || Number(body.itemIndex) < 0 || Number(body.itemIndex) >= 50 || typeof body.completed !== "boolean") {
      return fail("Provide a valid checklist item index and completion state.", 422);
    }
    const itemIndex = Number(body.itemIndex);
    const updated = await ShiftHandover.findOneAndUpdate(
      { ...versionFilter, status: { $ne: "closed" }, [`outstandingItems.${itemIndex}`]: { $exists: true } },
      { $set: { [`outstandingItems.${itemIndex}.completed`]: body.completed } },
      { new: true, runValidators: true },
    );
    if (!updated) return fail("Handover changed, is closed, or the checklist item no longer exists. Refresh and try again.", 409);
    await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId, action: "operations.shift_handover.item_updated", resourceType: "shift_handover", resourceId: updated._id.toString(), outcome: "success", metadata: { itemIndex, completed: body.completed } });
    return NextResponse.json({ data: updated }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!["acknowledged", "closed"].includes(String(body.status))) return fail("Provide a valid next handover status.", 422);
  const filter: Record<string, unknown> = {
    ...versionFilter, status: body.status === "acknowledged" ? "open" : "acknowledged",
  };
  const now = new Date();
  const update = body.status === "acknowledged"
    ? { $set: { status: "acknowledged", acknowledgedBy: actorUserId, acknowledgedAt: now } }
    : { $set: { status: "closed", closedBy: actorUserId, closedAt: now } };
  const updated = await ShiftHandover.findOneAndUpdate(filter, update, { new: true, runValidators: true });
  if (!updated) return fail("Handover changed or is no longer eligible for this transition. Refresh and try again.", 409);
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId, action: "operations.shift_handover." + String(body.status), resourceType: "shift_handover", resourceId: updated._id.toString(), outcome: "success", metadata: { status: body.status } });
  return NextResponse.json({ data: updated }, { headers: { "Cache-Control": "private, no-store" } });
}
