import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import mongoose from "mongoose";

const source = await readFile(new URL("../src/lib/money.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const money = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("currency precision follows ISO minor-unit digits", () => {
  assert.equal(money.currencyMinorUnitDigits("PKR"), 2);
  assert.equal(money.currencyMinorUnitDigits("pkr"), 2);
  assert.equal(money.currencyMinorUnitDigits("USD"), 2);
  assert.equal(money.currencyMinorUnitDigits("JPY"), 0);
  assert.equal(money.currencyMinorUnitDigits("KWD"), 3);
});

test("major-unit amounts convert to exact minor-unit integers", () => {
  assert.equal(money.toMinorUnits("123.45", "PKR"), 12345);
  assert.equal(money.toMinorUnits("123.4500", "PKR"), 12345);
  assert.equal(money.toMinorUnits("123", "JPY"), 123);
  assert.equal(money.toMinorUnits("1.234", "KWD"), 1234);
  assert.equal(money.toMinorUnits(12.34, "USD"), 1234);
});

test("conversion rejects unsupported precision, malformed amounts and unsafe values", () => {
  assert.throws(() => money.toMinorUnits("1.001", "PKR"), RangeError);
  assert.throws(() => money.toMinorUnits("1.1", "JPY"), RangeError);
  assert.throws(() => money.toMinorUnits("1.2345", "KWD"), RangeError);
  assert.equal(money.toMinorUnits("1e3", "PKR"), 100000);
  assert.throws(() => money.toMinorUnits(Number.POSITIVE_INFINITY, "PKR"), RangeError);
  assert.throws(() => money.toMinorUnits("9007199254740992", "JPY"), RangeError);
  assert.throws(() => money.toMinorUnits("1.00", "US"), RangeError);
});

test("minor-unit conversion and sums preserve the selected currency precision", () => {
  assert.equal(money.fromMinorUnits(12345, "PKR"), 123.45);
  assert.equal(money.fromMinorUnits(123, "JPY"), 123);
  assert.equal(money.fromMinorUnits(1234, "KWD"), 1.234);
  assert.equal(money.normalizeMoney(12.340000000000002, "USD"), 12.34);
  assert.equal(money.sumMinorUnits(["1.10", "2.20", "3.30"], "USD"), 660);
  assert.throws(() => money.sumMinorUnits(["9007199254740991", "1"], "JPY"), RangeError);
});

test("decimal exponent notation converts exactly at the currency boundary", () => {
  assert.equal(money.toMinorUnits("1.25e2", "USD"), 12500);
  assert.equal(money.toMinorUnits("1.23e0", "USD"), 123);
  assert.throws(() => money.toMinorUnits("1e-3", "USD"), RangeError);
  assert.throws(() => money.toMinorUnits("1e1001", "USD"), RangeError);
});

test("Decimal128 adapter strings preserve exact currency precision", () => {
  assert.equal(money.toDecimal128String("123.45", "USD"), "123.45");
  assert.equal(money.toDecimal128String("1.234", "KWD"), "1.234");
  assert.equal(money.toDecimal128String("123", "JPY"), "123");
  assert.equal(money.toDecimal128String("-0.01", "USD"), "-0.01");
  assert.equal(money.decimal128ToMinorUnits({toString:() => "1.234E+2"}, "USD"), 12340);
  assert.equal(money.decimal128ToMinorUnits({toString:() => "1.234"}, "KWD"), 1234);
  assert.throws(() => money.decimal128ToMinorUnits({toString:() => "1.234"}, "USD"), RangeError);
});

test("Mongoose Decimal128 preserves canonical decimal strings without Number coercion", () => {
  const modelName = `MoneyDecimal128Probe_${Date.now()}`;
  const schema = new mongoose.Schema({ amount: { type: mongoose.Schema.Types.Decimal128, required:true } });
  const Probe = mongoose.model(modelName, schema);
  const canonical = money.toDecimal128String("1234567890123.45", "USD");
  const document = new Probe({ amount: mongoose.Types.Decimal128.fromString(canonical) });
  assert.equal(document.amount.toString(), "1234567890123.45");
  assert.equal(typeof document.amount, "object");
  assert.equal(money.decimal128ToMinorUnits(document.amount, "USD"), 123456789012345);
  mongoose.deleteModel(modelName);
});

test("currency boundaries cover zero-, three- and four-decimal currencies", () => {
  assert.equal(money.toMinorUnits("123","JPY"),123);
  assert.equal(money.toMinorUnits("1.234","KWD"),1234);
  assert.equal(money.toMinorUnits("1.2345","CLF"),12345);
  assert.equal(money.fromMinorUnits(12345,"CLF"),1.2345);
  assert.throws(() => money.toMinorUnits("123.01","JPY"),RangeError);
  assert.throws(() => money.toMinorUnits("1.2341","KWD"),RangeError);
});

test("safe integer boundaries and negative zero remain deterministic", () => {
  assert.equal(money.toMinorUnits("-0.00","USD"),0);
  assert.equal(money.toMinorUnits("90071992547409.91","USD"),Number.MAX_SAFE_INTEGER);
  assert.throws(() => money.toMinorUnits("90071992547409.92","USD"),RangeError);
  assert.equal(money.fromMinorUnits(-1,"USD"),-0.01);
  assert.throws(() => money.fromMinorUnits(Number.MAX_SAFE_INTEGER + 1,"USD"),RangeError);
});

test("legacy monetary schemas remain unchanged until an approved migration", async () => {
  const { readFile } = await import("node:fs/promises");
  const cases = [
    ["../src/models/Booking.ts", /totalPrice:\s*\{\s*type:\s*Number/],
    ["../src/models/RatePlan.ts", /nightlyRate:\s*\{\s*type:\s*Number/],
    ["../src/models/Payment.ts", /amount:\s*\{\s*type:\s*Number/],
    ["../src/models/Refund.ts", /amount:\s*\{\s*type:\s*Number/],
  ];
  for (const [path, pattern] of cases) {
    const model = await readFile(new URL(path, import.meta.url), "utf8");
    assert.match(model, pattern, `${path} must remain on legacy storage until migration approval`);
  }
});

test("percentage calculations use exact integer arithmetic and half-up minor-unit rounding", () => {
  assert.equal(money.percentageOfMinorUnits(10000, 8.25), 825);
  assert.equal(money.percentageOfMinorUnits(101, 2.5), 3);
  assert.equal(money.percentageOfMinorUnits(1, 50), 1);
  assert.equal(money.percentageOfMinorUnits(1, 49), 0);
  assert.equal(money.percentageOfMinorUnits(999, 0), 0);
  assert.equal(money.percentageOfMinorUnits(999, 100), 999);
});

test("percentage calculations reject invalid inputs and unsafe results", () => {
  assert.throws(() => money.percentageOfMinorUnits(-1, 5), RangeError);
  assert.throws(() => money.percentageOfMinorUnits(1, -0.01), RangeError);
  assert.throws(() => money.percentageOfMinorUnits(1, 100.01), RangeError);
  assert.equal(money.percentageOfMinorUnits(Number.MAX_SAFE_INTEGER, 100), Number.MAX_SAFE_INTEGER);
  assert.throws(() => money.percentageOfMinorUnits(1.5, 5), RangeError);
});

test("tax percentage helper handles tiny scientific-notation percentages exactly", () => {
  assert.equal(money.percentageOfMinorUnits(100000000, 1e-7), 0);
  assert.equal(money.percentageOfMinorUnits(500000000, 1e-7), 1);
});
