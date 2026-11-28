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


test("multi-night booking inventory claims roll back when any selected night is unavailable", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; booking rollback integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const suffix = `${process.pid}_${Date.now()}`;
  const inventory = connection.db.collection(`booking_inventory_rollback_${suffix}`);
  const bookings = connection.db.collection(`booking_rollback_records_${suffix}`);

  try {
    await inventory.insertMany([
      { _id:"night-one", availableRooms:2, reservedRooms:0 },
      { _id:"night-two", availableRooms:0, reservedRooms:0 },
    ]);

    const session = await connection.startSession();
    try {
      await assert.rejects(session.withTransaction(async () => {
        const firstNight = await inventory.updateOne(
          { _id:"night-one", availableRooms:{ $gt:0 } },
          { $inc:{ availableRooms:-1, reservedRooms:1 } },
          { session },
        );
        assert.equal(firstNight.modifiedCount,1);

        const secondNight = await inventory.updateOne(
          { _id:"night-two", availableRooms:{ $gt:0 } },
          { $inc:{ availableRooms:-1, reservedRooms:1 } },
          { session },
        );
        if (secondNight.modifiedCount !== 1) throw new Error("INSUFFICIENT_INVENTORY");
        await bookings.insertOne({ _id:"booking-should-not-exist" }, { session });
      }), /INSUFFICIENT_INVENTORY/);
    } finally {
      await session.endSession();
    }

    const [firstNight, secondNight, bookingCount] = await Promise.all([
      inventory.findOne({ _id:"night-one" }),
      inventory.findOne({ _id:"night-two" }),
      bookings.countDocuments(),
    ]);
    assert.deepEqual(
      { availableRooms:firstNight.availableRooms, reservedRooms:firstNight.reservedRooms },
      { availableRooms:2, reservedRooms:0 },
    );
    assert.deepEqual(
      { availableRooms:secondNight.availableRooms, reservedRooms:secondNight.reservedRooms },
      { availableRooms:0, reservedRooms:0 },
    );
    assert.equal(bookingCount,0);
  } finally {
    await inventory.drop().catch(() => undefined);
    await bookings.drop().catch(() => undefined);
    await connection.close();
  }
});

test("refund rejection releases its reserved amount exactly once in a transaction", {
  skip: skipWithoutDatabase ? "MONGODB_URI is not configured; refund release integration runs in CI" : false,
}, async () => {
  assert.ok(uri, "MONGODB_URI is required when CI=true");
  const connection = await mongoose.createConnection(uri).asPromise();
  const suffix = `${process.pid}_${Date.now()}`;
  const payments = connection.db.collection(`refund_release_payments_${suffix}`);
  const refunds = connection.db.collection(`refund_release_records_${suffix}`);

  try {
    await payments.insertOne({ _id:"payment-a", amount:100, refundReservedAmount:40 });
    await refunds.insertOne({ _id:"refund-a", paymentId:"payment-a", amount:40, status:"requested" });

    const rejectRefund = async () => {
      const session = await connection.startSession();
      try {
        await session.withTransaction(async () => {
          const transition = await refunds.updateOne(
            { _id:"refund-a", status:"requested" },
            { $set:{ status:"rejected" } },
            { session },
          );
          if (transition.modifiedCount !== 1) throw new Error("INVALID_REFUND_STATE");

          const release = await payments.updateOne(
            { _id:"payment-a", refundReservedAmount:{ $gte:40 } },
            { $inc:{ refundReservedAmount:-40 } },
            { session },
          );
          if (release.modifiedCount !== 1) throw new Error("REFUND_RESERVATION_RELEASE_FAILED");
        });
      } finally {
        await session.endSession();
      }
    };

    await rejectRefund();
    await assert.rejects(rejectRefund(), /INVALID_REFUND_STATE/);

    const [payment, refund] = await Promise.all([
      payments.findOne({ _id:"payment-a" }),
      refunds.findOne({ _id:"refund-a" }),
    ]);
    assert.equal(refund.status,"rejected");
    assert.equal(payment.refundReservedAmount,0);
    assert.ok(payment.refundReservedAmount >= 0);
  } finally {
    await payments.drop().catch(() => undefined);
    await refunds.drop().catch(() => undefined);
    await connection.close();
  }
});
