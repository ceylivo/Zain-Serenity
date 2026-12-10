import { NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import Membership from "@/models/Membership";
import Notification from "@/models/Notification";
import Property from "@/models/Property";

export const runtime = "nodejs";
export const maxDuration = 30;

const BATCH_LIMIT = 500;
const DUE_SOON_WINDOW_MS = 2 * 60 * 60_000;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "") ?? "";
  if (!secret || !supplied) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

type DeadlineCandidate = {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  assignedTo?: mongoose.Types.ObjectId;
  dueAt?: Date;
  title: string;
};

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "A valid scheduler credential is required." } }, { status: 401 });
  }

  await dbConnect();
  const now = new Date();
  const horizon = new Date(now.getTime() + DUE_SOON_WINDOW_MS);
  const [housekeeping, maintenance] = await Promise.all([
    HousekeepingTask.find({ status: { $in: ["open", "in_progress"] }, dueAt: { $lte: horizon } })
      .select("_id tenantId propertyId assignedTo dueAt title")
      .sort({ dueAt: 1, _id: 1 }).limit(BATCH_LIMIT).lean(),
    MaintenanceWorkOrder.find({ status: { $in: ["open", "in_progress", "blocked"] }, dueAt: { $lte: horizon } })
      .select("_id tenantId propertyId assignedTo dueAt title")
      .sort({ dueAt: 1, _id: 1 }).limit(BATCH_LIMIT).lean(),
  ]);

  const candidates: { kind: "housekeeping" | "maintenance"; item: DeadlineCandidate }[] = [
    ...housekeeping.map(item => ({ kind: "housekeeping" as const, item })),
    ...maintenance.map(item => ({ kind: "maintenance" as const, item })),
  ].filter(entry => mongoose.isValidObjectId(entry.item.tenantId) && mongoose.isValidObjectId(entry.item.propertyId) && entry.item.dueAt instanceof Date && Number.isFinite(entry.item.dueAt.getTime()));

  if (!candidates.length) {
    return NextResponse.json({ data: { scanned: 0, notificationsUpserted: 0 } }, { headers: { "Cache-Control": "no-store" } });
  }

  const propertyIds = [...new Set(candidates.map(({ item }) => item.propertyId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const tenantIds = [...new Set(candidates.map(({ item }) => item.tenantId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const [properties, memberships] = await Promise.all([
    Property.find({ _id: { $in: propertyIds }, tenantId: { $in: tenantIds }, status: "active" }).select("_id tenantId slug").lean(),
    Membership.find({ tenantId: { $in: tenantIds }, status: "active" }).select("tenantId userId role propertyIds").lean(),
  ]);
  const propertyMap = new Map(properties.map(property => [property._id.toString(), property]));
  const operations = [];

  for (const { kind, item } of candidates) {
    const property = propertyMap.get(item.propertyId.toString());
    if (!property || property.tenantId.toString() !== item.tenantId.toString() || !item.dueAt) continue;
    const dueAt = item.dueAt;
    const overdue = dueAt.getTime() < now.getTime();
    const alertType = overdue ? "overdue" : "due_soon";
    const recipientIds = new Set<string>();

    for (const member of memberships) {
      if (member.tenantId.toString() !== item.tenantId.toString()) continue;
      const assigned = Boolean(item.assignedTo && member.userId.equals(item.assignedTo));
      const scoped = member.role === "tenant_owner" || (member.propertyIds ?? []).some(id => id.equals(item.propertyId));
      if (member.role === "tenant_owner" || (member.role === "property_manager" && scoped) || (assigned && scoped)) {
        recipientIds.add(member.userId.toString());
      }
    }

    for (const recipient of recipientIds) {
      const recipientUserId = new mongoose.Types.ObjectId(recipient);
      const dedupeKey = `ops-deadline:${kind}:${item._id.toString()}:${dueAt.getTime()}:${alertType}`;
      const label = kind === "housekeeping" ? "housekeeping task" : "maintenance work order";
      const title = overdue ? `Overdue ${label}` : `${label[0].toUpperCase() + label.slice(1)} due soon`;
      const body = overdue
        ? `${item.title} is past its due time. Review the task and update its status.`
        : `${item.title} is due within the next two hours. Review the task and plan the work.`;
      const href = kind === "housekeeping"
        ? `/workspace/housekeeping?tenantSlug=${encodeURIComponent(property.tenantId.toString())}&propertySlug=${encodeURIComponent(property.slug)}`
        : `/workspace/maintenance?tenantSlug=${encodeURIComponent(property.tenantId.toString())}&propertySlug=${encodeURIComponent(property.slug)}`;

      operations.push({
        updateOne: {
          filter: { tenantId: item.tenantId, propertyId: item.propertyId, recipientUserId, dedupeKey },
          update: { $setOnInsert: {
            tenantId: item.tenantId, propertyId: item.propertyId, recipientUserId,
            type: "system", title, body, href, dedupeKey, readAt: null, createdAt: now,
          } },
          upsert: true,
        },
      });
    }
  }

  if (operations.length) await Notification.bulkWrite(operations, { ordered: false });
  return NextResponse.json({
    data: {
      scanned: candidates.length,
      housekeepingScanned: housekeeping.length,
      maintenanceScanned: maintenance.length,
      notificationTargets: operations.length,
      notificationsUpserted: operations.length,
      batchLimitPerCategory: BATCH_LIMIT,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
