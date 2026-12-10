import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("tenant deletion requests require active owner membership and exact slug confirmation", async () => {
  const model = await read("../../src/models/TenantDeletionRequest.ts");
  const route = await read("../../src/app/api/tenants/[tenantSlug]/deletion-request/route.ts");
  const cancel = await read("../../src/app/api/tenants/[tenantSlug]/deletion-request/[requestId]/route.ts");
  const panel = await read("../../src/components/TenantDeletionRequestPanel.tsx");
  assert.match(model, /status: \{ type: String, enum: \["requested", "approved", "rejected", "cancelled"\]/);
  assert.match(route, /role: "tenant_owner"/);
  assert.match(route, /confirmationSlug !== tenant\.slug/);
  assert.match(route, /reason\.length < 20 \|\| reason\.length > 1000/);
  assert.match(route, /tenant\.deletion_requested/);
  assert.match(cancel, /status: "requested"/);
  assert.match(cancel, /tenant\.deletion_request_cancelled/);
  assert.match(panel, /Type the exact workspace slug/);
  assert.match(panel, /Cancel pending request/);
});

test("approved deletion review archives workspace and properties without claiming data erasure", async () => {
  const route = await read("../../src/app/api/platform/deletion-requests/[requestId]/route.ts");
  const page = await read("../../src/app/platform/deletions/page.tsx");
  const ui = await read("../../src/components/platform/PlatformDeletionQueue.tsx");
  const layout = await read("../../src/app/platform/layout.tsx");
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /dbSession\.withTransaction/);
  assert.match(route, /status: "archived"/);
  assert.match(route, /status: "inactive"/);
  assert.match(route, /dataErasurePerformed: false/);
  assert.match(route, /data remains retained pending a separate lawful erasure process/);
  assert.match(page, /does not physically erase financial, audit or guest records/);
  assert.match(ui, /Approve & archive workspace/);
  assert.match(ui, /does not delete retained financial, audit or guest records/);
  assert.match(layout, /href:"\/platform\/deletions"/);
});
