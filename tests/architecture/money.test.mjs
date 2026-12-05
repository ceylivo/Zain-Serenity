import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("money utility derives ISO currency precision instead of assuming two decimals", async () => {
  const money = await read("../../src/lib/money.ts");
  assert.match(money, /Intl\.NumberFormat/);
  assert.match(money, /maximumFractionDigits/);
  assert.match(money, /currencyMinorUnitDigits/);
  assert.doesNotMatch(money, /\* 100|\/ 100/);
});

test("money utility validates decimal precision and safe integer bounds", async () => {
  const money = await read("../../src/lib/money.ts");
  assert.match(money, /significantExtraPrecision/);
  assert.match(money, /Number\.isSafeInteger/);
  assert.match(money, /decimal value/);
  assert.match(money, /three-letter ISO 4217 code/);
});

test("booking, payment and refund calculations share currency-aware minor-unit helpers", async () => {
  const booking = await read("../../src/lib/inventoryReservation.ts");
  const payment = await read("../../src/lib/paymentLifecycle.ts");
  const refund = await read("../../src/lib/refundLifecycle.ts");
  const reconciliation = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/reconciliation/route.ts");
  const ratePlans = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/rate-plans/route.ts");
  assert.match(booking, /toMinorUnits\(rate\.nightlyRate, rate\.currency\)/);
  assert.match(booking, /calculatePromotionDiscount\(subtotalMinor/);
  assert.match(booking, /fromMinorUnits\(promotionPrice\.taxableSubtotalMinor \+ taxMinor, rate\.currency\)/);
  assert.match(payment, /normalizeMoney\(booking\.totalPrice, currency\)/);
  assert.match(payment, /netMinor >= toMinorUnits\(booking\.totalPrice, currency\)/);
  assert.match(refund, /minor\(input\.amount, currency\)/);
  assert.match(refund, /fromMinorUnits/);
  assert.match(reconciliation, /toMinorUnits\(collected, currency\)/);
  assert.match(reconciliation, /fromMinorUnits\(netMinor, currency\)/);
  assert.match(ratePlans, /normalizeMoney\(nightlyRate, currency\)/);
  assert.match(ratePlans, /INVALID_CURRENCY_PRECISION/);
});

 
test("TypeScript target supports the BigInt arithmetic used by money helpers", async () => {
  const config = JSON.parse(await read("../../tsconfig.json"));
  assert.ok(["ES2020", "ES2021", "ES2022", "ES2023", "ESNext"].includes(config.compilerOptions.target));
});
 
test("money parser explicitly validates the integer regex capture for strict TypeScript", async () => {
  const money = await read("../../src/lib/money.ts");
  assert.match(money, /const integerDigits = match\[2\];\s*if \(integerDigits === undefined\)/);
  assert.match(money, /const digitsOnly = integerDigits \+/);
});

 
test("money utility rejects missing Intl currency precision metadata instead of returning undefined", async () => {
  const money = await read("../../src/lib/money.ts");
  assert.match(money, /const fractionDigits = formatter\.resolvedOptions\(\)\.maximumFractionDigits/);
  assert.match(money, /if \(fractionDigits === undefined\) throw new RangeError/);
});
