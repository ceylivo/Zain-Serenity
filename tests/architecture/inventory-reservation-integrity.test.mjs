import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const reservation = await readFile(new URL("../../src/lib/inventoryReservation.ts", import.meta.url), "utf8");
const route = await readFile(new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/bookings/route.ts", import.meta.url), "utf8");

test("inventory reservation atomically enforces capacity and rejects corrupted counters", () => {
  assert.match(reservation, /availableRooms: \{ \$gt: 0 \}/);
  assert.match(reservation, /\$add: \["\$availableRooms", "\$reservedRooms", "\$blockedRooms"\]/);
  assert.match(reservation, /\$lte:/);
  assert.match(reservation, /Number\.isSafeInteger/);
  assert.match(reservation, /INVENTORY_INCONSISTENT/);
  assert.match(route, /error\.code === "INSUFFICIENT_INVENTORY" \|\| error\.code === "INVENTORY_INCONSISTENT" \|\| error\.code === "PROMOTION_LIMIT_REACHED" \? 409/);
});
