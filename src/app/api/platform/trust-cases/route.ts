import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole, canManagePlatform } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import Booking from "@/models/Booking";
import User from "@/models/User";
import PlatformTrustCase from "@/models/PlatformTrustCase";
import AuditLog from "@/models/AuditLog";

export const runtime = "nodejs";
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

async function actor() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const role = getPlatformRole(session.user);
  if (!role) return { response: fail("Platform access required.", 403) } as const;
  const limited = await rateLimit("platform-trust-cases:" + session.user.id, 60, 60_000);
  if (!limited.ok) return { response: fail("Trust case rate limit reached.", 429) } as const;
  await dbConnect();
  return { userId: new mongoose.Types.ObjectId(session.user.id), role } as const;
}

export async function GET(request: Request) {
  const auth = await actor();
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const status = params.get("status") || "";
  const caseType = params.get("type") || "";
  const tenantId = params.get("tenantId") || "";
  const page = Math.max(1, Math.min(1000, Number.parseInt(params.get("page") || "1", 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(params.get("limit") || "50", 10) || 50));
  if (status && !["open", "investigating", "awaiting_response", "resolved", "dismissed"].includes(status)) return fail("Invalid case status filter.", 422);
  if (caseType && !["workspace_review", "guest_dispute", "payment_dispute", "abuse_report"].includes(caseType)) return fail("Invalid case type filter.", 422);
  if (tenantId && !mongoose.isValidObjectId(tenantId)) return fail("Invalid workspace filter.", 422);
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (caseType) filter.caseType = caseType;
  if (tenantId) filter.tenantId = new mongoose.Types.ObjectId(tenantId);
  const [data, total] = await Promise.all([
    PlatformTrustCase.find(filter).sort({ severity: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate("tenantId", "name slug status").populate("propertyId", "name slug").populate("assignedToUserId", "name email platformRole").lean(),
    PlatformTrustCase.countDocuments(filter),
  ]);
  return NextResponse.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await actor();
  if ("response" in auth) return auth.response;
  if (!canManagePlatform({ platformRole: auth.role })) return fail("Only platform owners can open trust cases.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
  const propertyId = typeof body.propertyId === "string" && body.propertyId ? body.propertyId : "";
  const bookingId = typeof body.bookingId === "string" && body.bookingId ? body.bookingId : "";
  const caseType = String(body.caseType || "") as import("@/models/PlatformTrustCase").PlatformTrustCaseType;
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const severity = String(body.severity || "medium") as import("@/models/PlatformTrustCase").PlatformTrustCaseSeverity;
  if (!mongoose.isValidObjectId(tenantId)) return fail("Choose a valid workspace.", 422);
  if (propertyId && !mongoose.isValidObjectId(propertyId)) return fail("Invalid property identifier.", 422);
  if (bookingId && !mongoose.isValidObjectId(bookingId)) return fail("Invalid booking identifier.", 422);
  if (!["workspace_review", "guest_dispute", "payment_dispute", "abuse_report"].includes(caseType)) return fail("Choose a supported case type.", 422);
  if (subject.length < 4 || subject.length > 160 || summary.length < 10 || summary.length > 3000) return fail("Subject or summary length is invalid.", 422);
  if (!["low", "medium", "high", "critical"].includes(severity)) return fail("Choose a supported severity.", 422);
  const tenant = await Tenant.findById(tenantId).select("_id").lean();
  if (!tenant) return fail("Workspace not found.", 404);
  if (propertyId) {
    const property = await Property.findOne({ _id: propertyId, tenantId }).select("_id").lean();
    if (!property) return fail("Property does not belong to the selected workspace.", 422);
  }
  if (bookingId) {
    const booking = await Booking.findOne({ _id: bookingId, tenantId, ...(propertyId ? { propertyId } : {}) }).select("_id propertyId").lean();
    if (!booking) return fail("Booking does not belong to the selected workspace and property.", 422);
  }
  const dbSession = await mongoose.startSession();
  let created: { _id: mongoose.Types.ObjectId; status: string; revision: number } | null = null;
  try {
    await dbSession.withTransaction(async () => {
      const [record] = await PlatformTrustCase.create([{
        tenantId: new mongoose.Types.ObjectId(tenantId),
        ...(propertyId ? { propertyId: new mongoose.Types.ObjectId(propertyId) } : {}),
        ...(bookingId ? { bookingId: new mongoose.Types.ObjectId(bookingId) } : {}),
        caseType, subject, summary, severity, status: "open",
        createdBy: auth.userId, updatedBy: auth.userId, revision: 0,
      }], { session: dbSession });
      await AuditLog.create([{
        actorUserId: auth.userId,
        tenantId: record.tenantId,
        propertyId: record.propertyId,
        action: "platform.trust_case.created",
        resourceType: "platform_trust_case",
        resourceId: record._id.toString(),
        outcome: "success",
        metadata: { caseType, severity },
      }], { session: dbSession });
      created = { _id: record._id, status: record.status, revision: record.revision };
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  } catch (error) {
    console.error("Platform trust case creation failed", error);
    return fail("Trust case and audit record could not be created atomically.", 503);
  } finally {
    await dbSession.endSession();
  }
  const result = created as { _id: mongoose.Types.ObjectId; status: string; revision: number } | null;
  if (!result) return fail("Trust case creation returned no result.", 503);
  return NextResponse.json({ data: { id: result._id.toString(), caseType, subject, severity, status: result.status, revision: result.revision } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
