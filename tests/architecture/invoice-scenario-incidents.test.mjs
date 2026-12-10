import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("booking invoice is owner-scoped and uses settled payment/refund records", () => {
  const page = read("src/app/my-bookings/[bookingId]/invoice/page.tsx");
  const view = read("src/components/InvoicePrintView.tsx");
  const passport = read("src/app/my-bookings/[bookingId]/passport/page.tsx");
  assert.match(page, /Booking\.findOne\(\{ _id: new mongoose\.Types\.ObjectId\(bookingId\), userId: session\.user\.id \}/);
  assert.match(page, /status: "completed"/);
  assert.match(page, /"succeeded", "refunded"/);
  assert.match(view, /window\.print\(\)/);
  assert.match(passport, /\/invoice/);
  assert.match(view, /do not independently certify statutory compliance/);
});

test("revenue scenario is bounded, currency-separated and does not mutate live pricing", () => {
  const route = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/intelligence/route.ts");
  const page = read("src/app/workspace/command-center/page.tsx");
  assert.match(route, /rateChangePercent < -50/);
  assert.match(route, /occupancyChangePoints < -30/);
  assert.match(route, /RoomType\.find/);
  assert.match(route, /capacityRoomNights/);
  assert.match(route, /Illustrative scenario only/);
  assert.match(route, /const dailyChecklist = leakage\.map/);
  assert.match(page, /Revenue scenario planner/);
  assert.match(page, /Daily operations copilot/);
});

test("platform incident register is owner-write, maintainer-read and concurrency guarded", () => {
  const route = read("src/app/api/platform/incidents/route.ts");
  const model = read("src/models/PlatformIncident.ts");
  const page = read("src/app/platform/incidents/page.tsx");
  const layout = read("src/app/platform/layout.tsx");
  assert.match(route, /getPlatformRole/);
  assert.match(route, /auth\.role !== "owner"/);
  assert.match(route, /expectedUpdatedAt/);
  assert.match(route, /\$slice: -50/);
  assert.match(model, /critical/);
  assert.match(model, /resolved/);
  assert.match(page, /Incident timeline/);
  assert.match(layout, /\/platform\/incidents/);
});
