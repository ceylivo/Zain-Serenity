import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import ts from "typescript";
import { readFile } from "node:fs/promises";

const moneySource = await readFile(new URL("../src/lib/money.ts", import.meta.url), "utf8");
const compiledMoney = ts.transpileModule(moneySource, {
  compilerOptions: { target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext },
}).outputText;
const { decimal128ToMinorUnits, toDecimal128String } = await import(
  `data:text/javascript;base64,${Buffer.from(compiledMoney).toString("base64")}`
);

const uri = process.env.MONGODB_URI;
const skipWithoutDatabase = !uri && process.env.CI !== "true";

test("MongoDB Decimal128 persists exact values and aggregates without floating-point drift", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; real MongoDB integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const modelName = `MoneyIntegration_${process.pid}_${Date.now()}`;
  const collectionName = `money_integration_${process.pid}_${Date.now()}`;
  const schema = new mongoose.Schema({
    currency: { type:String, required:true },
    amount: { type:mongoose.Schema.Types.Decimal128, required:true },
  }, { collection:collectionName, versionKey:false });
  const Entry = connection.model(modelName, schema);

  try {
    await Entry.create([
      { currency:"USD", amount:mongoose.Types.Decimal128.fromString(toDecimal128String("0.10","USD")) },
      { currency:"USD", amount:mongoose.Types.Decimal128.fromString(toDecimal128String("0.20","USD")) },
      { currency:"PKR", amount:mongoose.Types.Decimal128.fromString(toDecimal128String("123.45","PKR")) },
    ]);

    const stored = await Entry.find({ currency:"USD" }).sort({ amount:1 }).lean();
    assert.equal(stored.length,2);
    assert.equal(stored[0].amount.toString(),"0.10");
    assert.equal(stored[1].amount.toString(),"0.20");

    const totals = await Entry.aggregate([
      { $group:{ _id:"$currency", total:{ $sum:"$amount" }, count:{ $sum:1 } } },
      { $sort:{ _id:1 } },
    ]);
    const byCurrency = new Map(totals.map(row => [row._id,{ total:row.total.toString(), count:row.count }]));
    assert.deepEqual(byCurrency.get("USD"),{ total:"0.30", count:2 });
    assert.deepEqual(byCurrency.get("PKR"),{ total:"123.45", count:1 });

    const pkr = await Entry.findOne({ currency:"PKR" }).lean();
    assert.equal(decimal128ToMinorUnits(pkr.amount,"PKR"),12345);
  } finally {
    await Entry.collection.drop().catch(() => undefined);
    await connection.close();
  }
});
