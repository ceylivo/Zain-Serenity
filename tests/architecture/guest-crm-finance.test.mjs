import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("guest CRM is tenant/property scoped and restricts staff-only notes to guest managers", () => {
  const model = read("src/models/GuestCRMProfile.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guests/route.ts");
  assert.match(model, /tenantId: 1, propertyId: 1, guestUserId: 1/);
  assert.match(model, /maxlength: 500/);
  assert.match(route, /permission: "guest:manage"/);
  assert.match(route, /Booking\.exists/);
  assert.match(route, /MessageConversation\.aggregate/);
  assert.match(route, /PropertyReview\.aggregate/);
  assert.match(route, /writeAuditLog/);
  assert.doesNotMatch(route, /passwordHash|phone/);
});

test("cashier closing uses property-local day bounds and currency minor units", () => {
  const model = read("src/models/CashierClose.ts");
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/cashier-close/route.ts");
  assert.match(model, /openingFloatMinor/);
  assert.match(model, /expectedClosingMinor/);
  assert.match(model, /varianceMinor/);
  assert.match(model, /shiftDate: 1, shiftLabel: 1, currency: 1/);
  assert.match(route, /getZonedDayBounds/);
  assert.match(route, /toMinorUnits/);
  assert.match(route, /method: "cash_on_arrival"/);
  assert.match(route, /status: "succeeded"/);
  assert.match(route, /writeAuditLog/);
});

test("financial CSV exports are bounded and protect spreadsheet formulas", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/finance/route.ts");
  assert.match(route, /format"\) === "csv"/);
  assert.match(route, /limit\(5000\)/);
  assert.match(route, /raw\.startsWith/);
  assert.match(route, /text\/csv/);
  assert.match(route, /toMinorUnits/);
});

test("guest CRM and finance pages are discoverable and localized", () => {
  const shell = read("src/components/WorkspaceShell.tsx");
  const locale = read("src/lib/localeMessages.ts");
  assert.match(shell, /workspace\/guests/);
  assert.match(shell, /workspace\/finance/);
  assert.match(locale, /"workspace\.guests"/);
  assert.match(locale, /"workspace\.finance"/);
});
