import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("traveller property comparison is bounded and keeps currencies separate", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  const locale = read("src/lib/localeMessages.ts");
  assert.match(page, /selectedForCompare\.length >= 4/);
  assert.match(page, /selectedForCompare\.length < 2/);
  assert.match(page, /aria-modal="true"/);
  assert.match(page, /formatMoney\(item\.startingRate\.amount, item\.startingRate\.currency/);
  assert.match(page, /directory\.fitScore/);
  assert.match(page, /minimumRating/);
  assert.match(locale, /"directory\.compareTitle": "Compare properties"/);
  assert.match(locale, /"directory\.compareTitle": "پراپرٹیز کا موازنہ"/);
});

test("flexible date discovery offers nearby windows without silently changing guest dates", () => {
  const page = read("src/components/PropertyDirectory.tsx");
  assert.match(page, /const offsets = \[-2, -1, 1, 2\]/);
  assert.match(page, /alternativeIn/);
  assert.match(page, /alternativeOut/);
  assert.match(page, /setCheckIn\(suggestion\.checkIn\)/);
  assert.match(page, /setCheckOut\(suggestion\.checkOut\)/);
  assert.match(page, /directory\.flexibleDates/);
});
