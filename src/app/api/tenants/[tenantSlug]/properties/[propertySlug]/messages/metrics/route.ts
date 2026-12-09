import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolveTenantAccess } from "@/lib/tenantAccess";
import dbConnect from "@/lib/dbConnect";
import MessageConversation from "@/models/MessageConversation";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function GET(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  const { tenantSlug, propertySlug } = await context.params;
  const access = await resolveTenantAccess({ userId: session.user.id, tenantSlug, propertySlug, permission: "messages:read" });
  if (!access.ok || !access.propertyId) return fail("FORBIDDEN", "Property message reporting access denied.", 403);
  const url = new URL(request.url);
  const daysRaw = Number(url.searchParams.get("days") ?? "30");
  const days = Number.isInteger(daysRaw) ? Math.min(90, Math.max(7, daysRaw)) : 30;
  await dbConnect();
  const now = new Date();
  const from = new Date(now.getTime() - days * 86_400_000);
  const conversations = await MessageConversation.find({
    tenantId: access.tenantId, propertyId: access.propertyId,
    createdAt: { $gte: from, $lte: now }, firstStaffResponseAt: { $ne: null },
  }).select("createdAt firstStaffResponseAt").sort({ createdAt: 1 }).limit(10000).lean();
  const responseMinutes = conversations
    .filter(item => item.firstStaffResponseAt && item.createdAt)
    .map(item => Math.max(0, (item.firstStaffResponseAt!.getTime() - item.createdAt.getTime()) / 60_000));
  const sorted = [...responseMinutes].sort((a,b) => a-b);
  const average = responseMinutes.length ? responseMinutes.reduce((sum,value) => sum+value,0) / responseMinutes.length : null;
  const median = sorted.length ? sorted.length % 2 ? sorted[Math.floor(sorted.length/2)] : (sorted[sorted.length/2-1]+sorted[sorted.length/2])/2 : null;
  const daily = new Map<string, { count: number; totalMinutes: number }>();
  for (const item of conversations) {
    if (!item.firstStaffResponseAt) continue;
    const date = item.createdAt.toISOString().slice(0,10);
    const current = daily.get(date) ?? { count: 0, totalMinutes: 0 };
    current.count += 1;
    current.totalMinutes += Math.max(0, (item.firstStaffResponseAt.getTime() - item.createdAt.getTime()) / 60_000);
    daily.set(date,current);
  }
  return NextResponse.json({
    data: {
      days, sampleSize: responseMinutes.length,
      averageMinutes: average === null ? null : Math.round(average),
      medianMinutes: median === null ? null : Math.round(median),
      withinOneHourPercent: responseMinutes.length ? Math.round(responseMinutes.filter(value => value <= 60).length / responseMinutes.length * 100) : null,
      daily: [...daily.entries()].map(([date,value]) => ({ date, count: value.count, averageMinutes: Math.round(value.totalMinutes / value.count) })),
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
