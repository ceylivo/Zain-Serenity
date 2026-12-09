import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("guest service requests use monotonic status transitions and require a guest-visible resolution note", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guest-requests/route.ts");
  const page = await read("../../src/app/workspace/guest-requests/page.tsx");
  assert.ok(route.includes('open: ["in_progress", "resolved", "closed"]'));
  assert.ok(route.includes('resolved: ["closed"]'));
  assert.ok(route.includes("RESPONSE_REQUIRED"));
  assert.ok(route.includes("guest_service_request.updated"));
  assert.ok(page.includes("before resolving or closing this request"));
});
