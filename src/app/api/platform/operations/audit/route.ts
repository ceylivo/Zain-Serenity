import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import AuditLog from "@/models/AuditLog";
import { rateLimit } from "@/lib/rateLimiter";
import { writeAuditLog } from "@/lib/writeAuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const csvCell = (value: unknown) => {
  const raw = value == null ? "" : value instanceof Date ? value.toISOString() : String(value);
  const safe = ["=", "+", "-", "@", "\t", "\r"].some((prefix) => raw.startsWith(prefix)) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !getPlatformRole(session.user)) {
    return NextResponse.json({ error: "Platform access required." }, { status: 403 });
  }

  const limited = await rateLimit("platform-audit:" + session.user.id, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Audit search rate limit reached. Please retry shortly." }, { status: 429 });

  const params = new URL(request.url).searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") || "1", 10) || 1));
  const exporting = params.get("format") === "csv";
  const limit = exporting ? 5000 : Math.max(10, Math.min(100, Number.parseInt(params.get("limit") || "50", 10) || 50));
  const outcome = params.get("outcome") || "";
  const action = (params.get("action") || "").trim().slice(0, 120);
  const resourceType = (params.get("resourceType") || "").trim().slice(0, 80);
  const fromValue = params.get("from");
  const toValue = params.get("to");
  const filter: Record<string, unknown> = {};

  if (outcome && !["success", "denied", "failure"].includes(outcome)) {
    return NextResponse.json({ error: "Invalid outcome filter." }, { status: 422 });
  }
  if (outcome) filter.outcome = outcome;
  if (action) filter.action = { $regex: escapeRegex(action), $options: "i" };
  if (resourceType) filter.resourceType = { $regex: "^" + escapeRegex(resourceType) + "$", $options: "i" };

  if (fromValue || toValue) {
    const from = fromValue ? new Date(fromValue) : new Date(Date.now() - 90 * 86400000);
    const to = toValue ? new Date(toValue) : new Date();
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to || to.getTime() - from.getTime() > 90 * 86400000) {
      return NextResponse.json({ error: "Choose a valid date range of no more than 90 days." }, { status: 422 });
    }
    filter.createdAt = { $gte: from, $lte: to };
  }

  await dbConnect();
  const [total, success, denied, failure, records] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.countDocuments({ ...filter, outcome: "success" }),
    AuditLog.countDocuments({ ...filter, outcome: "denied" }),
    AuditLog.countDocuments({ ...filter, outcome: "failure" }),
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(exporting ? 0 : (page - 1) * limit)
      .limit(limit)
      .select("action resourceType resourceId outcome createdAt actorUserId tenantId propertyId requestId")
      .lean(),
  ]);

  const rows = records.map((record) => ({
    id: record._id.toString(),
    action: record.action,
    resourceType: record.resourceType,
    resourceId: record.resourceId || "",
    outcome: record.outcome,
    createdAt: record.createdAt,
    actorUserId: record.actorUserId?.toString() || "",
    tenantId: record.tenantId?.toString() || "",
    propertyId: record.propertyId?.toString() || "",
    requestId: record.requestId || "",
  }));

  if (exporting) {
    await writeAuditLog({
      actorUserId: new mongoose.Types.ObjectId(session.user.id),
      action: "platform.audit.exported", resourceType: "audit_export", outcome: "success",
      metadata: { rowsExported: rows.length, totalMatchingRows: total, dateRangeApplied: Boolean(fromValue || toValue), outcomeFilterApplied: Boolean(outcome) },
    });
    const columns = ["createdAt", "outcome", "action", "resourceType", "resourceId", "actorUserId", "tenantId", "propertyId", "requestId"];
    const csv = [columns.join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column as keyof typeof row])).join(","))].join("\r\n");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="zain-serenity-audit-export.csv"',
        "Cache-Control": "private, no-store",
        "X-Exported-Rows": String(rows.length),
        "X-Total-Matching-Rows": String(total),
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return NextResponse.json({
    data: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), hasPrevious: page > 1, hasNext: page * limit < total },
    summary: { success, denied, failure, total },
    exportLimit: 5000,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
