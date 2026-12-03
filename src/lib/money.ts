/**
 * Currency-aware money helpers.
 *
 * Persisted legacy records remain major-unit numbers for compatibility, while
 * calculations are performed using integer minor units. Currency exponents
 * come from the runtime Intl currency metadata so application calculations
 * and the read-only financial audit use one precision source.
 */

// Pin PKR's ISO 4217 exponent because the failing hosted-runner log showed
// ICU returning zero fraction digits for PKR. Never let runtime locale data
// silently reinterpret Pakistani rupees as a zero-decimal currency.
const ISO_MINOR_UNIT_OVERRIDES: Readonly<Record<string, number>> = Object.freeze({
  PKR: 2,
});

export function currencyMinorUnitDigits(currency: string): number {
  const normalized = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new RangeError("Currency must be a three-letter ISO 4217 code.");
  }
  const pinnedDigits = ISO_MINOR_UNIT_OVERRIDES[normalized];
  if (pinnedDigits !== undefined) return pinnedDigits;
  try {
    // Use runtime ISO currency metadata for other currencies, with explicit
    // overrides only where CI has demonstrated an ICU metadata discrepancy.
    const formatter = new Intl.NumberFormat("en", { style: "currency", currency: normalized });
    const fractionDigits = formatter.resolvedOptions().maximumFractionDigits;
    if (fractionDigits === undefined) throw new RangeError("Currency precision metadata is unavailable.");
    return fractionDigits;
  } catch {
    throw new RangeError(`Unsupported currency code: ${normalized}`);
  }
}

export function toMinorUnits(value: number | string, currency: string): number {
  const digits = currencyMinorUnitDigits(currency);
  const factor = 10 ** digits;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RangeError("Money amount must be finite.");
    const scaled = value * factor;
    const rounded = Math.round(scaled);
    const tolerance = Math.max(1e-9, Number.EPSILON * Math.abs(scaled) * 2);
    if (!Number.isSafeInteger(rounded) || Math.abs(scaled - rounded) > tolerance) {
      throw new RangeError(`Amount has more than ${digits} decimal places for ${currency.toUpperCase()}.`);
    }
    return rounded;
  }
  const raw = value.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!match) throw new RangeError("Money amount must be a decimal value.");
  const exponent = Number(match[4] ?? 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) {
    throw new RangeError("Money amount has an invalid exponent.");
  }
  const integerDigits = match[2];
  if (integerDigits === undefined) throw new RangeError("Money amount must include an integer component.");
  const digitsOnly = integerDigits + (match[3] ?? "");
  const decimalPosition = integerDigits.length + exponent;
  const whole = decimalPosition <= 0 ? "0" :
    decimalPosition >= digitsOnly.length ? digitsOnly + "0".repeat(decimalPosition - digitsOnly.length) :
    digitsOnly.slice(0, decimalPosition);
  const fraction = decimalPosition <= 0 ? "0".repeat(-decimalPosition) + digitsOnly :
    decimalPosition >= digitsOnly.length ? "" : digitsOnly.slice(decimalPosition);
  const significantExtraPrecision = fraction.slice(digits);
  if (/[1-9]/.test(significantExtraPrecision)) {
    throw new RangeError(`Amount has more than ${digits} decimal places for ${currency.toUpperCase()}.`);
  }
  const factorBigInt = 10n ** BigInt(digits);
  const fractional = BigInt((fraction.slice(0, digits) + "0".repeat(digits)).slice(0, digits) || "0");
  const minor = BigInt(whole || "0") * factorBigInt + fractional;
  const signed = match[1] === "-" ? -minor : minor;
  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("Money amount exceeds the safe calculation range.");
  }
  return Number(signed);
}

export function fromMinorUnits(value: number, currency: string): number {
  const digits = currencyMinorUnitDigits(currency);
  if (!Number.isSafeInteger(value)) throw new RangeError("Minor-unit amount must be a safe integer.");
  const factor = 10 ** digits;
  const sign = value < 0 ? -1 : 1;
  const absolute = Math.abs(value);
  const whole = Math.floor(absolute / factor);
  const fraction = absolute % factor;
  return Number(`${sign < 0 ? "-" : ""}${whole}${digits ? `.${String(fraction).padStart(digits, "0")}` : ""}`);
}

/** Return a canonical decimal string suitable for Decimal128.fromString(). */
export function toDecimal128String(value: number | string, currency: string): string {
  const digits = currencyMinorUnitDigits(currency);
  const minor = BigInt(toMinorUnits(value, currency));
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const factor = 10n ** BigInt(digits);
  const whole = absolute / factor;
  const fraction = absolute % factor;
  const decimal = digits === 0
    ? whole.toString()
    : `${whole}.${fraction.toString().padStart(digits, "0")}`;
  return `${negative ? "-" : ""}${decimal}`;
}

/** Convert a BSON Decimal128-like value to exact minor units without Number coercion. */
export function decimal128ToMinorUnits(value: { toString(): string }, currency: string): number {
  if (!value || typeof value.toString !== "function") {
    throw new TypeError("A Decimal128-compatible value is required.");
  }
  return toMinorUnits(value.toString(), currency);
}

/**
 * Calculate a percentage of a currency minor-unit amount using exact integer
 * arithmetic. Rounds half-up to the nearest minor unit (including ties).
 */
export function percentageOfMinorUnits(amountMinor: number, percentage: number): number {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError("Percentage base must be a non-negative safe integer.");
  }
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new RangeError("Percentage must be between 0 and 100.");
  }
  const raw = String(percentage);
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!match) throw new RangeError("Percentage must be a decimal value.");
  const exponent = Number(match[3] ?? 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 100) {
    throw new RangeError("Percentage exponent is outside the supported range.");
  }
  const digits = match[1] + (match[2] ?? "");
  const decimalPosition = match[1].length + exponent;
  let numerator: bigint;
  let denominator: bigint;
  if (decimalPosition <= 0) {
    numerator = BigInt(digits);
    denominator = 10n ** BigInt(digits.length - decimalPosition);
  } else if (decimalPosition >= digits.length) {
    numerator = BigInt(digits) * (10n ** BigInt(decimalPosition - digits.length));
    denominator = 1n;
  } else {
    numerator = BigInt(digits);
    denominator = 10n ** BigInt(digits.length - decimalPosition);
  }
  if (numerator > 100n * denominator) {
    throw new RangeError("Percentage must be between 0 and 100.");
  }
  const scaledNumerator = BigInt(amountMinor) * numerator;
  const scaledDenominator = 100n * denominator;
  const rounded = (scaledNumerator * 2n + scaledDenominator) / (2n * scaledDenominator);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Percentage result exceeds the safe calculation range.");
  }
  return Number(rounded);
}

export function normalizeMoney(value: number | string, currency: string): number {
  return fromMinorUnits(toMinorUnits(value, currency), currency);
}

export function sumMinorUnits(values: Array<number | string>, currency: string): number {
  const total = values.reduce<number>((sum, value) => {
    const next = sum + toMinorUnits(value, currency);
    if (!Number.isSafeInteger(next)) throw new RangeError("Money total exceeds the safe calculation range.");
    return next;
  }, 0);
  return total;
}
