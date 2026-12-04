import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("manual reservations require the property-scoped booking:create permission", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/manual/route.ts");
  assert.match(route, /permission: "booking:create"/);
  assert.match(route, /resolvePublicProperty/);
  assert.match(route, /access\.propertyId/);
  assert.match(route, /allowedSources/);
  assert.match(route, /guestName/);
  assert.match(route, /(!email && !phone)/);
});

test("offline reservations reuse the atomic inventory booking service and server-side rate calculation", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/manual/route.ts");
  const service = await read("../../src/lib/inventoryReservation.ts");
  assert.match(route, /createInventoryBooking/);
  assert.match(route, /new mongoose\.Types\.ObjectId\(\)\.toString\(\)/);
  assert.match(service, /bookingSource: input\.bookingSource/);
  assert.match(service, /guestContact: input\.guestContact/);
  assert.match(service, /toMinorUnits\(rate\.nightlyRate, rate\.currency\)/);
});

test("booking records preserve the source and contact snapshot for staff operations", async () => {
  const model = await read("../../src/models/Booking.ts");
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts");
  const page = await read("../../src/app/workspace/bookings/page.tsx");
  assert.match(model, /bookingSource/);
  assert.match(model, /guestContact/);
  assert.match(route, /bookingSource guestContact createdByUserId/);
  assert.match(page, /ManualBookingForm/);
  assert.match(page, /<ManualBookingForm/);
  assert.match(page, /guestContact\?\.name/);
  assert.match(page, /booking\.bookingSource/);
  const flow = await read("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  assert.match(flow, /searchParams\.get\("checkIn"\)/);
  assert.match(flow, /searchParams\.get\("checkOut"\)/);
  assert.match(flow, /searchParams\.get\("guests"\)/);
});
