import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { canManagePlatform } from "@/lib/platformAccess";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !canManagePlatform(session.user)) {
    return NextResponse.json({ error: "Platform owner permission required." }, { status: 403 });
  }
  return NextResponse.json({
    error: {
      code: "LEGACY_PLATFORM_REPORT_RETIRED",
      message: "This legacy room report mixed booking value with collected revenue and has been retired. Use tenant-scoped financial reports backed by verified payment records.",
    },
  }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
