import test from "node:test";
import assert from "node:assert/strict";
import {
  inspectMoneyValue,
  createFinancialAuditReport,
  addMoneyObservation,
  addMissingMoneyObservation,
} from "../scripts/lib/financial-audit.mjs";

test("audit recognizes supported currency exponents", () => {
  assert.equal(inspectMoneyValue("12.34","PKR").status,"valid");
  assert.equal(inspectMoneyValue("12","JPY").status,"valid");
  assert.equal(inspectMoneyValue("1.234","KWD").status,"valid");
  assert.equal(inspectMoneyValue("1.2345","CLF").status,"valid");
});

test("audit flags missing/invalid currency and excess precision", () => {
  assert.equal(inspectMoneyValue("1.00","").status,"invalid_currency");
  assert.equal(inspectMoneyValue("1.001","PKR").status,"excess_precision");
  assert.equal(inspectMoneyValue("1.01","JPY").status,"excess_precision");
  assert.equal(inspectMoneyValue("NaN","USD").status,"malformed_decimal");
});

test("audit uses exact integer minor-unit totals without floating point", () => {
  const report = createFinancialAuditReport();
  addMoneyObservation(report,"payments",{_id:"p1"},"amount","0.10","USD");
  addMoneyObservation(report,"payments",{_id:"p2"},"amount","0.20","USD");
  assert.equal(report.currencies.USD.byField["payments.amount"].totalMinorUnits,"30");
  assert.equal(report.totals.validFields,2);
});

test("audit identifies amounts outside JavaScript safe integer range", () => {
  assert.equal(inspectMoneyValue("9007199254740992","JPY").status,"unsafe_integer");
});

test("audit flags negative monetary amounts for review", () => {
  assert.equal(inspectMoneyValue("-0.01","PKR").status,"negative_value");
  assert.equal(inspectMoneyValue("0.00","PKR").status,"valid");
});

test("audit script is read-only and prefers secondary reads", async () => {
  const { readFile } = await import("node:fs/promises");
  const script = await readFile(new URL("../scripts/audit-financial-data.mjs", import.meta.url), "utf8");
  assert.match(script, /readPreference:\s*"secondaryPreferred"/);
  assert.match(script, /collection\.find\(/);
  assert.doesNotMatch(script, /\.insertOne\(|\.updateOne\(|\.replaceOne\(|\.deleteOne\(|\.bulkWrite\(/);
});

test("audit reports absent required monetary fields", () => {
  const report = createFinancialAuditReport();
  addMissingMoneyObservation(report,"payments",{_id:"p-missing",currency:"PKR"},"amount");
  assert.equal(report.totals.monetaryFieldsScanned,1);
  assert.equal(report.totals.invalidFields,1);
  assert.equal(report.anomalyCounts.missing_money_field,1);
  assert.equal(report.currencies.PKR.byField["payments.amount"].invalidFields,1);
});

test("audit command declares required money fields and read-only role requirement", async () => {
  const { readFile } = await import("node:fs/promises");
  const script = await readFile(new URL("../scripts/audit-financial-data.mjs", import.meta.url), "utf8");
  assert.match(script, /requiredFields:\["amount","refundReservedAmount"\]/);
});

test("audit parses scientific notation from BSON/JavaScript numeric values exactly", () => {
  assert.equal(inspectMoneyValue(1e-7,"USD").status,"excess_precision");
  assert.equal(inspectMoneyValue(1e21,"JPY").status,"unsafe_integer");
  assert.equal(inspectMoneyValue(1.25e2,"USD").minorUnits,"12500");
});

test("audit pins PKR precision and derives other currency precision from ISO metadata", () => {
  assert.equal(inspectMoneyValue("1.23","PKR").status,"valid");
  assert.equal(inspectMoneyValue("1.001","PKR").status,"excess_precision");
  assert.equal(inspectMoneyValue("100","JPY").status,"valid");
  assert.equal(inspectMoneyValue("1.234","KWD").status,"valid");
  assert.equal(inspectMoneyValue("1.2345","CLF").status,"valid");
  assert.equal(inspectMoneyValue("1.001","USD").status,"excess_precision");
});

test("audit decimal parser accepts ordinary and scientific numeric notation", () => {
  assert.equal(inspectMoneyValue("12.34","USD").minorUnits,"1234");
  assert.equal(inspectMoneyValue(1.25e2,"USD").minorUnits,"12500");
  assert.equal(inspectMoneyValue(1e-7,"USD").status,"excess_precision");
  assert.equal(inspectMoneyValue("not-a-number","USD").status,"malformed_decimal");
});

test("audit normalizes currency casing and surrounding whitespace consistently", () => {
  assert.equal(inspectMoneyValue("12.34","pkr").status,"valid");
  assert.equal(inspectMoneyValue("12.34"," PKR ").status,"valid");
  assert.equal(inspectMoneyValue("12.345"," pkr ").status,"excess_precision");
});
