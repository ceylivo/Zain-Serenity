import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/bookings/page.tsx", import.meta.url), "utf8");

test("admin booking date filters support either boundary and use half-open stay overlap", () => {
  assert.match(page, /if \(startDate \|\| endDate\)/);
  assert.match(page, /endDate < startDate/);
  assert.match(page, /Number\.NEGATIVE_INFINITY/);
  assert.match(page, /Number\.POSITIVE_INFINITY/);
  assert.match(page, /checkIn < endExclusive && checkOut > start/);
  assert.match(page, /invalidDateRange/);
});

test("desktop and mobile booking filters reset pagination and constrain date inputs", () => {
  assert.ok((page.match(/setSearch\(e\.target\.value\); setCurrentPage\(1\)/g) ?? []).length >= 2);
  assert.ok((page.match(/setStatusFilter\(e\.target\.value\); setCurrentPage\(1\)/g) ?? []).length >= 2);
  assert.ok((page.match(/setRoomFilter\(e\.target\.value\); setCurrentPage\(1\)/g) ?? []).length >= 2);
  assert.ok((page.match(/max=\{endDate \|\| undefined\}/g) ?? []).length === 2);
  assert.ok((page.match(/min=\{startDate \|\| undefined\}/g) ?? []).length === 2);
  assert.ok((page.match(/aria-label="Search bookings by room or guest"/g) ?? []).length === 2);
  assert.ok((page.match(/aria-label="Booking status filter"/g) ?? []).length === 2);
});
