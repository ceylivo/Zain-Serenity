import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    error: {
      code: "LEGACY_REVIEW_FLOW_RETIRED",
      message: "Reviews must be submitted through a property-specific verified-stay review flow.",
    },
  }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
