import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const moneySource = await readFile(new URL("../src/lib/money.ts", import.meta.url), "utf8");
const moneyCompiled = ts.transpileModule(moneySource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const moneyUrl = `data:text/javascript;base64,${Buffer.from(moneyCompiled).toString("base64")}`;
const pricingSource = (await readFile(new URL("../src/lib/promotionPricing.ts", import.meta.url), "utf8"))
  .replace('from "@/lib/money"', `from "${moneyUrl}"`);
const pricingCompiled = ts.transpileModule(pricingSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const pricing = await import(`data:text/javascript;base64,${Buffer.from(pricingCompiled).toString("base64")}`);
const { calculatePromotionDiscount } = pricing;

test("percentage promotion discounts are rounded in currency minor units", () => {
  const result = calculatePromotionDiscount(10_001, {
    discountType: "percentage", value: 12.5, currency: "USD",
  });
  assert.equal(result.discountMinor, 1_250);
  assert.equal(result.taxableSubtotalMinor, 8_751);
});

test("fixed promotions respect the subtotal and configured maximum discount", () => {
  const capped = calculatePromotionDiscount(20_000, {
    discountType: "fixed", value: 150, maxDiscount: 80, currency: "USD",
  });
  assert.equal(capped.discountMinor, 8_000);
  const bounded = calculatePromotionDiscount(2_000, {
    discountType: "fixed", value: 150, currency: "USD",
  });
  assert.equal(bounded.discountMinor, 2_000);
});

test("promotion minimum subtotal is enforced", () => {
  assert.throws(() => calculatePromotionDiscount(9_999, {
    discountType: "percentage", value: 10, minimumSubtotal: 100, currency: "USD",
  }), /minimum/);
});

test("promotion rejects invalid percentage, amount, currency and unsafe totals", () => {
  assert.throws(() => calculatePromotionDiscount(100, {
    discountType: "percentage", value: 101, currency: "USD",
  }), /100%/);
  assert.throws(() => calculatePromotionDiscount(100, {
    discountType: "fixed", value: -1, currency: "USD",
  }), /greater than zero/);
  assert.throws(() => calculatePromotionDiscount(100, {
    discountType: "fixed", value: 1, currency: "US",
  }), /currency/);
  assert.throws(() => calculatePromotionDiscount(Number.MAX_SAFE_INTEGER + 1, {
    discountType: "percentage", value: 100, currency: "JPY",
  }), /safe integer/);
});

test("zero subtotal can be priced without creating a negative amount", () => {
  const result = calculatePromotionDiscount(0, {
    discountType: "percentage", value: 50, currency: "JPY",
  });
  assert.equal(result.discountMinor, 0);
  assert.equal(result.taxableSubtotalMinor, 0);
});

test("promotion persistence and reservation integration enforce tenant scope and atomic redemption", async () => {
  const { readFile } = await import("node:fs/promises");
  const model = await readFile(new URL("../src/models/Promotion.ts", import.meta.url), "utf8");
  const redemption = await readFile(new URL("../src/models/PromotionRedemption.ts", import.meta.url), "utf8");
  const reservation = await readFile(new URL("../src/lib/inventoryReservation.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/promotions/route.ts", import.meta.url), "utf8");
  assert.match(model, /PromotionSchema\.index\(\{ tenantId: 1, propertyId: 1, code: 1 \}, \{ unique: true \}\)/);
  assert.match(redemption, /promotionId: 1, bookingId: 1 \}, \{ unique: true \}\)/);
  assert.match(reservation, /Promotion\.findOneAndUpdate\([\s\S]*?\$inc: \{ redemptionCount: 1 \}/);
  assert.match(reservation, /PromotionRedemption\.create\(\[[\s\S]*?\], \{ session \}\)/);
  assert.match(reservation, /calculatePromotionDiscount\(subtotalMinor/);
  assert.match(route, /permission: "promotion:manage"/);
  assert.match(route, /tenantId: scope\.tenantId, propertyId: scope\.propertyId/);
});
