import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("guest service requests are private to the booking owner and limited to active stays", async () => {
  const route = await read("../../src/app/api/my-bookings/[bookingId]/requests/route.ts");
  const model = await read("../../src/models/GuestServiceRequest.ts");
  assert.match(route, /userId,\s*status: \{ \$in: \["pending", "confirmed", "checked_in"\] \}/);
  assert.match(route, /guestUserId: session\.user\.id/);
  assert.match(route, /rateLimit\("guest-service-request:/);
  assert.match(route, /GUEST_REQUEST_CATEGORIES/);
  assert.match(model, /bookingId:.*immutable: true/);
  assert.match(model, /guestUserId:.*immutable: true/);
  assert.match(model, /tenantId:.*immutable: true/);
});

test("guest requests notify only active property-scoped staff and use deduplicated in-app notices", async () => {
  const route = await read("../../src/app/api/my-bookings/[bookingId]/requests/route.ts");
  assert.match(route, /role: \{ \$in: \["tenant_owner", "property_manager", "booking_manager", "receptionist"\] \}/);
  assert.match(route, /propertyIds: booking\.propertyId/);
  assert.match(route, /dedupeKey: "guest-request:/);
  assert.match(route, /Cache-Control.*private, no-store/);
});

test("staff guest request inbox is tenant/property scoped and updates use optimistic concurrency", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guest-requests/route.ts");
  assert.match(route, /resolveTenantAccess/);
  assert.match(route, /permission: "message:read"/);
  assert.match(route, /permission: "message:reply"/);
  assert.match(route, /tenantId: access\.tenantId, propertyId: access\.propertyId/);
  assert.match(route, /status: current\.status/);
  assert.match(route, /CONCURRENT_UPDATE/);
  assert.match(route, /guest_service_request\.updated/);
  assert.match(route, /Your service request was updated/);
  assert.doesNotMatch(route, /guestUserId: item\.guestUserId/);
});

test("Stay Passport exposes the authenticated Stay Companion without public caching", async () => {
  const passport = await read("../../src/app/my-bookings/[bookingId]/passport/page.tsx");
  const component = await read("../../src/components/StayCompanionRequests.tsx");
  assert.match(passport, /StayCompanionRequests bookingId/);
  assert.match(component, /api\/my-bookings/);
  assert.match(component, /Send request/);
  assert.match(component, /status/);
});
