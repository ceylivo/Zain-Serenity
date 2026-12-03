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
  assert.match(adminItem, /const data = pickFields\(body\)/);
  assert.match(adminItem, /validate\(data\)/);
  assert.match(adminItem, /runValidators: true/);
  assert.match(adminItem, /findByIdAndUpdate\(id, data as unknown as Partial<IRoom>/);
});

test("customer booking response does not invent a currency for unclassified legacy data", () => {
  assert.match(customerBookings, /currency: booking\.currency \?\? property\?\.currency \?\? null/);
  assert.doesNotMatch(customerBookings, /currency: booking\.currency \?\? property\?\.currency \?\? "PKR"/);
});

test("admin room deletion is a reversible soft-disable that preserves booking history", () => {
  assert.match(adminItem, /status: "inactive"/);
  assert.match(adminItem, /findByIdAndUpdate/);
  assert.doesNotMatch(adminItem, /findByIdAndDelete/);
});

test("email verification initializes JWT token version for immediate revocation checks", async () => {
  const verifyRoute = await readFile(new URL("../../src/app/api/auth/verify/route.ts", import.meta.url), "utf8");
  assert.match(verifyRoute, /tokenVersion: user\.tokenVersion \?\? 0/);
});
