import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const service = readFileSync("src/lib/inventoryReservation.ts", "utf8");
const route = readFileSync(
  "src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts",
  "utf8",
);

test("inventory booking rejects check-in dates before the property's local calendar day", () => {
  assert.match(service, /getDateKeyInTimeZone\(new Date\(\), input\.timezone\)/);
  assert.match(service, /dateKey\(input\.checkIn\) < propertyToday/);
  assert.match(service, /The property time zone is invalid/);
  assert.match(service, /Check-in must be today or a future date in the property time zone/);
});

test("tenant booking route passes the resolved property's timezone to the booking service", () => {
  assert.match(route, /timezone:\s*property\.timezone/);
  assert.match(route, /createInventoryBooking\(/);
});
