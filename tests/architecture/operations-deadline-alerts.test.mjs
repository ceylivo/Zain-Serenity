import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("scheduled operations deadline alerts are authenticated, bounded and tenant/property scoped", async () => {
  const route = await read("../../src/app/api/cron/operations-alerts/route.ts");
  const housekeeping = await read("../../src/models/HousekeepingTask.ts");
  const maintenance = await read("../../src/models/MaintenanceWorkOrder.ts");
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /crypto\.timingSafeEqual/);
  assert.match(route, /HousekeepingTask\.find/);
  assert.match(route, /MaintenanceWorkOrder\.find/);
  assert.match(route, /deadlineFilter\(now, horizon, \["open", "in_progress"\]\)/);
  assert.match(route, /dueAt: \{ \$lte: horizon \}/);
  assert.match(route, /\.limit\(BATCH_LIMIT\)/);
  assert.match(route, /Membership\.find/);
  assert.match(route, /member\.role === "tenant_owner"/);
  assert.match(route, /member\.role === "property_manager"/);
  assert.match(route, /member\.userId\.equals\(item\.assignedTo\)/);
  assert.match(route, /property\.tenantId\.toString\(\) !== item\.tenantId\.toString\(\)/);
  assert.match(housekeeping, /dueSoonAlertedFor/);
  assert.match(housekeeping, /overdueAlertedFor/);
  assert.match(housekeeping, /index\(\{ status: 1, dueAt: 1, _id: 1 \}\)/);
  assert.match(maintenance, /dueSoonAlertedFor/);
  assert.match(maintenance, /overdueAlertedFor/);
  assert.match(maintenance, /index\(\{ status: 1, dueAt: 1, _id: 1 \}\)/);
});

test("deadline alerts are idempotent, private and distinguish due-soon from overdue", async () => {
  const route = await read("../../src/app/api/cron/operations-alerts/route.ts");
  assert.match(route, /ops-deadline:/);
  assert.match(route, /\$setOnInsert/);
  assert.match(route, /upsert: true/);
  assert.match(route, /type: "system"/);
  assert.match(route, /"Cache-Control": "no-store"/);
  assert.match(route, /DUE_SOON_WINDOW_MS/);
  assert.match(route, /alertType/);
  assert.match(route, /dueSoonAlertedFor/);
  assert.match(route, /overdueAlertedFor/);
});
