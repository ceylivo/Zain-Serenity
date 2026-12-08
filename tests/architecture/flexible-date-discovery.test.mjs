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
});

test("stay fit scoring is disclosed and rating/sort filters are limited to the current page", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  assert.match(page, /function stayFitScore/);
  assert.match(page, /sortBy === "rating"/);
  assert.match(page, /sortBy === "reviews"/);
  assert.match(page, /sortPageNote/);
  assert.match(page, /fitScoreHint/);
});
