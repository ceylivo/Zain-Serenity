import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("property invoice identity is workspace-owner-only, validated and audited without logging tax numbers", async () => {
  const model = await read("../../src/models/Property.ts");
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/invoice-profile/route.ts");
  const page = await read("../../src/app/workspace/invoice-settings/page.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  assert.match(model, /taxRegistrationNumber/);
  assert.match(model, /invoicePrefix/);
  assert.match(route, /access\.role !== "tenant_owner"/);
  assert.match(route, /Boolean\(taxRegistrationLabel\) !== Boolean\(taxRegistrationNumber\)/);
  assert.match(route, /Object\.keys\(fieldLimits\)\.some/);
  assert.match(route, /Object\.entries\(fieldLimits\)\.some/);
  assert.match(route, /unsupported invoice profile fields/);
  assert.match(route, /property\.invoice_profile\.updated/);
  assert.match(route, /configuredFields/);
  assert.doesNotMatch(route, /metadata:\s*\{[^}]*taxRegistrationNumber/);
  assert.match(page, /role: "tenant_owner"/);
  assert.match(shell, /href: "\/workspace\/invoice-settings"/);
});

test("booking statements show configured property identity without claiming statutory compliance", async () => {
  const invoice = await read("../../src/app/my-bookings/[bookingId]/invoice/page.tsx");
  const view = await read("../../src/components/InvoicePrintView.tsx");
  assert.match(invoice, /invoiceProfile\?\.invoicePrefix/);
  assert.match(invoice, /taxRegistrationNumber/);
  assert.match(invoice, /invoiceFooterNote/);
  assert.match(view, /Tax jurisdiction/);
  assert.match(view, /do not independently certify statutory compliance/);
});
