import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("tenant moderation is owner-only, bounded, rate-limited and atomically audited", async () => {
  const route = await readFile(new URL("../../src/app/api/platform/tenants/[tenantId]/status/route.ts", import.meta.url), "utf8");
  assert.match(route, /mongoose\.isValidObjectId\(session\.user\.id\)/);
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /rateLimit\("platform-tenant-status:/);
  assert.match(route, /isRecord\(input\)/);
  assert.match(route, /reason\.length < 10/);
  assert.match(route, /dbSession\.withTransaction/);
  assert.match(route, /AuditLog\.create\(\[\{/);
  assert.match(route, /session: dbSession/);
});
