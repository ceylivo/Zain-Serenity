import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
const skipWithoutDatabase = !uri && process.env.CI !== "true";

test("MongoDB replica-set transactions commit atomically and roll back on failure", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; transaction integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const collectionName = `transaction_integration_${process.pid}_${Date.now()}`;
  const collection = connection.db.collection(collectionName);

  try {
    await collection.insertMany([
      { _id:"inventory-a", available:4, reserved:0 },
      { _id:"inventory-b", available:4, reserved:0 },
    ]);

    const commitSession = await connection.startSession();
    try {
      await commitSession.withTransaction(async () => {
        const first = await collection.updateOne(
          { _id:"inventory-a", available:{ $gt:0 } },
          { $inc:{ available:-1, reserved:1 } },
          { session:commitSession },
        );
        const second = await collection.updateOne(
          { _id:"inventory-b", available:{ $gt:0 } },
          { $inc:{ available:-1, reserved:1 } },
          { session:commitSession },
        );
        assert.equal(first.modifiedCount,1);
        assert.equal(second.modifiedCount,1);
      });
    } finally {
      await commitSession.endSession();
    }

    const committed = await collection.find().sort({ _id:1 }).toArray();
    assert.deepEqual(committed.map(({ available, reserved }) => ({ available, reserved })), [
      { available:3, reserved:1 },
      { available:3, reserved:1 },
    ]);

    const rollbackSession = await connection.startSession();
    try {
      await assert.rejects(
        rollbackSession.withTransaction(async () => {
          await collection.updateOne(
            { _id:"inventory-a" },
            { $inc:{ available:-1, reserved:1 } },
            { session:rollbackSession },
          );
          throw new Error("intentional rollback probe");
        }),
        /intentional rollback probe/,
      );
    } finally {
      await rollbackSession.endSession();
    }

    const afterRollback = await collection.findOne({ _id:"inventory-a" });
    assert.equal(afterRollback.available,3);
    assert.equal(afterRollback.reserved,1);
  } finally {
    await collection.drop().catch(() => undefined);
    await connection.close();
  }
});


test("MongoDB conditional inventory claims never oversell under concurrent requests", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; inventory contention integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const collectionName = `inventory_contention_${process.pid}_${Date.now()}`;
  const collection = connection.db.collection(collectionName);

  try {
    await collection.insertOne({ _id:"one-room-night", available:3, reserved:0 });
    const attempts = await Promise.all(Array.from({ length:12 }, () =>
      collection.updateOne(
        { _id:"one-room-night", available:{ $gt:0 } },
        { $inc:{ available:-1, reserved:1 } },
      )
    ));
    const successfulClaims = attempts.reduce((count, result) => count + result.modifiedCount, 0);
    const finalInventory = await collection.findOne({ _id:"one-room-night" });

    assert.equal(successfulClaims,3);
    assert.equal(finalInventory.available,0);
    assert.equal(finalInventory.reserved,3);
    assert.equal(finalInventory.available + finalInventory.reserved,3);
  } finally {
    await collection.drop().catch(() => undefined);
    await connection.close();
  }
});
