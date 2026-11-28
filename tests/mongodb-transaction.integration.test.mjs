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


test("payment database indexes enforce idempotency and one active attempt per booking", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; payment index integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const collectionName = `payment_constraints_${process.pid}_${Date.now()}`;
  const collection = connection.db.collection(collectionName);

  try {
    await collection.createIndex(
      { tenantId:1, propertyId:1, idempotencyKey:1 },
      { unique:true, name:"tenant_property_idempotency_unique" },
    );
    await collection.createIndex(
      { tenantId:1, propertyId:1, bookingId:1 },
      { unique:true, partialFilterExpression:{ isActive:true }, name:"one_active_payment_per_booking" },
    );

    const base = { tenantId:"tenant-a", propertyId:"property-a", bookingId:"booking-a", isActive:true };
    const attempts = await Promise.allSettled(Array.from({ length:10 }, (_, index) =>
      collection.insertOne({ ...base, idempotencyKey:`attempt-${index}`, amount:100 })
    ));
    assert.equal(attempts.filter(result => result.status === "fulfilled").length,1);
    assert.equal(await collection.countDocuments(base),1);

    await collection.insertOne({
      tenantId:"tenant-b", propertyId:"property-a", bookingId:"booking-a",
      idempotencyKey:"attempt-0", isActive:true, amount:100,
    });

    const idempotencyRecord = {
      tenantId:"tenant-a", propertyId:"property-a", bookingId:"booking-idempotency",
      idempotencyKey:"known-idempotency-key", isActive:false, amount:100,
    };
    await collection.insertOne(idempotencyRecord);
    await assert.rejects(
      collection.insertOne({
        ...idempotencyRecord, bookingId:"different-booking",
      }),
      error => error && error.code === 11000,
    );

    await collection.insertOne({ ...base, idempotencyKey:"retry-after-close", isActive:false, amount:100 });
    assert.equal(await collection.countDocuments({ ...base, isActive:false }),1);
  } finally {
    await collection.drop().catch(() => undefined);
    await connection.close();
  }
});

test("concurrent refund reservations cannot exceed the captured payment", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; refund reservation integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const collectionName = `refund_reservations_${process.pid}_${Date.now()}`;
  const collection = connection.db.collection(collectionName);

  try {
    await collection.insertOne({ _id:"captured-payment", amount:100, refundReservedAmount:0 });
    const reserve = () => collection.updateOne({
      _id:"captured-payment",
      $expr:{ $lte:[{ $add:[{ $ifNull:["$refundReservedAmount",0] },60] }, "$amount"] },
    }, { $inc:{ refundReservedAmount:60 } });
    const outcomes = await Promise.all([reserve(), reserve()]);
    assert.equal(outcomes.reduce((sum, result) => sum + result.modifiedCount, 0),1);
    const payment = await collection.findOne({ _id:"captured-payment" });
    assert.equal(payment.refundReservedAmount,60);
    assert.ok(payment.refundReservedAmount <= payment.amount);
  } finally {
    await collection.drop().catch(() => undefined);
    await connection.close();
  }
});
