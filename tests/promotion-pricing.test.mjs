import test from "node:test";
import assert from "node:assert/strict";
import { calculatePromotionDiscount } from "../src/lib/promotionPricing.ts";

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
  assert.throws(() => calculatePromotionDiscount(Number.MAX_SAFE_INTEGER, {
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
