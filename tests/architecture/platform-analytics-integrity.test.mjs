import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
test("booking conversion analytics are recorded server-side with user and IP rate limits", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts");
  assert.ok(route.includes("rateLimit(`booking-start-user:"));
  assert.match(route, /getTrustedClientIp\(request\.headers\)/);
  assert.ok(route.includes("booking-start-ip:"));
  assert.match(route, /eventName: "booking_started"/);
  assert.match(route, /eventName: "booking_created"/);
  assert.match(route, /visitorId: session\.user\.id/);
});
test("public analytics endpoint never persists browser-claimed booking conversions", async () => {
  const route = await read("../../src/app/api/platform/events/route.ts");
  assert.match(route, /body\.eventName === "booking_started" \|\| body\.eventName === "booking_created"/);
  assert.ok(route.indexOf("booking_created") < route.indexOf("await dbConnect()"));
  assert.ok(route.includes("platform-event-ip:${ip}"));
});