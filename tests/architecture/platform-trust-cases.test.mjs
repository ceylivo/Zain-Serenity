import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("trust cases are tenant-bound, revisioned, platform-owner managed and audited", async () => {
  const model = await read("../../src/models/PlatformTrustCase.ts");
  const intake = await read("../../src/app/api/platform/trust-cases/route.ts");
  const update = await read("../../src/app/api/platform/trust-cases/[caseId]/route.ts");
  assert.match(model, /tenantId:.*required: true/);
  assert.match(model, /revision: \{ type: Number, required: true, default: 0/);
  assert.match(model, /internalNotes:/);
  assert.match(intake, /canManagePlatform\(\{ platformRole: auth\.role \}\)/);
  assert.match(intake, /Property\.findOne\(\{ _id: propertyId, tenantId \}\)/);
  assert.match(intake, /Booking\.findOne\(\{ _id: bookingId, tenantId/);
  assert.match(intake, /dbSession\.withTransaction/);
  assert.match(intake, /AuditLog\.create\(\[\{/);
  assert.match(intake, /session: dbSession/);
  assert.match(intake, /platform\.trust_case\.created/);
  assert.match(update, /canManagePlatform\(session\.user\)/);
  assert.match(update, /assignee\.isVerified !== true/);
  assert.match(update, /revision \}/);
  assert.match(update, /\$inc: \{ revision: 1 \}/);
  assert.match(update, /dbSession\.withTransaction/);
  assert.match(update, /AuditLog\.create\(\[\{/);
  assert.match(update, /session: dbSession/);
  assert.match(update, /platform\.trust_case\.updated/);
});

test("trust and dispute workspace is platform-only and maintainer mutation is disabled", async () => {
  const page = await read("../../src/app/platform/trust/page.tsx");
  const ui = await read("../../src/components/platform/PlatformTrustConsole.tsx");
  const layout = await read("../../src/app/platform/layout.tsx");
  assert.match(page, /getPlatformRole\(session\?\.user\)/);
  assert.match(ui, /canManage \? <section/);
  assert.match(ui, /Maintainer view is read-only/);
  assert.match(ui, /Internal notes/);
  assert.match(layout, /href:"\/platform\/trust"/);
});
