import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import PlatformAbuseSignal from "@/models/PlatformAbuseSignal";

export const runtime = "nodejs";
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-abuse-console:" + session.user.id, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Abuse signal rate limit reached." }, { status: 429 });
  await dbConnect();
  const [signals, total] = await Promise.all([
    PlatformAbuseSignal.find({ expiresAt: { $gt: new Date() } }).sort({ blockedCount: -1, lastSeen: -1 }).limit(100).select("scope subjectHash blockedCount firstSeen lastSeen").lean(),
    PlatformAbuseSignal.countDocuments({ expiresAt: { $gt: new Date() } }),
  ]);
  return NextResponse.json({
    data: signals.map(signal => ({ scope: signal.scope, fingerprint: signal.subjectHash.slice(0, 16), blockedCount: signal.blockedCount, firstSeen: signal.firstSeen, lastSeen: signal.lastSeen })),
    total,
    retentionDays: 30,
    privacy: "Subject identifiers are HMAC-SHA256 fingerprints keyed with the application secret; raw IP addresses, email addresses and request payloads are not stored in this signal register.",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
