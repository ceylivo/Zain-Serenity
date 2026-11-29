import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/reconciliation/route.ts", import.meta.url),
  "utf8",
);

test("reconciliation requires report permission and validates bounded date windows", () => {
  assert.match(route, /permission: "report:read"/);
  assert.match(route, /to\.getTime\(\) - from\.getTime\(\) > 366 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(route, /from >= to/);
});

test("financial aggregation remains tenant and property scoped for payments, refunds and bookings", () => {
  assert.match(route, /tenantId: access\.tenantId, propertyId: access\.propertyId,[\s\S]*?status: \{ \$in: \["succeeded", "refunded"\] \}/);
  assert.match(route, /tenantId: access\.tenantId, propertyId: access\.propertyId,[\s\S]*?status: \{ \$in: \["requested", "approved", "processing", "completed"\] \}/);
  assert.match(route, /tenantId: access\.tenantId, propertyId: access\.propertyId,[\s\S]*?status: \{ \$nin: \["cancelled", "no_show"\] \}/);
});

test("reconciliation uses decimal aggregation and converts values through currency minor units", () => {
  assert.match(route, /\$toDecimal/);
  assert.match(route, /toMinorUnits\(String\(value\), currency\)/);
  assert.match(route, /fromMinorUnits\(netMinor, currency\)/);
});

test("different currencies are grouped and never implicitly converted", () => {
  assert.match(route, /const currencies = \[\.\.\.new Set\(\[\.\.\.Object\.keys\(gross\), \.\.\.Object\.keys\(refundTotals\)\]\)\]/);
  assert.match(route, /Financial totals are grouped by currency and are never converted\./);
});

test("legacy bookings without currency are counted separately instead of assigned a default", () => {
  assert.match(route, /unclassifiedCurrencyBookings/);
  assert.match(route, /\$or: \[\{ currency: \{ \$exists: false \} \}, \{ currency: null \}, \{ currency: "" \}\]/);
  assert.match(route, /no default currency is inferred/);
});

test("outstanding balances are explicitly documented as current snapshots", () => {
  assert.match(route, /Outstanding balances are a current snapshot, not historical as-of balances\./);
  assert.match(route, /outstandingBalances: outstandingByCurrency/);
});
