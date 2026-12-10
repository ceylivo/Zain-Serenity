import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");
test("staff attendance is tenant/property scoped and prevents concurrent open shifts", () => {
  const model = read("src/models/StaffAttendance.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/attendance/route.ts");
  assert.match(model, /one_open_shift_per_staff_property/);
  assert.match(model, /partialFilterExpression: \{ status: "open" \}/);
  assert.match(route, /resolveTenantAccess\(\{ userId: session\.user\.id, tenantSlug, propertySlug, permission: "property:read" \}\)/);
  assert.match(route, /tenantId: auth\.access\.tenantId, propertyId: auth\.access\.propertyId/);
  assert.match(route, /clockInAt: new Date\(\)/);
  assert.match(route, /findOneAndUpdate\([\s\S]*status: "open"/);
});
test("attendance history is self-scoped for staff and manager-readable for property leaders", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/attendance/route.ts");
  assert.match(route, /const managers = new Set\(\["tenant_owner", "property_manager"\]\)/);
  assert.match(route, /if \(!managers\.has\(auth\.access\.role\)\) filter\.userId/);
  assert.match(route, /clockRoles/);
});
test("workspace exposes attendance in English and Urdu", () => {
  const shell = read("src/components/WorkspaceShell.tsx");
  const locale = read("src/lib/localeMessages.ts");
  assert.match(shell, /href: "\/workspace\/attendance"/);
  assert.match(locale, /"attendance\.title": "Staff time clock"/);
  assert.match(locale, /"attendance\.title": "عملے کی حاضری"/);
});
