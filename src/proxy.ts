import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";

export async function proxy(req: NextRequest) {
  if (
    req.nextUrl.pathname.startsWith("/api/auth/register") ||
    req.nextUrl.pathname.startsWith("/api/auth/callback/credentials")
  ) {
    const ip = getTrustedClientIp(req.headers);
    // If no trusted ingress IP is present, account-scoped throttling still
    // protects credentials login; do not trust a spoofable forwarding header.
    if (ip) {
      const { ok } = await rateLimit(`auth-ip:${ip}`, 10, 60_000);
      if (!ok) {
        return NextResponse.json(
          { error: "Too many requests, please try again later." },
          { status: 429 }
        );
      }
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/auth/:path*"],
};
