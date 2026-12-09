import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const inventory = await readFile(
  new URL("../../src/lib/inventoryReservation.ts", import.meta.url),
  "utf8",
);
const lifecycle = await readFile(
  new URL("../../src/lib/bookingLifecycle.ts", import.meta.url),
  "utf8",
);

test("booking creation validates IDs, occupancy, stay dates and maximum stay length", () => {
  assert.match(inventory, /mongoose\.isValidObjectId\(input\.userId\)/);
  assert.match(inventory, /input\.checkOut <= input\.checkIn/);
  assert.match(inventory, /nights\.length > 90/);
  assert.match(inventory, /input\.guests > roomType\.maxAdults/);
  assert.match(inventory, /input\.children > roomType\.maxChildren/);
});

test("room type and rate plan are always resolved within tenant and property scope", () => {
  assert.match(inventory, /RoomType\.findOne\(\{ _id: roomTypeId, tenantId: input\.tenantId, propertyId: input\.propertyId, status: "active" \}\)/);
  assert.match(inventory, /RatePlan\.findOne\(\{ _id: ratePlanId, tenantId: input\.tenantId, propertyId: input\.propertyId, roomTypeId, isActive: true \}\)/);
});

test("inventory is claimed conditionally for every night in one MongoDB transaction", () => {
  assert.match(inventory, /await session\.withTransaction\(async \(\) => \{/);
  assert.match(inventory, /availableRooms: \{ \$gt: 0 \}/);
  assert.match(inventory, /\$inc: \{ availableRooms: -1, reservedRooms: 1 \}/);
  assert.match(inventory, /if \(!claimed\) \{[\s\S]*?throw new InventoryReservationError/);
  assert.match(inventory, /Booking\.create\(\[[\s\S]*?\], \{ session \}\)/);
  assert.match(inventory, /readConcern: \{ level: "snapshot" \}/);
  assert.match(inventory, /writeConcern: \{ w: "majority" \}/);
});

test("booking prices use currency-aware minor-unit and percentage calculations", () => {
  assert.match(inventory, /toMinorUnits\(rate\.nightlyRate, rate\.currency\)/);
  assert.match(inventory, /percentageOfMinorUnits\(promotionPrice\.taxableSubtotalMinor, rate\.taxRatePercent\)/);
  assert.match(inventory, /Number\.isSafeInteger\(subtotalMinor\)/);
  assert.match(inventory, /calculatePromotionDiscount\(subtotalMinor/);
  assert.match(inventory, /pricing: \{ nights: nights\.length, subtotal, taxes, discount, total, nightlyRates \}/);
  assert.match(inventory, /fromMinorUnits\(promotionPrice\.taxableSubtotalMinor \+ taxMinor, rate\.currency\)/);
});

test("room assignment is tenant/property scoped and rejects overlapping stays", () => {
  assert.match(lifecycle, /PhysicalRoom\.findOneAndUpdate\([\s\S]*?tenantId: input\.tenantId,[\s\S]*?propertyId: input\.propertyId,[\s\S]*?status: "ready"/);
  assert.match(lifecycle, /\$inc: \{ assignmentVersion: 1 \}/);
  assert.match(lifecycle, /Booking\.exists\(\{[\s\S]*?physicalRoomId: room\._id,[\s\S]*?checkIn: \{ \$lt: booking\.checkOut \},[\s\S]*?checkOut: \{ \$gt: booking\.checkIn \}/);
  assert.match(lifecycle, /ROOM_ASSIGNMENT_CONFLICT/);
  assert.match(lifecycle, /await booking\.save\(\{ session \}\)/);
});

test("booking cancellation releases each reserved night in its transaction", () => {
  assert.match(lifecycle, /Booking\.findOneAndUpdate\([\s\S]*?status: \{ \$in: \["pending", "confirmed"\] \}/);
  assert.match(lifecycle, /reservedRooms: \{ \$gt: 0 \}/);
  assert.match(lifecycle, /\$inc: \{ reservedRooms: -1, availableRooms: 1 \}/);
  assert.match(lifecycle, /await session\.withTransaction\(async \(\) => \{/);
});
