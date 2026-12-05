import { fromMinorUnits, percentageOfMinorUnits, toMinorUnits } from "@/lib/money";

export type PromotionPricingInput = {
  discountType: "percentage" | "fixed";
  value: number;
  maxDiscount?: number;
  minimumSubtotal?: number;
  currency: string;
};

export type PromotionPricingResult = {
  subtotalMinor: number;
  discountMinor: number;
  taxableSubtotalMinor: number;
  discount: number;
};

export function calculatePromotionDiscount(
  subtotalMinor: number,
  promotion: PromotionPricingInput,
): PromotionPricingResult {
  if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor < 0) {
    throw new RangeError("Promotion subtotal must be a non-negative safe integer.");
  }
  if (!/^[A-Z]{3}$/.test(promotion.currency)) {
    throw new RangeError("Promotion currency must be a three-letter ISO code.");
  }
  if (!Number.isFinite(promotion.value) || promotion.value <= 0) {
    throw new RangeError("Promotion value must be greater than zero.");
  }
  const minimumMinor = toMinorUnits(promotion.minimumSubtotal ?? 0, promotion.currency);
  if (subtotalMinor < minimumMinor) {
    throw new RangeError("Booking subtotal does not meet the promotion minimum.");
  }

  let discountMinor: number;
  if (promotion.discountType === "percentage") {
    if (promotion.value > 100) throw new RangeError("Percentage discounts cannot exceed 100%.");
    discountMinor = percentageOfMinorUnits(subtotalMinor, promotion.value);
  } else if (promotion.discountType === "fixed") {
    discountMinor = toMinorUnits(promotion.value, promotion.currency);
  } else {
    throw new RangeError("Unsupported promotion discount type.");
  }
  if (promotion.maxDiscount !== undefined) {
    const cap = toMinorUnits(promotion.maxDiscount, promotion.currency);
    if (cap < 0) throw new RangeError("Promotion maximum discount cannot be negative.");
    discountMinor = Math.min(discountMinor, cap);
  }
  discountMinor = Math.min(discountMinor, subtotalMinor);
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0) {
    throw new RangeError("Promotion discount exceeds the safe calculation range.");
  }
  return {
    subtotalMinor,
    discountMinor,
    taxableSubtotalMinor: subtotalMinor - discountMinor,
    discount: fromMinorUnits(discountMinor, promotion.currency),
  };
}
