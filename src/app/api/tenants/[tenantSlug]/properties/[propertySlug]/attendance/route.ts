import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import { getDateKeyInTimeZone } from "@/lib/propertyTime";
import dbConnect from "@/lib/dbConnect";
import Property from "@/models/Property";
import StaffAttendance from "@/models/StaffAttendance";
import { writeAuditLog } from "@/lib/writeAuditLog";
export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const managers = new Set(["tenant_owner", "property_manager"]);
const clockRoles = new Set(["tenant_owner", "property_manager", "booking_manager", "payment_verifier", "receptionist", "housekeeping"]);
async function resolve(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "property:read" });
  if (!access.ok) return { response: fail("You do not have access to this property's attendance.", access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403) } as const;
  if (!access.propertyId) return { response: fail("Property not found.", 404) } as const;
  if (!clockRoles.has(access.role)) return { response: fail("This role cannot access the attendance clock.", 403) } as const;
  await dbConnect();
  return { session, access } as const;
}
export async function GET(request: Request, context: Context) {
  const auth = await resolve(context); if ("response" in auth) return auth.response;
  const date = new URL(request.url).searchParams.get("date");
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Date must use YYYY-MM-DD.", 422);
  const filter: Record<string, unknown> = { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId };
  if (date) filter.shiftDate = date;
  if (!managers.has(auth.access.role)) filter.userId = new mongoose.Types.ObjectId(auth.session.user.id);
  const [records, currentShift] = await Promise.all([
    StaffAttendance.find(filter).sort({ clockInAt: -1 }).limit(100).populate("userId", "name email").lean(),
    StaffAttendance.findOne({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, userId: new mongoose.Types.ObjectId(auth.session.user.id), status: "open" }).lean(),
  ]);
  return NextResponse.json({ data: records, currentShift }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const auth = await resolve(context); if ("response" in auth) return auth.response;
  let body: unknown; try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || !["clock_in", "clock_out"].includes(String(body.action))) return fail("Choose clock_in or clock_out.", 422);
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 300) return fail("Attendance notes must be 300 characters or fewer.", 422);
  const userId = new mongoose.Types.ObjectId(auth.session.user.id);
  const property = await Property.findOne({ _id: auth.access.propertyId, tenantId: auth.access.tenantId }).select("timezone").lean();
  if (!property) return fail("Property not found.", 404);
  const timezone = property.timezone || "UTC";
  let shiftDate: string; try { shiftDate = getDateKeyInTimeZone(new Date(), timezone); } catch { return fail("The property's timezone is invalid. Ask an owner to correct it before clocking in.", 409); }
  const scope = { tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, userId };
  if (body.action === "clock_in") {
    try {
      const record = await StaffAttendance.create({ ...scope, membershipId: auth.access.membershipId, shiftDate, timezone, clockInAt: new Date(), clockInNote: note, status: "open" });
      await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: userId, action: "operations.attendance.clocked_in", resourceType: "staff_attendance", resourceId: record._id.toString(), outcome: "success", metadata: { shiftDate, timezone } });
      return NextResponse.json({ data: record }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return fail("You already have an open shift for this property. Clock out before starting another.", 409);
      throw error;
    }
  }
  const active = await StaffAttendance.findOne({ ...scope, status: "open" }).select("_id clockInAt").lean();
  if (!active) return fail("There is no open shift to clock out from.", 409);
  const now = new Date(), durationMinutes = Math.max(0, Math.floor((now.getTime() - new Date(active.clockInAt).getTime()) / 60_000));
  const updated = await StaffAttendance.findOneAndUpdate({ _id: active._id, ...scope, status: "open" }, { $set: { clockOutAt: now, durationMinutes, clockOutNote: note, status: "closed" } }, { new: true, runValidators: true });
  if (!updated) return fail("Your shift was already closed. Refresh the page to see the latest record.", 409);
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: userId, action: "operations.attendance.clocked_out", resourceType: "staff_attendance", resourceId: updated._id.toString(), outcome: "success", metadata: { shiftDate: updated.shiftDate, durationMinutes } });
  return NextResponse.json({ data: updated }, { headers: { "Cache-Control": "private, no-store" } });
}
