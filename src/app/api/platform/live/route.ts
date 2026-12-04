import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getPlatformRole } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import PlatformEvent from "@/models/PlatformEvent";

export const runtime = "nodejs";
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !getPlatformRole(session.user)) {
    return NextResponse.json({ error: "Platform access required." }, { status: 403 });
  }
  await dbConnect();
  const now = new Date();
  const since = new Date(now.getTime() - 5 * 60 * 1000);
  const events = await PlatformEvent.find({ createdAt: { $gte: since } })
    .sort({ createdAt: -1 })
    .limit(500)
    .select("visitorId sessionId eventName path propertyId createdAt")
    .lean();

  const sessions = new Map<string, { path: string; eventName: string; lastSeenAt: Date }>();
  const visitors = new Set<string>();
  for (const event of events) {
    visitors.add(event.visitorId);
    if (!sessions.has(event.sessionId)) {
      sessions.set(event.sessionId, { path: event.path, eventName: event.eventName, lastSeenAt: event.createdAt });
    }
  }
  const activePages = new Map<string, number>();
  for (const session of sessions.values()) {
    activePages.set(session.path, (activePages.get(session.path) ?? 0) + 1);
  }
  return NextResponse.json({
    windowMinutes: 5,
    activeVisitors: visitors.size,
    activeSessions: sessions.size,
    activePages: [...activePages.entries()].map(([path, sessions]) => ({ path, sessions })).sort((a, b) => b.sessions - a.sessions).slice(0, 12),
    refreshedAt: now.toISOString(),
    locationPrecision: "not-collected",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
