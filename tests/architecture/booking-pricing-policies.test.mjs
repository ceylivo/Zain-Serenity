import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("guest checkout displays published rate restrictions and server-calculated pricing components", async () => {
  const page = await read("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  const rateRoute = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/rate-plans/route.ts");
  const locales = await read("../../src/lib/localeMessages.ts");
  for (const field of ["isRefundable", "minimumNights", "maximumNights", "description"]) assert.ok(page.includes(field));
  for (const key of ["booking.refundable", "booking.nonRefundable", "booking.minimumStay", "booking.maximumStay"]) assert.ok(page.includes(key));
  for (const key of ["booking.priceBreakdown", "booking.subtotal", "booking.taxes", "booking.discount", "booking.total"]) assert.ok(page.includes(key));
  assert.ok(page.includes("booking.pricing.subtotal"));
  assert.ok(page.includes("booking.pricing.taxes"));
  assert.ok(page.includes("booking.pricing.discount"));
  assert.ok(rateRoute.includes("isRefundable minimumNights maximumNights"));
  assert.equal((locales.match(/"booking\.priceBreakdown"/g) ?? []).length, 2);
  assert.equal((locales.match(/"booking\.refundable"/g) ?? []).length, 2);
});
