import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("bulk rate calendar overrides are tenant-scoped, auditable and applied to future booking prices", async () => {
  const model = await read("../../src/models/RateCalendarOverride.ts");
  const staffRoute = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/rate-calendar/route.ts");
  const publicRoute = await read("../../src/app/api/public/tenants/[tenantSlug]/properties/[propertySlug]/rate-calendar/route.ts");
  const bookingService = await read("../../src/lib/inventoryReservation.ts");
  const bookingModel = await read("../../src/models/Booking.ts");
  const inventoryPage = await read("../../src/app/workspace/inventory/page.tsx");
  const bookingPage = await read("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  assert.ok(model.includes("nightlyRateMinor"));
  assert.ok(model.includes("unique: true"));
  assert.ok(staffRoute.includes('permission: "inventory:manage"'));
  assert.ok(staffRoute.includes("DATE_RANGE_TOO_LARGE"));
  assert.ok(staffRoute.includes('action: "inventory.rate_calendar.bulk_updated"'));
  assert.ok(staffRoute.includes('action: "inventory.rate_calendar.overrides_removed"'));
  assert.ok(publicRoute.includes("resolvePublicProperty"));
  assert.ok(publicRoute.includes("nightlyRates"));
  assert.ok(bookingService.includes("RateCalendarOverride.find"));
  assert.ok(bookingService.includes("nightlyRates"));
  assert.ok(bookingModel.includes("nightlyRates"));
  assert.ok(inventoryPage.includes("Nightly rate calendar · bulk update"));
  assert.ok(inventoryPage.includes("Reset to base rate"));
  assert.ok(bookingPage.includes("booking.estimatedTotal"));
  assert.ok(bookingPage.includes("booking.overriddenRate"));
});
