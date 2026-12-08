import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("public property directory applies exact published amenity filters before pagination", () => {
  const route = read("src/app/api/public/properties/route.ts");
  assert.match(route, /RoomType\.distinct\("propertyId"/);
  assert.match(route, /amenities:new RegExp/);
  assert.match(route, /propertyMatch\._id=\{\$in:matchingPropertyIds\}/);
  assert.match(route, /amenities:amenitiesByProperty/);
  assert.match(route, /capacity:capacityByProperty/);
  const model = read("src/models/RoomType.ts");
  assert.match(model, /status: 1, amenities: 1, propertyId: 1/);
});

test("traveller comparison is bounded to four and preserves native currencies", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  assert.match(page, /current\\.length\\s*>=\\s*4/);
  assert.match(page, /aria-modal="true"/);
  assert.match(page, /compareCurrencyNote/);
  assert.match(page, /item\.startingRate\.currency/);
  assert.match(page, /item\.capacity\?\.maxAdults/);
});

test("directory comparison and amenity filters have English and Urdu labels", () => {
  const locale = read("src/lib/localeMessages.ts");
  for (const key of ["directory.amenity", "directory.compareTitle", "directory.compareCurrencyNote", "directory.guestCapacityMatch"]) {
    assert.equal((locale.match(new RegExp('"' + key.replaceAll(".", "\\.") + '"', "g")) || []).length, 2);
  }
});
