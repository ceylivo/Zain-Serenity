import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";
import dbConnect from "@/lib/dbConnect";
import User from "@/models/User";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await dbConnect();
  // Explicit allowlist: never return password hashes, reset/verification tokens,
  // token versions, or other authentication internals to the admin browser.
  const [users, total] = await Promise.all([
    User.find({})
      .select("_id name email role isVerified createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(500)
      .lean(),
    User.countDocuments({}),
  ]);
  return NextResponse.json({
    data: users,
    pagination: { limit: 500, total, truncated: total > 500 },
  }, { headers: { "Cache-Control": "private, no-store" } });
}