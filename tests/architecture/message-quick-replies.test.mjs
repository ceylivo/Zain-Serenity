import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");
test("quick reply templates are bounded, property-scoped and audited", () => {
  const model = read("src/models/MessageQuickReplyTemplate.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/quick-replies/route.ts");
  assert.match(model, /maxlength: 60/);
  assert.match(model, /maxlength: 600/);
  assert.match(route, /tenantId: auth\.access\.tenantId, propertyId: auth\.access\.propertyId/);
  assert.match(route, /Only property owners and managers can manage quick replies/);
  assert.match(route, /updatedAt: new Date\(body\.updatedAt\)/);
  assert.match(route, /messaging\.quick_reply\.created/);
  assert.match(route, /messaging\.quick_reply\.archived/);
});
test("workspace exposes saved quick reply editing and archive controls", () => {
  const page = read("src/app/workspace/messages/page.tsx");
  assert.match(page, /loadQuickReplyTemplates/);
  assert.match(page, /saveQuickReplyTemplate/);
  assert.match(page, /archiveQuickReplyTemplate/);
  assert.match(page, /messages\.templateEdit/);
});
