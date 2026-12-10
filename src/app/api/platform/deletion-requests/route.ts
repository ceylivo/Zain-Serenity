import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import { rateLimit } from "@/lib/rateLimiter";
import dbConnect from "@/lib/dbConnect";
import TenantDeletionRequest from "@/models/TenantDeletionRequest";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !canManagePlatform(session.user)) return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  const limited = await rateLimit("platform-deletion-requests:" + session.user.id, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Deletion review rate limit reached." }, { status: 429 });
  await dbConnect();
  const data = await TenantDeletionRequest.find().sort({ createdAt: -1 }).limit(100)
    .populate("tenantId", "name slug status")
    .populate("requestedByUserId", "name email")
    .populate("reviewedByUserId", "name email")
    .lean();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
