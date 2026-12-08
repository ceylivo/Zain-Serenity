import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("group reservations are tenant/property scoped, bounded and transactional", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/booking-groups/route.ts");
  assert.match(route, /permission: "booking:update"/);
  assert.match(route, /tenant_owner", "property_manager", "booking_manager/);
  assert.match(route, /body\.bookingIds\.length < 2 \|\| body\.bookingIds\.length > 20/);
  assert.match(route, /transaction\.withTransaction/);
  assert.match(route, /status: \{ \$in: \["pending", "confirmed", "checked_in"\] \}/);
  assert.match(route, /groupId: \{ \$exists: false \}/);
  assert.match(route, /groupReference: \{ \$exists: false \}/);
  assert.match(route, /writeAuditLog[\s\S]*required: true/);
});

test("group creation requires one guest, one stay window and one currency", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/booking-groups/route.ts");
  assert.match(route, /item\.userId === first\.userId/);
  assert.match(route, /new Date\(item\.checkIn\)\.getTime\(\) === checkInTime/);
  assert.match(route, /new Date\(item\.checkOut\)\.getTime\(\) === checkOutTime/);
  assert.match(route, /item\.currency\?\.toUpperCase\(\) === currency/);
  assert.match(route, /sumMinorUnits/);
  assert.match(route, /fromMinorUnits/);
});

test("booking workspace supports selecting compatible child bookings and shows group references", () => {
  const page = read("src/app/workspace/bookings/page.tsx");
  const model = read("src/models/Booking.ts");
  assert.match(page, /selectedBookingIds/);
  assert.match(page, /bookingGroups\.create/);
  assert.match(page, /booking\.groupReference/);
  assert.match(model, /groupReference: \{ type: String/);
  assert.match(model, /ref: "BookingGroup"/);
});
