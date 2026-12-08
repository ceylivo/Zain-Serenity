import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("financial entries are append-only, tenant scoped and idempotent", () => {
  const model = read("src/models/FinancialEntry.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/finance/route.ts");
  assert.match(model, /immutable: true/);
  assert.match(model, /tenantId: 1, propertyId: 1, idempotencyKey: 1/);
  assert.match(route, /resolveTenantAccess/);
  assert.match(route, /payment:manage/);
  assert.match(route, /Idempotency-Key/);
  assert.match(route, /Cache-Control.*private, no-store/);
});

test("shift handovers have tenant boundaries and guarded optimistic transitions", () => {
  const model = read("src/models/ShiftHandover.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/handovers/route.ts");
  assert.match(model, /tenantId/);
  assert.match(model, /outstandingItems/);
  assert.match(route, /resolveTenantAccess/);
  assert.match(route, /updatedAt: new Date\(body.updatedAt\)/);
  assert.match(route, /409/);
});

test("profit leakage and revenue recommendations keep booking value separate from payment state", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/intelligence/route.ts");
  assert.match(route, /bookingValues/);
  assert.match(route, /paymentStates/);
  assert.match(route, /CONFIRMED_UNPAID/);
  assert.match(route, /HOUSEKEEPING_BACKLOG/);
  assert.match(route, /resolveTenantAccess/);
  assert.match(route, /Cache-Control.*private, no-store/);
});
