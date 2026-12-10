import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("flexible date suggestions only run after exact-date zero results and preserve the stay length", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  assert.match(page, /body\.data\.length === 0/);
  assert.match(page, /const offsets = \[-2, -1, 1, 2\]/);
  assert.match(page, /shiftDate\(checkIn, offset\)/);
  assert.match(page, /shiftDate\(checkOut, offset\)/);
  assert.match(page, /setCheckIn\(item\.checkIn\);setCheckOut\(item\.checkOut\)/);
  assert.match(page, /if \(amenity\) alternativeParams\.set\("amenity", amenity\)/);
  assert.match(page, /sort: "total_low", currency: priceCurrency/);
  assert.match(page, /alternativeBody\.pagination\?\.total/);
  assert.match(page, /availabilitySearchCapped/);
  assert.match(page, /searchCapped: Boolean\(alternativeBody\.pagination\?\.searchCapped\)/);
  assert.match(page, /suggestions\.some\(item => item\.searchCapped\)/);
});

test("recommended stay-fit scoring is disclosed while rating and sort filters are server-side", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  assert.match(page, /const stayFitScore =/);
  assert.match(page, /const visibleProperties = properties/);
  assert.match(page, /params\.set\("sort", sortBy\)/);
  assert.match(page, /directory\.globalSortNote/);
  assert.match(page, /fitScoreHint/);
});
