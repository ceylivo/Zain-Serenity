import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import { isRecord } from "@/lib/inputValidation";
import MessageQuickReplyTemplate from "@/models/MessageQuickReplyTemplate";
import { writeAuditLog } from "@/lib/writeAuditLog";
export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const managers = new Set(["tenant_owner", "property_manager"]);
async function resolve(context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "message:reply" });
  if (!access.ok) {
    const status = access.reason === "tenant_not_found" || access.reason === "property_not_found" ? 404 : 403;
    return { response: fail("You do not have access to this property's message templates.", status) } as const;
  }
  if (!access.propertyId) return { response: fail("Property access is required.", 404) } as const;
  return { session, access } as const;
}
export async function GET(_request: Request, context: Context) {
  const auth = await resolve(context); if ("response" in auth) return auth.response;
  const data = await MessageQuickReplyTemplate.find({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, active: true })
    .select("_id title body updatedAt").sort({ updatedAt: -1 }).limit(30).lean();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request, context: Context) {
  const auth = await resolve(context); if ("response" in auth) return auth.response;
  if (!managers.has(auth.access.role)) return fail("Only property owners and managers can manage quick replies.", 403);
  let body: unknown; try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.title !== "string" || typeof body.body !== "string") return fail("A title and reply body are required.", 422);
  const title = body.title.trim(), text = body.body.trim();
  if (title.length < 2 || title.length > 60 || text.length < 2 || text.length > 600) return fail("Titles must be 2–60 characters and replies 2–600 characters.", 422);
  const actor = new mongoose.Types.ObjectId(auth.session.user.id);
  const count = await MessageQuickReplyTemplate.countDocuments({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, active: true });
  if (count >= 30) return fail("This property already has 30 active quick replies. Archive one before adding another.", 409);
  const item = await MessageQuickReplyTemplate.create({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, title, body: text, active: true, createdBy: actor, updatedBy: actor });
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: actor, action: "messaging.quick_reply.created", resourceType: "message_quick_reply", resourceId: item._id.toString(), outcome: "success", metadata: { title } });
  return NextResponse.json({ data: item }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
export async function PATCH(request: Request, context: Context) {
  const auth = await resolve(context); if ("response" in auth) return auth.response;
  if (!managers.has(auth.access.role)) return fail("Only property owners and managers can manage quick replies.", 403);
  let body: unknown; try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.id !== "string" || !mongoose.isValidObjectId(body.id) || typeof body.updatedAt !== "string" || !Number.isFinite(new Date(body.updatedAt).getTime())) return fail("Provide a template id and current version.", 422);
  const update: Record<string, unknown> = { updatedBy: new mongoose.Types.ObjectId(auth.session.user.id) };
  if (body.active === false) update.active = false;
  else {
    if (typeof body.title !== "string" || typeof body.body !== "string") return fail("A title and reply body are required.", 422);
    const title = body.title.trim(), text = body.body.trim();
    if (title.length < 2 || title.length > 60 || text.length < 2 || text.length > 600) return fail("Titles must be 2–60 characters and replies 2–600 characters.", 422);
    update.title = title; update.body = text;
  }
  const updated = await MessageQuickReplyTemplate.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(body.id), tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, active: true, updatedAt: new Date(body.updatedAt) },
    { $set: update }, { new: true, runValidators: true },
  );
  if (!updated) return fail("Template changed or is no longer active. Refresh and try again.", 409);
  await writeAuditLog({ tenantId: auth.access.tenantId, propertyId: auth.access.propertyId, actorUserId: new mongoose.Types.ObjectId(auth.session.user.id), action: body.active === false ? "messaging.quick_reply.archived" : "messaging.quick_reply.updated", resourceType: "message_quick_reply", resourceId: updated._id.toString(), outcome: "success", metadata: { title: updated.title } });
  return NextResponse.json({ data: updated }, { headers: { "Cache-Control": "private, no-store" } });
}
