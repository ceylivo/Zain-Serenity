import { NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import HousekeepingTask from "@/models/HousekeepingTask";
import MaintenanceWorkOrder from "@/models/MaintenanceWorkOrder";
import Membership from "@/models/Membership";
import Notification from "@/models/Notification";
import Property from "@/models/Property";
import Tenant from "@/models/Tenant";

export const runtime = "nodejs";
export const maxDuration = 30;

const BATCH_LIMIT = 500;
const DUE_SOON_WINDOW_MS = 2 * 60 * 60_000;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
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
  dueAt: Date;
  title: string;
  alertType: "due_soon" | "overdue";
};

function deadlineFilter<T extends "open" | "in_progress" | "blocked">(now: Date, horizon: Date, statuses: T[]) {
  return {
    status: { $in: statuses },
    dueAt: { $lte: horizon },
    $expr: {
      $or: [
        { $and: [{ $gt: ["$dueAt", now] }, { $ne: ["$dueSoonAlertedFor", "$dueAt"] }] },
        { $and: [{ $lte: ["$dueAt", now] }, { $ne: ["$overdueAlertedFor", "$dueAt"] }] },
      ],
    },
  };
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "A valid scheduler credential is required." } }, { status: 401 });
  }

  await dbConnect();
  const now = new Date();
  const horizon = new Date(now.getTime() + DUE_SOON_WINDOW_MS);
  const [housekeeping, maintenance] = await Promise.all([
    HousekeepingTask.find(deadlineFilter(now, horizon, ["open", "in_progress"]))
      .select("_id tenantId propertyId assignedTo dueAt title")
      .sort({ dueAt: 1, _id: 1 }).limit(BATCH_LIMIT).lean(),
    MaintenanceWorkOrder.find(deadlineFilter(now, horizon, ["open", "in_progress", "blocked"]))
      .select("_id tenantId propertyId assignedTo dueAt title")
      .sort({ dueAt: 1, _id: 1 }).limit(BATCH_LIMIT).lean(),
  ]);

  const candidates: { kind: "housekeeping" | "maintenance"; item: DeadlineCandidate }[] = [
    ...housekeeping.flatMap(item => item.dueAt instanceof Date && Number.isFinite(item.dueAt.getTime()) ? [{
      kind: "housekeeping" as const,
      item: { ...item, dueAt: item.dueAt, alertType: item.dueAt.getTime() < now.getTime() ? "overdue" as const : "due_soon" as const },
    }] : []),
    ...maintenance.flatMap(item => item.dueAt instanceof Date && Number.isFinite(item.dueAt.getTime()) ? [{
      kind: "maintenance" as const,
      item: { ...item, dueAt: item.dueAt, alertType: item.dueAt.getTime() < now.getTime() ? "overdue" as const : "due_soon" as const },
    }] : []),
  ].filter(entry => mongoose.isValidObjectId(entry.item.tenantId) && mongoose.isValidObjectId(entry.item.propertyId));

  if (!candidates.length) {
    return NextResponse.json({ data: { scanned: 0, notificationsUpserted: 0 } }, { headers: { "Cache-Control": "no-store" } });
  }

  const propertyIds = [...new Set(candidates.map(({ item }) => item.propertyId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const tenantIds = [...new Set(candidates.map(({ item }) => item.tenantId.toString()))].map(id => new mongoose.Types.ObjectId(id));
  const [properties, tenants, memberships] = await Promise.all([
    Property.find({ _id: { $in: propertyIds }, tenantId: { $in: tenantIds }, status: "active" }).select("_id tenantId slug").lean(),
    Tenant.find({ _id: { $in: tenantIds }, status: "active" }).select("_id slug").lean(),
    Membership.find({ tenantId: { $in: tenantIds }, status: "active" }).select("tenantId userId role propertyIds").lean(),
  ]);
  const propertyMap = new Map(properties.map(property => [property._id.toString(), property]));
  const tenantMap = new Map(tenants.map(tenant => [tenant._id.toString(), tenant]));
  const operations: Parameters<typeof Notification.bulkWrite>[0] = [];
  const housekeepingClaims: Parameters<typeof HousekeepingTask.bulkWrite>[0] = [];
  const maintenanceClaims: Parameters<typeof MaintenanceWorkOrder.bulkWrite>[0] = [];

  for (const { kind, item } of candidates) {
    const property = propertyMap.get(item.propertyId.toString());
    const tenant = tenantMap.get(item.tenantId.toString());
    if (!property || !tenant || property.tenantId.toString() !== item.tenantId.toString()) continue;
    const recipientIds = new Set<string>();

    for (const member of memberships) {
      if (member.tenantId.toString() !== item.tenantId.toString()) continue;
      const assigned = Boolean(item.assignedTo && member.userId.equals(item.assignedTo));
      const propertyScoped = (member.propertyIds ?? []).some(id => id.equals(item.propertyId));
      if (member.role === "tenant_owner" || (member.role === "property_manager" && propertyScoped) || (assigned && propertyScoped)) {
        recipientIds.add(member.userId.toString());
      }
    }


    const overdue = item.alertType === "overdue";
    const dedupeKey = `ops-deadline:${kind}:${item._id.toString()}:${item.dueAt.getTime()}:${item.alertType}`;
    const label = kind === "housekeeping" ? "housekeeping task" : "maintenance work order";
    const title = overdue ? `Overdue ${label}` : `${label.charAt(0).toUpperCase() + label.slice(1)} due soon`;
    const body = overdue
      ? `${item.title} is past its due time. Review the task and update its status.`
      : `${item.title} is due within the next two hours. Review the task and plan the work.`;
    const query = `?tenantSlug=${encodeURIComponent(tenant.slug)}&propertySlug=${encodeURIComponent(property.slug)}`;
    const href = (kind === "housekeeping" ? "/workspace/housekeeping" : "/workspace/maintenance") + query;

    for (const recipient of recipientIds) {
      const recipientUserId = new mongoose.Types.ObjectId(recipient);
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

    if (kind === "housekeeping") {
      const filter = { _id: item._id, tenantId: item.tenantId, propertyId: item.propertyId, dueAt: item.dueAt, status: { $in: ["open", "in_progress"] as const } };
      if (overdue) housekeepingClaims.push({ updateOne: { filter: { ...filter, overdueAlertedFor: { $ne: item.dueAt } }, update: { $set: { overdueAlertedFor: item.dueAt } } } });
      else housekeepingClaims.push({ updateOne: { filter: { ...filter, dueSoonAlertedFor: { $ne: item.dueAt } }, update: { $set: { dueSoonAlertedFor: item.dueAt } } } });
    } else {
      const filter = { _id: item._id, tenantId: item.tenantId, propertyId: item.propertyId, dueAt: item.dueAt, status: { $in: ["open", "in_progress", "blocked"] as const } };
      if (overdue) maintenanceClaims.push({ updateOne: { filter: { ...filter, overdueAlertedFor: { $ne: item.dueAt } }, update: { $set: { overdueAlertedFor: item.dueAt } } } });
      else maintenanceClaims.push({ updateOne: { filter: { ...filter, dueSoonAlertedFor: { $ne: item.dueAt } }, update: { $set: { dueSoonAlertedFor: item.dueAt } } } });
    }
  }

  const notificationResult = operations.length ? await Notification.bulkWrite(operations, { ordered: false }) : null;
  if (housekeepingClaims.length) await HousekeepingTask.bulkWrite(housekeepingClaims, { ordered: false });
  if (maintenanceClaims.length) await MaintenanceWorkOrder.bulkWrite(maintenanceClaims, { ordered: false });

  return NextResponse.json({
    data: {
      scanned: candidates.length,
      housekeepingScanned: housekeeping.length,
      maintenanceScanned: maintenance.length,
      notificationTargets: operations.length,
      notificationsUpserted: notificationResult?.upsertedCount ?? 0,
      batchLimitPerCategory: BATCH_LIMIT,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
