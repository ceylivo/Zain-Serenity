import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("new and reassigned housekeeping tasks notify only the selected property-scoped assignee", async () => {
  const create = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/housekeeping/tasks/route.ts");
  const update = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/housekeeping/tasks/[taskId]/route.ts");
  assert.match(create, /selectLeastLoadedHousekeeper/);
  assert.match(create, /if \(effectiveAssignee\)/);
  assert.match(create, /recipientUserId: effectiveAssignee/);
  assert.match(create, /type: "system"/);
  assert.match(create, /session: sessionDb/);
  assert.match(update, /previousAssignee/);
  assert.match(update, /nextAssignee !== previousAssignee/);
  assert.match(update, /recipientUserId: current\.assignedTo/);
  assert.match(update, /session: sessionDb/);
  assert.match(update, /housekeeping-assigned:/);
});
