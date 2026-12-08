import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import { isRecord } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import PlatformIncident from "@/models/PlatformIncident";

export const runtime = "nodejs";
const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });
const severities = ["low", "medium", "high", "critical"] as const;
const statuses = ["investigating", "identified", "monitoring", "resolved"] as const;

async function actor() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return { response: fail("Authentication required.", 401) } as const;
  const role = getPlatformRole(session.user);
  if (!role) return { response: fail("Platform access required.", 403) } as const;
  await dbConnect();
  return { userId: new mongoose.Types.ObjectId(session.user.id), role } as const;
}

export async function GET() {
  const auth = await actor();
  if ("response" in auth) return auth.response;
  const data = await PlatformIncident.find().sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json({ data, canManage: auth.role === "owner" }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await actor();
  if ("response" in auth) return auth.response;
  if (auth.role !== "owner") return fail("Only platform owners can open incidents.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("A JSON object is required.", 422);
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const affectedService = typeof body.affectedService === "string" ? body.affectedService.trim() : "";
  const severity = String(body.severity || "") as (typeof severities)[number];
  if (title.length < 4 || title.length > 120 || description.length < 10 || description.length > 3000 ||
      affectedService.length < 2 || affectedService.length > 80 || !severities.includes(severity)) {
    return fail("Provide a valid title, description, affected service and severity.", 422);
  }
  const incident = await PlatformIncident.create({
    title, description, affectedService, severity, status: "investigating",
    updates: [{ body: "Incident opened.", actorId: auth.userId, createdAt: new Date() }],
    createdBy: auth.userId, updatedBy: auth.userId,
  });
  return NextResponse.json({ data: incident }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const auth = await actor();
  if ("response" in auth) return auth.response;
  if (auth.role !== "owner") return fail("Only platform owners can update incidents.", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Request body must be valid JSON.", 400); }
  if (!isRecord(body) || typeof body.id !== "string" || !mongoose.isValidObjectId(body.id) ||
      !statuses.some(value => value === body.status) || typeof body.expectedUpdatedAt !== "string") {
    return fail("Provide a valid incident id, status and expected update timestamp.", 422);
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 1000) return fail("Incident update notes cannot exceed 1,000 characters.", 422);
  const status = String(body.status) as (typeof statuses)[number];
  const updateNote = note || "Status changed to " + status + ".";
  const now = new Date();
  const updated = await PlatformIncident.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(body.id), updatedAt: new Date(body.expectedUpdatedAt) },
    {
      $set: { status, updatedBy: auth.userId, resolvedAt: status === "resolved" ? now : null },
      $push: { updates: { $each: [{ body: updateNote, actorId: auth.userId, createdAt: now }], $slice: -50 } },
    },
    { new: true, runValidators: true },
  );
  if (!updated) return fail("Incident changed since you opened it. Refresh before updating.", 409);
  return NextResponse.json({ data: updated }, { headers: { "Cache-Control": "private, no-store" } });
}
