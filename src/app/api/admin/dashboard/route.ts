import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    error: {
      code: "LEGACY_PLATFORM_REPORT_RETIRED",
      message: "This legacy dashboard used booking value as revenue. Use tenant-scoped financial reports backed by verified payment records instead.",
    },
  }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
