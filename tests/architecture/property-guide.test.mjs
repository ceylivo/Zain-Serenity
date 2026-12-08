import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("property guide writes require property update permission and are audited", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guide/route.ts");
  assert.match(route, /permission: "property:update"/);
  assert.match(route, /writeAuditLog/);
  assert.match(route, /facilityCount/);
  assert.match(route, /localRecommendations/);
  assert.match(route, /length > 20/);
});

test("guest passport reveals property guide only for confirmed or checked-in owned bookings", () => {
  const page = read("src/app/my-bookings/[bookingId]/passport/page.tsx");
  assert.match(page, /Booking\.findOne\(\{[\s\S]*userId: session\.user\.id/);
  assert.match(page, /\["confirmed", "checked_in"\]\.includes\(booking\.status\)/);
  assert.match(page, /guideAccess && booking\.tenantId && booking\.propertyId/);
  assert.match(page, /PropertyGuide\.findOne\(\{ tenantId: booking\.tenantId, propertyId: booking\.propertyId \}\)/);
  assert.match(page, /guide\.wifi\.password/);
});

test("property guide has a unique tenant/property boundary and bilingual workspace navigation", () => {
  const model = read("src/models/PropertyGuide.ts");
  const shell = read("src/components/WorkspaceShell.tsx");
  const locale = read("src/lib/localeMessages.ts");
  assert.match(model, /PropertyGuideSchema\.index\(\{ tenantId: 1, propertyId: 1 \}, \{ unique: true \}\)/);
  assert.match(shell, /workspace\/property-guide/);
  assert.equal((locale.match(/"workspace\.propertyGuide"/g) || []).length, 2);
});
