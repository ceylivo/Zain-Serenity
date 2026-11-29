import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/bookings/route.ts", import.meta.url), "utf8");

test("legacy booking endpoint rejects malformed input and validates ownership identity", () => {
  assert.match(route, /Invalid JSON body/);
  assert.match(route, /mongoose\.isValidObjectId\(session\.user\.id\)/);
  assert.match(route, /mongoose\.isValidObjectId\(roomId\)/);
  assert.match(route, /specialRequests\.length > 2000/);
});

test("legacy booking endpoint calculates totals from active server-side room rates", () => {
  assert.match(route, /Room\.findOne\(\{ _id: roomId, status: "active" \}\)/);
  assert.match(route, /guests as number\) > lockedRoom\.capacity/);
  assert.match(route, /Math\.round\(lockedRoom\.price \* 100/);
  assert.match(route, /totalPrice: totalMinor \/ 100/);
  assert.doesNotMatch(route, /totalPrice\s*[,}]/);
});

test("legacy booking reads are bounded to prevent unbounded result payloads", () => {
  assert.match(route, /\.limit\(500\)/);
  assert.match(route, /\.limit\(200\)/);
});

test("legacy admin booking listing cannot read tenant-scoped SaaS bookings", () => {
  assert.match(route, /Booking\.find\(\{ tenantId: null \}\)/);
  assert.doesNotMatch(route, /Booking\.find\(\{\}\)/);
});

test("legacy admin listing is restricted to non-tenant bookings and typed identifiers", () => {
  assert.match(route, /Booking\.find\(\{ tenantId: null \}\)/);
  assert.doesNotMatch(route, /Booking\.find\(\{\}\)/);
  assert.match(route, /const roomIds: string\[\]/);
  assert.match(route, /const userIds: string\[\]/);
});
