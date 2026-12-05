import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const availabilityApi = await readFile(new URL("../../src/app/api/public/tenants/[tenantSlug]/properties/[propertySlug]/availability/route.ts", import.meta.url), "utf8");
const bookingFlow = await readFile(new URL("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx", import.meta.url), "utf8");
const bookingApi = await readFile(new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts", import.meta.url), "utf8");

test("public availability endpoint is scoped to a published property and validates bounded date ranges", () => {
  assert.match(availabilityApi, /resolvePublicProperty\(\{ tenantSlug, propertySlug \}\)/);
  assert.match(availabilityApi, /days > 31/);
  assert.match(availabilityApi, /endExclusive = new Date\(`\$\{addDays\(endDate, 1\)\}/);
  assert.match(availabilityApi, /checkIn: \{ \$lt: endExclusive \}/);
  assert.match(availabilityApi, /isValidDateOnly\(startDate\)/);
  assert.match(availabilityApi, /isValidDateOnly\(endDate\)/);
  assert.match(availabilityApi, /tenantId: property\.tenantId, propertyId: property\.propertyId/);
  assert.match(availabilityApi, /status: \{ \$in: \["pending", "confirmed", "checked_in"\] \}/);
  assert.match(availabilityApi, /Cache-Control.*no-store/);
  assert.doesNotMatch(availabilityApi, /getServerSession/);
});

test("customer booking page checks live availability and cancels stale requests", async () => {
  assert.match(bookingFlow, /\/api\/public\/tenants/);
  assert.match(bookingFlow, /AbortController/);
  assert.match(bookingFlow, /availabilityLoading/);
  assert.match(bookingFlow, /selectedAvailability\.available/);
  assert.match(bookingFlow, /t\("booking\.soldOut"\)/);
  assert.match(bookingFlow, /aria-live="polite"/);
  assert.match(bookingFlow, /t\("booking\.heading"\)/);
  const messages = await readFile(new URL("../../src/lib/localeMessages.ts", import.meta.url), "utf8");
  assert.match(messages, /"booking\.soldOut": "This room type is sold out/);
  assert.match(messages, /"booking\.heading": "Make room for a better stay/);
});

test("booking creation still delegates final inventory reservation to the transactional service", () => {
  assert.match(bookingApi, /createInventoryBooking\(/);
  assert.match(bookingApi, /InventoryReservationError/);
  assert.match(bookingApi, /INSUFFICIENT_INVENTORY/);
  assert.match(bookingApi, /TRANSACTION_UNAVAILABLE/);
});
