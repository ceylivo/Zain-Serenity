import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/bookings/route.ts", import.meta.url), "utf8");
const availability = await readFile(new URL("../../src/lib/checkAvailability.ts", import.meta.url), "utf8");
const room = await readFile(new URL("../../src/models/Room.ts", import.meta.url), "utf8");

test("legacy booking serializes competing reservations through a transactional room write", () => {
  assert.match(route, /mongoose\.startSession\(\)/);
  assert.match(route, /sessionDb\.withTransaction/);
  assert.match(route, /Room\.findOneAndUpdate\([\s\S]*?\$inc: \{ bookingLockVersion: 1 \}[\s\S]*?session: sessionDb/);
  assert.match(route, /isRoomAvailable\(roomId, start, end, sessionDb\)/);
  assert.match(route, /Booking\.create\(\[[\s\S]*?\], \{ session: sessionDb \}\)/);
});

test("availability overlap check participates in the caller transaction", () => {
  assert.match(availability, /checkIn: \{ \$lt: checkOut \}/);
  assert.match(availability, /checkOut: \{ \$gt: checkIn \}/);
  assert.match(availability, /if \(session\) query = query\.session\(session\)/);
});

test("room schema provides a persisted lock version for legacy booking serialization", () => {
  assert.match(room, /bookingLockVersion: \{ type: Number, default: 0, min: 0 \}/);
});
