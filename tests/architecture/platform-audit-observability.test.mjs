import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("platform audit API is access controlled, bounded and excludes network fingerprints", async () => {
  const route = await read("../../src/app/api/platform/operations/audit/route.ts");
  assert.match(route, /getPlatformRole\(session\.user\)/);
  assert.match(route, /\["success", "denied", "failure"\]/);
  assert.match(route, /90 \* 86400000/);
  assert.match(route, /limit = exporting \? 5000/);
  assert.match(route, /Content-Disposition/);
  assert.match(route, /platform\.audit\.exported/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.doesNotMatch(route, /select\([^\n]*(ipAddress|userAgent|metadata)/);
});

test("platform audit console supports server-side filters, pagination and CSV export", async () => {
  const page = await read("../../src/app/platform/operations/page.tsx");
  const consoleComponent = await read("../../src/components/platform/PlatformAuditConsole.tsx");
  assert.match(page, /PlatformAuditConsole/);
  assert.match(consoleComponent, /outcome/);
  assert.match(consoleComponent, /resourceType/);
  assert.match(consoleComponent, /setPage/);
  assert.match(consoleComponent, /format", "csv"/);
  assert.match(consoleComponent, /Export CSV/);
});

test("booking and payment lifecycle mutations emit audit events", async () => {
  const routes = [
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/verify/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/physical-rooms/[roomId]/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/refunds/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/receipt/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/collect-cash/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/cancel/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/assign-room/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/stay/route.ts",
  ];
  const contents = await Promise.all(routes.map(read));
  for (const content of contents) {
    assert.match(content, /writeAuditLog/);
    assert.match(content, /outcome: "success"/);
  }
});

test("sensitive booking and payment authorization failures are recorded", async () => {
  const routes = [
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/verify/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/collect-cash/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/cancel/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/assign-room/route.ts",
    "../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/[bookingId]/stay/route.ts",
  ];
  const contents = await Promise.all(routes.map(read));
  for (const content of contents) assert.match(content, /outcome: "denied"/);
});

test("audit queries are rate-limited and pagination remains bounded", async () => {
  const route = await read("../../src/app/api/platform/operations/audit/route.ts");
  assert.match(route, /rateLimit\("platform-audit:/);
  assert.match(route, /Math\.min\(10000/);
});

test("guest journey analytics records useful conversion milestones without guest payloads", async () => {
  const [collector, tracker, bookingFlow, wishlist, reviews, platformPage] = await Promise.all([
    read("../../src/app/api/platform/events/route.ts"),
    read("../../src/components/PlatformAnalytics.tsx"),
    read("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx"),
    read("../../src/components/SaveStayButton.tsx"),
    read("../../src/components/PropertyReviews.tsx"),
    read("../../src/app/platform/page.tsx"),
  ]);
  for (const event of ["booking_created", "payment_method_selected", "payment_attempt_created", "payment_proof_submitted", "wishlist_saved", "wishlist_removed", "review_submitted"]) {
    assert.ok(collector.includes(event), "collector must allow " + event);
    assert.ok(tracker.includes(event), "tracker must forward " + event);
  }
  assert.match(collector, /propertyScopedEvents\.has\(eventName\)/);
  assert.match(bookingFlow, /eventName: "booking_created"/);
  assert.match(bookingFlow, /eventName: "payment_attempt_created"/);
  assert.match(wishlist, /eventName: saved \? "wishlist_removed" : "wishlist_saved"/);
  assert.match(reviews, /eventName: "review_submitted"/);
  assert.match(platformPage, /Payment proofs submitted/);
});

test("MongoDB find-and-update paths avoid deprecated new return option", async () => {
  const [limiter, paymentSettings] = await Promise.all([
    read("../../src/lib/rateLimiter.ts"),
    read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payment-settings/route.ts"),
  ]);
  assert.doesNotMatch(limiter, /new:\\s*true/);
  assert.doesNotMatch(paymentSettings, /new:\\s*true/);
  assert.match(limiter, /returnDocument: "after"/);
  assert.match(paymentSettings, /returnDocument: "after"/);
});

test("guest messaging and staff conversation status changes emit audit events", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  assert.match(route, /action: "message\.sent"/);
  assert.match(route, /action: "message\.conversation_status_changed"/);
  assert.match(route, /writeAuditLog\(/);
  assert.doesNotMatch(route, /metadata: \{[^}]*body:/);
});

test("membership invitation audit writes use the shared audit service", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/members/invitations/route.ts");
  assert.match(route, /writeAuditLog\(/);
  assert.match(route, /action: "membership\.invitation\.sent"/);
  assert.doesNotMatch(route, /AuditLog\.create\(/);
});

test("message writes and audit records commit or roll back together", async () => {
  const [route, helper] = await Promise.all([
    read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts"),
    read("../../src/lib/writeAuditLog.ts"),
  ]);
  assert.match(route, /dbSession\.withTransaction\(/);
  assert.match(route, /action: "message\.sent"/);
  assert.match(route, /action: "message\.conversation_read"/);
  assert.match(route, /action: "message\.conversation_status_changed"/);
  assert.match(route, /\{ session: dbSession, required: true \}/);
  assert.match(helper, /AuditLog\.create\(\[entry\], \{ session: options\.session \}\)/);
  assert.match(helper, /if \(options\.required\) throw error/);
});
