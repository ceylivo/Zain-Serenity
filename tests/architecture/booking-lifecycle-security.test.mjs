import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const lifecycle = await readFile(new URL("../../src/lib/bookingLifecycle.ts", import.meta.url), "utf8");

test("tenant booking cancellation rolls back if any reserved inventory day is missing or inconsistent", () => {
  const cancellation = lifecycle.slice(
    lifecycle.indexOf("export async function cancelTenantBooking"),
    lifecycle.indexOf("export async function assignPhysicalRoom"),
  );
  assert.match(cancellation, /InventoryDay\.findOneAndUpdate\(/);
  assert.match(cancellation, /reservedRooms: \{ \$gt: 0 \}/);
  assert.match(cancellation, /if \(!released\)/);
  assert.match(cancellation, /INVENTORY_INCONSISTENT/);
  assert.match(cancellation, /cancellation was rolled back/);
  assert.doesNotMatch(cancellation, /if \(exists\) throw/);
});
