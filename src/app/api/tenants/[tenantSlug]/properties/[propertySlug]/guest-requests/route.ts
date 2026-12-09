import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import dbConnect from "@/lib/dbConnect";
import GuestServiceRequest, { GUEST_REQUEST_STATUSES, type GuestRequestStatus } from "@/models/GuestServiceRequest";
import Notification from "@/models/Notification";
import Membership from "@/models/Membership";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function GET(_request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "message:read" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Guest request access denied.", 403);
  await dbConnect();
  const requests = await GuestServiceRequest.find({ tenantId: access.tenantId, propertyId: access.propertyId })
    .sort({ status: 1, createdAt: -1 }).limit(100).lean();
  return NextResponse.json({ data: requests.map((item) => ({
    id: item._id.toString(), bookingId: item.bookingId.toString(),
    category: item.category, title: item.title, description: item.description, requestedChanges: item.requestedChanges ?? null,
    latestStaffNote: [...(item.statusHistory ?? [])].reverse().find((entry) => entry.note)?.note ?? null, status: item.status,
    assignedTo: item.assignedTo?.toString() ?? null, createdAt: item.createdAt, updatedAt: item.updatedAt,
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "message:reply" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Guest request management permission is required.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const value = body as Record<string, unknown>;
  const requestId = typeof value.requestId === "string" ? value.requestId : "";
  const status = typeof value.status === "string" ? value.status : "";
  const note = typeof value.note === "string" ? value.note.trim() : "";
  if (!mongoose.isValidObjectId(requestId) || !(GUEST_REQUEST_STATUSES as readonly string[]).includes(status) || note.length > 500) return fail("VALIDATION_ERROR", "Provide a valid request ID, status and optional note up to 500 characters.", 422);
  await dbConnect();
  const current = await GuestServiceRequest.findOne({ _id: new mongoose.Types.ObjectId(requestId), tenantId: access.tenantId, propertyId: access.propertyId }).select("status").lean();
  if (!current) return fail("NOT_FOUND", "Guest service request not found.", 404);
  const allowedTransitions: Record<string, string[]> = {
    open: ["in_progress", "resolved", "closed"],
    in_progress: ["resolved", "closed"],
    resolved: ["closed"],
    closed: [],
  };
  if (!allowedTransitions[current.status]?.includes(status)) return fail("INVALID_TRANSITION", "This request cannot move from its current status to the selected status.", 409);
  if (["resolved", "closed"].includes(status) && note.length < 2) return fail("RESPONSE_REQUIRED", "Add a guest-visible response note before resolving or closing a request.", 422);
  let assignedTo: mongoose.Types.ObjectId | undefined;
  if (value.assignedTo !== undefined) {
    if (typeof value.assignedTo !== "string" || !mongoose.isValidObjectId(value.assignedTo)) return fail("INVALID_ASSIGNEE", "A valid member ID is required.", 422);
    const member = await Membership.findOne({
      tenantId: access.tenantId, userId: new mongoose.Types.ObjectId(value.assignedTo), status: "active",
      $or: [{ role: "tenant_owner" }, { propertyIds: access.propertyId }],
    }).select("_id").lean();
    if (!member) return fail("INVALID_ASSIGNEE", "Assignee must be an active member assigned to this property.", 422);
    assignedTo = new mongoose.Types.ObjectId(value.assignedTo);
  }
  const nextStatus = status as GuestRequestStatus;
  const updated = await GuestServiceRequest.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(requestId), tenantId: access.tenantId, propertyId: access.propertyId, status: current.status },
    {
      $set: { status: nextStatus, ...(value.assignedTo !== undefined && assignedTo ? { assignedTo } : {}) },
      $push: { statusHistory: { status: nextStatus, changedBy: session.user.id, changedAt: new Date(), ...(note ? { note } : {}) } },
    },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) return fail("CONCURRENT_UPDATE", "This request changed in another session. Refresh and try again.", 409);
  await Notification.create({
    recipientUserId: new mongoose.Types.ObjectId(updated.guestUserId), tenantId: access.tenantId, propertyId: access.propertyId,
    type: "system", title: "Your service request was updated",
    body: "Request status: " + status.replaceAll("_", " "),
    href: "/my-bookings/" + updated.bookingId.toString() + "/passport",
    dedupeKey: "guest-request-status:" + updated._id.toString() + ":" + updated.updatedAt.getTime(),
  });
  await writeAuditLog({
    actorUserId: new mongoose.Types.ObjectId(session.user.id), tenantId: access.tenantId, propertyId: access.propertyId,
    action: "guest_service_request.updated", resourceType: "guest_service_request", resourceId: requestId, outcome: "success",
    metadata: { fromStatus: current.status, toStatus: status, assignmentChanged: value.assignedTo !== undefined },
  });
  return NextResponse.json({ data: { id: updated._id.toString(), status: updated.status, assignedTo: updated.assignedTo?.toString() ?? null } }, { headers: { "Cache-Control": "private, no-store" } });
}
