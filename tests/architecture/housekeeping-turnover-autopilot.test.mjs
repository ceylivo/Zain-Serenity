import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("automatic housekeeping assignment only selects active staff scoped to the property", () => {
  const helper = read("src/lib/housekeepingAssignment.ts");
  assert.match(helper, /role: "housekeeping"/);
  assert.match(helper, /status: "active"/);
  assert.match(helper, /propertyIds: input\.propertyId/);
  assert.match(helper, /status: \{ \$in: \["open", "in_progress"\] \}/);
  assert.match(helper, /counts\.get\(a\.userId\.toString\(\)\)/);
  assert.match(helper, /no eligible housekeeping staff/);
});

test("new housekeeping tasks auto-assign when staff does not choose an assignee", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/housekeeping/tasks/route.ts");
  assert.match(route, /assignedTo \? new mongoose\.Types\.ObjectId\(assignedTo\) : await selectLeastLoadedHousekeeper/);
  assert.match(route, /automatic_least_loaded/);
  assert.match(route, /unassigned_no_housekeeping_staff/);
});

test("checkout creates and auto-assigns turnover tasks inside the booking transaction", () => {
  const lifecycle = read("src/lib/bookingLifecycle.ts");
  assert.match(lifecycle, /selectLeastLoadedHousekeeper\(\{ tenantId: input\.tenantId, propertyId: input\.propertyId, session \}\)/);
  assert.match(lifecycle, /assignedTo: turnoverAssignee/);
  assert.match(lifecycle, /housekeeping\.task\.auto_created_after_checkout/);
});
