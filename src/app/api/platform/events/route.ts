import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import { rateLimit } from "@/lib/rateLimiter";
import { getTrustedClientIp } from "@/lib/trustedClientIp";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";
import PlatformEvent, { type PlatformEventName } from "@/models/PlatformEvent";

export const runtime = "nodejs";

const allowed = new Set<PlatformEventName>([
  "page_view", "property_view", "search", "booking_started", "booking_created",
  "payment_method_selected", "payment_attempt_created", "payment_proof_submitted",
  "wishlist_saved", "wishlist_removed", "review_submitted",
]);
const propertyScopedEvents = new Set<PlatformEventName>([
  "property_view", "booking_started", "booking_created", "payment_method_selected",
  "payment_attempt_created", "payment_proof_submitted", "wishlist_saved",
  "wishlist_removed", "review_submitted",
]);
const idPattern = /^[a-zA-Z0-9_-]{12,64}$/;

export async function POST(request: Request) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }

  const body = input as Record<string, unknown>;
  if (
    typeof body.eventId !== "string" || !idPattern.test(body.eventId) ||
    typeof body.visitorId !== "string" || !idPattern.test(body.visitorId) ||
    typeof body.sessionId !== "string" || !idPattern.test(body.sessionId) ||
    typeof body.eventName !== "string" || !allowed.has(body.eventName as PlatformEventName) ||
    typeof body.path !== "string" || !body.path.startsWith("/") || body.path.length > 240
  ) {
    return NextResponse.json({ error: "Invalid analytics event." }, { status: 400 });
  }

  // The browser visitor ID is untrusted and can be rotated. Enforce a separate
  // per-ingress-IP budget, retaining the visitor bucket only as a secondary guard.
  const ip = getTrustedClientIp(request.headers);
  if (ip) {
    const ipLimit = await rateLimit(`platform-event-ip:${ip}`, 120, 60_000);
    if (!ipLimit.ok) {
      return NextResponse.json({ error: "Event source rate limit reached." }, { status: 429 });
    }
  }
  const visitorLimit = await rateLimit(`platform-event-visitor:${body.visitorId}`, 90, 60_000);
  if (!visitorLimit.ok) {
    return NextResponse.json({ error: "Event rate limit reached." }, { status: 429 });
  }

  // Booking conversions are server-owned; browser claims are accepted but never persisted.
  if (body.eventName === "booking_started" || body.eventName === "booking_created") {
    return NextResponse.json({ accepted: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  await dbConnect();
  let tenantId: mongoose.Types.ObjectId | undefined;
  let propertyId: mongoose.Types.ObjectId | undefined;
  let segments: string[] = [];
  try {
    segments = (body.path as string).split("?")[0].split("/").filter(Boolean).map(value => decodeURIComponent(value));
  } catch {
    return NextResponse.json({ error: "Invalid event path." }, { status: 400 });
  }

  const propertyRoute = segments[0] === "properties" && segments.length >= 3;
  const bookingRoute = segments[0] === "book" && segments.length >= 3;
  if (propertyRoute || bookingRoute) {
    const tenant = await Tenant.findOne({ slug: segments[1], status: "active" }).select("_id").lean();
    if (tenant) {
      const property = await Property.findOne({
        tenantId: tenant._id, slug: segments[2], status: "active",
      }).select("_id").lean();
      if (property) {
        tenantId = tenant._id;
        propertyId = property._id;
      }
    }
  }

  const eventName = body.eventName as PlatformEventName;
  if (propertyScopedEvents.has(eventName) && !propertyId) {
    return NextResponse.json({ accepted: true }, { status: 202 });
  }

  let referrerHost: string | undefined;
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      referrerHost = new URL(referer).hostname.slice(0, 160);
    } catch {
      // Malformed referrer is ignored.
    }
  }

  try {
    await PlatformEvent.create({
      eventId: body.eventId,
      eventName,
      visitorId: body.visitorId,
      sessionId: body.sessionId,
      path: (body.path as string).split("?")[0].slice(0, 240),
      tenantId,
      propertyId,
      referrerHost,
    });
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) {
      throw error;
    }
  }

  return NextResponse.json({ accepted: true }, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  });
}
