import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("tenant data export is restricted to active tenant owners and bounded downloads", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/export/route.ts");
  const page = await read("../../src/app/workspace/data/page.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  assert.match(route, /role: "tenant_owner"/);
  assert.match(route, /status: "active", role: "tenant_owner"/);
  assert.match(route, /2, 24 \* 60 \* 60_000/);
  assert.match(route, /MAX_RECORDS_PER_COLLECTION = 5000/);
  assert.match(route, /MAX_EXPORT_BYTES = 20 \* 1024 \* 1024/);
  assert.match(route, /tenant\.data_export\.created/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.match(page, /role: "tenant_owner"/);
  assert.match(shell, /href: "\/workspace\/data"/);
});

test("tenant export excludes credentials, receipt files and private Wi-Fi passwords", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/export/route.ts");
  assert.match(route, /Passwords, authentication tokens, session secrets, payment provider credentials, private payment receipt files\/URLs and property Wi-Fi passwords are intentionally excluded/);
  assert.match(route, /Payment\.find\(filter\)\.select\("propertyId bookingId userId method status isActive amount refundReservedAmount currency reference submittedAt verifiedAt verifiedBy failureReason createdAt updatedAt"\)/);
  assert.match(route, /PropertyGuide\.find\(filter\)\.select\("propertyId wifiName arrivalInstructions/);
  assert.doesNotMatch(route, /passwordHash|wifiPassword|receiptUrl|providerPaymentId|idempotencyKey/);
});
