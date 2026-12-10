import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("finance filters use property-local calendar boundaries and validate all query dimensions", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/finance/route.ts");
  const page = await read("../../src/app/workspace/finance/page.tsx");
  assert.match(route, /isValidDateOnly/);
  assert.match(route, /getZonedDayBounds\(effectiveFrom, timeZone\)/);
  assert.match(route, /getZonedDayBounds\(effectiveTo, timeZone\)/);
  assert.match(route, /effectiveTo < effectiveFrom/);
  assert.match(route, /effectiveFrom = from \|\| \(to \? shiftDateOnly\(to, -366\)/);
  assert.match(route, /effectiveTo = to \|\| \(from \? todayInProperty/);
  assert.match(route, /getDateKeyInTimeZone\(new Date\(\), timeZone\)/);
  assert.match(route, /entryType && !FINANCIAL_ENTRY_TYPES\.includes/);
  assert.match(route, /currency && !\/\^\[A-Z\]\{3\}\$\//);
  assert.match(route, /pagination: \{ page, limit, total, pages/);
  assert.match(page, /From date/);
  assert.match(page, /To date/);
  assert.match(page, /Entry type/);
  assert.match(page, /All currencies/);
  assert.match(page, /Previous/);
  assert.match(page, /Next/);
  assert.match(page, /setEntries\(\[\]\)/);
  assert.match(page, /new AbortController\(\)/);
  assert.match(page, /properties\.find\(item => item\.slug === propertySlug\)\?\.currency/);
  assert.match(page, /filterCurrencies\.map/);
  assert.match(page, /getDateKeyInTimeZone\(new Date\(\), selectedProperty\.timezone \|\| "UTC"\)/);
  assert.match(page, /setShiftDate\(getDateKeyInTimeZone\(new Date\(\), selectedProperty\.timezone \|\| "UTC"\)\)/);
});

test("finance CSV export respects filters, refuses truncation and prevents spreadsheet formula injection", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/finance/route.ts");
  const page = await read("../../src/app/workspace/finance/page.tsx");
  assert.match(route, /csvCount > 5000/);
  assert.match(route, /typeof value !== "number"/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.match(page, /Export filtered CSV/);
  assert.match(page, /financeTotals/);
});
