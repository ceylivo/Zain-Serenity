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
