import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("shift handover checklist completion is property-scoped, version-checked and audited", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/handovers/route.ts");
  const model = await read("../../src/models/ShiftHandover.ts");
  const page = await read("../../src/app/workspace/command-center/page.tsx");
  assert.ok(model.includes("completed: boolean"));
  assert.ok(model.includes("attendanceNotes"));
  assert.ok(route.includes('body.action === "complete_item" || body.action === "reopen_item"'));
  assert.ok(route.includes("updatedAt: new Date(body.updatedAt)"));
  assert.ok(route.includes("`outstandingItems.${itemIndex}.completed`"));
  assert.ok(route.includes("operations.shift_handover.item_updated"));
  assert.ok(route.includes("rawAttendance"));
  assert.ok(page.includes("toggleHandoverItem"));
  assert.ok(page.includes("Optional shift attendance note"));
  assert.ok(page.includes("outstandingItems.filter(task => !task.completed)"));
});

test("staff messaging supports tenant-scoped assignment and private notes", async () => {
  const model = await read("../../src/models/MessageConversation.ts");
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  const page = await read("../../src/app/workspace/messages/page.tsx");
  assert.ok(model.includes("assignedTo"));
  assert.ok(model.includes("internalNotes"));
  assert.ok(model.includes("firstStaffResponseAt"));
  assert.ok(route.includes('body.action === "assign"'));
  assert.ok(route.includes('body.action === "internal_note"'));
  assert.ok(route.includes('action: "message.conversation_assigned"'));
  assert.ok(route.includes('action: "message.internal_note_added"'));
  assert.ok(route.includes("firstResponseMinutes"));
  assert.ok(route.includes('propertyIds: resolved.property.propertyId'));
  assert.ok(page.includes("assignConversation"));
  assert.ok(page.includes("addInternalNote"));
  assert.ok(page.includes("Staff-only internal notes"));
  assert.ok(page.includes("messages.quickReplyTemplates"));
  const locales = await read("../../src/lib/localeMessages.ts");
  assert.match(locales, /"messages\.quickReplyTemplates": "Quick reply templates"/);
  assert.match(locales, /"messages\.quickReplyTemplates": "فوری جوابات کے سانچے"/);
  assert.ok(page.includes("Average first response"));
});

test("staff replies update response tracking while guests cannot read internal notes", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  assert.ok(route.includes("if (isStaff) {"));
  assert.ok(route.includes("conversation.lastRespondedAt = new Date()"));
  assert.ok(route.includes("resolved.staff ? (conversation.internalNotes ?? [])"));
  assert.ok(route.includes("internalNotes: resolved.staff"));
});

test("property messaging reports historical first-response average, median and one-hour SLA rate", async () => {
  const metricsRoute = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/metrics/route.ts");
  const page = await read("../../src/app/workspace/messages/page.tsx");
  assert.ok(metricsRoute.includes('permission: "message:read"'));
  assert.ok(metricsRoute.includes("withinOneHourPercent"));
  assert.ok(metricsRoute.includes("medianMinutes"));
  assert.ok(metricsRoute.includes("daily"));
  assert.ok(page.includes('"/metrics?days=30"'));
  assert.ok(page.includes("Median"));
  assert.ok(page.includes("Within 1h"));
});
