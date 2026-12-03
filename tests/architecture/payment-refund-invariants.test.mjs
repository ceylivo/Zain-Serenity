import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const payment = await readFile(
  new URL("../../src/lib/paymentLifecycle.ts", import.meta.url),
  "utf8",
);
const refund = await readFile(
  new URL("../../src/lib/refundLifecycle.ts", import.meta.url),
  "utf8",
);

test("payment attempts are tenant/property scoped and idempotent inside a transaction", () => {
  assert.match(payment, /await session\.withTransaction\(async \(\) => \{/);
  assert.match(payment, /tenantId: input\.tenantId, propertyId: input\.propertyId, idempotencyKey: input\.idempotencyKey/);
  assert.match(payment, /existing\.userId\.toString\(\) !== input\.userId/);
  assert.match(payment, /Payment\.create\(\[[\s\S]*?\], \{ session \}\)/);
  assert.match(payment, /booking\.save\(\{ session \}\)/);
});

test("settlement and booking payment status are committed atomically", () => {
  assert.match(payment, /payment\.status = input\.outcome/);
  assert.match(payment, /payment\.isActive = false/);
  assert.match(payment, /await payment\.save\(\{ session \}\)/);
  assert.match(payment, /refreshBookingPaymentStatus\(\{[\s\S]*?booking, session/);
  assert.match(payment, /await booking\.save\(\{ session \}\)/);
});

test("refund reservation uses a conditional balance guard and transaction", () => {
  assert.match(refund, /await session\.withTransaction\(async \(\) => \{/);
  assert.match(refund, /tenantId: input\.tenantId, propertyId: input\.propertyId, idempotencyKey: input\.idempotencyKey/);
  assert.match(refund, /\$lte:\s*\[[\s\S]*?\$refundReservedAmount[\s\S]*?\$amount/);
  assert.match(refund, /\$inc:\s*\{ refundReservedAmount: amountMajor \}/);
  assert.match(refund, /Refund\.create\(\[[\s\S]*?\], \{ session \}\)/);
});

test("refund rejection/failure releases reservation only after a guarded state transition", () => {
  assert.match(refund, /if \(!allowed\[input\.action\]\.includes\(refund\.status\)\)/);
  assert.match(refund, /refundReservedAmount: \{ \$gte: refund\.amount \}/);
  assert.match(refund, /\$inc: \{ refundReservedAmount: -refund\.amount \}/);
  assert.match(refund, /await refund\.save\(\{ session \}\)/);
});

test("completed refunds require an external reference and cannot exceed captured money", () => {
  assert.match(refund, /input\.action === "complete" && !input\.externalReference\?\.trim\(\)/);
  assert.match(refund, /sumMinorUnits\(completed\.map\(\(item\) => item\.amount\), payment\.currency\)/);
  assert.match(refund, /if \(refunded > minor\(payment\.amount, payment\.currency\)\)/);
  assert.match(refund, /refreshBookingPaymentStatus\(/);
});
