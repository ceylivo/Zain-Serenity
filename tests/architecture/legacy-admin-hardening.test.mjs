import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const adminBookings = await readFile(new URL("../../src/app/api/admin/bookings/[id]/route.ts", import.meta.url), "utf8");
const adminUsers = await readFile(new URL("../../src/app/api/admin/users/route.ts", import.meta.url), "utf8");
const resetPassword = await readFile(new URL("../../src/app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
const passwordPolicy = await readFile(new URL("../../src/lib/passwordPolicy.ts", import.meta.url), "utf8");

test("legacy admin booking mutation rejects invalid IDs and malformed JSON", () => {
  assert.match(adminBookings, /mongoose\.isValidObjectId\(id\)/);
  assert.match(adminBookings, /Invalid JSON body/);
  assert.match(adminBookings, /A JSON object is required/);
});

test("legacy admin booking mutation is tenant-isolated and uses an atomic pending-state transition", () => {
  assert.match(adminBookings, /Booking\.findOne\(\{ _id: id, tenantId: null \}\)/);
  assert.match(adminBookings, /_id: id, tenantId: null, status: "pending"/);
  assert.match(adminBookings, /findOneAndUpdate/);
  assert.doesNotMatch(adminBookings, /Booking\.findByIdAndUpdate\(/);
});

test("admin user responses explicitly exclude authentication secrets", () => {
  assert.match(adminUsers, /select\("_id name email role isVerified createdAt"\)/);
  assert.doesNotMatch(adminUsers, /select\("-passwordHash"\)/);
  assert.match(adminUsers, /\.limit\(500\)/);
});

test("password reset enforces bcrypt's UTF-8 byte ceiling and normalizes email", () => {
  assert.match(resetPassword, /validatePassword\(newPassword\)/);
  assert.match(passwordPolicy, /Buffer\.byteLength\(password, "utf8"\) > PASSWORD_MAX_UTF8_BYTES/);
  assert.match(resetPassword, /email: email\.trim\(\)\.toLowerCase\(\)/);
});

test("booking notification HTML escapes untrusted text and validates image URLs", () => {
  assert.match(adminBookings, /function escapeHtml\(/);
  assert.match(adminBookings, /safeImageUrl\(/);
  assert.match(adminBookings, /escapeHtml\(room\?\.name/);
  assert.match(adminBookings, /escapeHtml\(a\)/);
});
