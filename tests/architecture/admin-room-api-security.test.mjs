import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const adminCollection = await readFile(new URL("../../src/app/api/admin/rooms/route.ts", import.meta.url), "utf8");
const adminItem = await readFile(new URL("../../src/app/api/admin/rooms/[id]/route.ts", import.meta.url), "utf8");
const customerBookings = await readFile(new URL("../../src/app/api/my-bookings/route.ts", import.meta.url), "utf8");

test("admin room creation only persists allowlisted, validated fields", () => {
  assert.match(adminCollection, /CREATE_FIELDS/);
  assert.match(adminCollection, /pickFields\(body, CREATE_FIELDS\)/);
  assert.match(adminCollection, /invalidRoomData\(data, true\)/);
  assert.doesNotMatch(adminCollection, /Room\.create\(\s*body/);
});

test("admin room updates reject invalid IDs and unknown or invalid fields", () => {
  assert.match(adminItem, /mongoose\.isValidObjectId\(id\)/);
  assert.match(adminItem, /UPDATE_FIELDS/);
  assert.match(adminItem, /pickFields\(body\)/);
  assert.match(adminItem, /validate\(data\)/);
  assert.match(adminItem, /runValidators: true/);
  assert.doesNotMatch(adminItem, /findByIdAndUpdate\(id,\s*data/);
});

test("customer booking response does not invent a currency for unclassified legacy data", () => {
  assert.match(customerBookings, /currency: booking\.currency \?\? property\?\.currency \?\? null/);
  assert.doesNotMatch(customerBookings, /currency: booking\.currency \?\? property\?\.currency \?\? "PKR"/);
});
