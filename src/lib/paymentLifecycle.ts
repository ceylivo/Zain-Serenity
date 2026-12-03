import "server-only";
import mongoose, { type HydratedDocument } from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Booking, { type IBooking } from "@/models/Booking";
import Payment, { type PaymentMethod } from "@/models/Payment";
import AuditLog from "@/models/AuditLog";
import Refund from "@/models/Refund";
import { normalizeMoney, sumMinorUnits, toMinorUnits } from "@/lib/money";

export class PaymentLifecycleError extends Error {
  constructor(message: string, public readonly code:
    | "BOOKING_NOT_FOUND" | "PAYMENT_NOT_FOUND" | "INVALID_PAYMENT_STATE"
    | "PAYMENT_ALREADY_SETTLED" | "PAYMENT_METHOD_UNAVAILABLE"
    | "PAYMENT_AMOUNT_INVALID" | "PAYMENT_ATTEMPT_EXISTS"
    | "TRANSACTION_UNAVAILABLE" | "PAYMENT_OPERATION_FAILED") {
    super(message);
    this.name = "PaymentLifecycleError";
  }
}

function transactionError(error: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (/Transaction numbers are only allowed|replica set|mongos|does not support transactions/i.test(message)) {
    throw new PaymentLifecycleError("Payment operations require MongoDB transactions (replica set or sharded cluster).", "TRANSACTION_UNAVAILABLE");
  }
  throw new PaymentLifecycleError("The payment operation could not be completed. Please retry.", "PAYMENT_OPERATION_FAILED");
}

function bookingFilter(input: { tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId; bookingId: string }) {
  if (!mongoose.isValidObjectId(input.bookingId)) throw new PaymentLifecycleError("Booking was not found.", "BOOKING_NOT_FOUND");
  return { _id: new mongoose.Types.ObjectId(input.bookingId), tenantId: input.tenantId, propertyId: input.propertyId };
}

async function refreshBookingPaymentStatus(input: {
  tenantId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  booking: HydratedDocument<IBooking>;
  session: mongoose.ClientSession;
}) {
  const { booking, session, tenantId, propertyId } = input;
  if (!booking.currency) {
    throw new PaymentLifecycleError("Booking currency is missing; classify the legacy booking before settling payment.", "PAYMENT_AMOUNT_INVALID");
  }
  const currency = booking.currency;
  const successful = await Payment.find({
    tenantId, propertyId, bookingId: booking._id, status: { $in: ["succeeded", "refunded"] },
  }).session(session);
  const paymentIds = successful.map((payment) => payment._id);
  const completedRefunds = paymentIds.length ? await Refund.find({
    tenantId, propertyId, paymentId: { $in: paymentIds }, status: "completed",
  }).session(session) : [];
  if (successful.some((payment) => payment.currency !== currency) ||
      completedRefunds.some((refund) => refund.currency !== currency)) {
    throw new PaymentLifecycleError("Booking, payment and refund currencies must match.", "PAYMENT_AMOUNT_INVALID");
  }
  const grossMinor = sumMinorUnits(successful.map((payment) => payment.amount), currency);
  const refundedMinor = sumMinorUnits(completedRefunds.map((refund) => refund.amount), currency);
  if (refundedMinor > grossMinor) {
    throw new PaymentLifecycleError("Completed refunds exceed the captured payments for this booking.", "PAYMENT_AMOUNT_INVALID");
  }
  const netMinor = grossMinor - refundedMinor;
  if (netMinor === 0 && grossMinor > 0) {
    booking.paymentStatus = "refunded";
  } else if (refundedMinor > 0) {
    booking.paymentStatus = "partially_refunded";
  } else if (netMinor >= toMinorUnits(booking.totalPrice, currency)) {
    booking.paymentStatus = "paid";
  } else if (netMinor > 0) {
    booking.paymentStatus = "partially_paid";
  } else {
    const pending = await Payment.exists({
      tenantId, propertyId, bookingId: booking._id,
      status: { $in: ["pending", "pending_verification"] },
    }).session(session);
    booking.paymentStatus = pending ? "pending" : "failed";
  }
  await booking.save({ session });
}

export async function createPaymentAttempt(input: {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId;
  bookingId: string; userId: string; method: PaymentMethod; idempotencyKey: string;
}) {
  await dbConnect();
  if (!mongoose.isValidObjectId(input.userId)) throw new PaymentLifecycleError("Booking was not found.", "BOOKING_NOT_FOUND");
  const session = await mongoose.startSession();
  let result: Record<string, unknown> | null = null;
  try {
    await session.withTransaction(async () => {
      const existing = await Payment.findOne({
        tenantId: input.tenantId, propertyId: input.propertyId, idempotencyKey: input.idempotencyKey,
      }).session(session);
      if (existing) {
        if (existing.userId.toString() !== input.userId || existing.bookingId.toString() !== input.bookingId || existing.method !== input.method) {
          throw new PaymentLifecycleError("Idempotency key was already used for a different payment request.", "PAYMENT_ATTEMPT_EXISTS");
        }
        result = existing.toObject() as unknown as Record<string, unknown>;
        return;
      }

      const booking = await Booking.findOne(bookingFilter(input)).session(session);
      if (!booking || booking.userId !== input.userId) throw new PaymentLifecycleError("Booking was not found.", "BOOKING_NOT_FOUND");
      if (booking.status === "cancelled" || booking.status === "checked_out" || booking.status === "no_show") {
        throw new PaymentLifecycleError("This booking cannot accept payments in its current state.", "INVALID_PAYMENT_STATE");
      }
      if (booking.paymentStatus === "paid" || booking.paymentStatus === "partially_paid" || booking.paymentStatus === "partially_refunded" || booking.paymentStatus === "refunded") {
        throw new PaymentLifecycleError("This booking is already paid or requires a refund workflow.", "PAYMENT_ALREADY_SETTLED");
      }
      if (!booking.currency) throw new PaymentLifecycleError("Booking currency is missing; classify the legacy booking before accepting payment.", "PAYMENT_AMOUNT_INVALID");
      const currency = booking.currency;
      let amount: number;
      try { amount = normalizeMoney(booking.totalPrice, currency); }
      catch { throw new PaymentLifecycleError("Booking amount or currency precision is invalid.", "PAYMENT_AMOUNT_INVALID"); }
      if (!Number.isFinite(amount) || amount <= 0) throw new PaymentLifecycleError("Booking amount is invalid.", "PAYMENT_AMOUNT_INVALID");

      const activeAttempt = await Payment.findOne({
        tenantId: input.tenantId, propertyId: input.propertyId, bookingId: booking._id,
        status: { $in: ["pending", "pending_verification"] },
      }).session(session);
      if (activeAttempt) throw new PaymentLifecycleError("A payment attempt is already awaiting completion or verification.", "PAYMENT_ATTEMPT_EXISTS");

      const [payment] = await Payment.create([{
        tenantId: input.tenantId, propertyId: input.propertyId, bookingId: booking._id,
        userId: new mongoose.Types.ObjectId(input.userId), method: input.method,
        status: "pending", isActive: true, amount, currency,
        idempotencyKey: input.idempotencyKey,
      }], { session });
      booking.paymentStatus = "pending";
      await booking.save({ session });
      await AuditLog.create([{
        tenantId: input.tenantId, propertyId: input.propertyId,
        actorUserId: new mongoose.Types.ObjectId(input.userId),
        action: "payment.attempt.created", resourceType: "payment",
        resourceId: payment._id.toString(), outcome: "success",
        metadata: { method: input.method, amount, currency: payment.currency },
      }], { session });
      result = payment.toObject() as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    return result;
  } catch (error) {
    if (error instanceof PaymentLifecycleError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      throw new PaymentLifecycleError("A payment attempt is already active for this booking.", "PAYMENT_ATTEMPT_EXISTS");
    }
    return transactionError(error);
  } finally {
    await session.endSession();
  }
}

export async function submitPaymentProof(input: {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId;
  paymentId: string; userId: string; reference?: string;
}) {
  await dbConnect();
  if (!mongoose.isValidObjectId(input.paymentId) || !mongoose.isValidObjectId(input.userId)) {
    throw new PaymentLifecycleError("Payment was not found.", "PAYMENT_NOT_FOUND");
  }
  const payment = await Payment.findOneAndUpdate({
    _id: new mongoose.Types.ObjectId(input.paymentId),
    tenantId: input.tenantId, propertyId: input.propertyId,
    userId: new mongoose.Types.ObjectId(input.userId),
    method: { $in: ["bank_transfer", "easypaisa", "jazzcash"] },
    status: "pending",
  }, {
    $set: { status: "pending_verification", submittedAt: new Date(), ...(input.reference ? { reference: input.reference } : {}) },
  }, { new: true });
  if (!payment) throw new PaymentLifecycleError("Payment is not awaiting proof submission or does not belong to this account.", "INVALID_PAYMENT_STATE");
  return payment.toObject();
}

async function settlePayment(input: {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId;
  paymentId: string; actorUserId: string; outcome: "succeeded" | "failed";
  expectedMethods?: PaymentMethod[];
  requireSubmittedProof?: boolean;
  requirePendingOnly?: boolean;
}) {
  await dbConnect();
  if (!mongoose.isValidObjectId(input.paymentId) || !mongoose.isValidObjectId(input.actorUserId)) {
    throw new PaymentLifecycleError("Payment was not found.", "PAYMENT_NOT_FOUND");
  }
  const session = await mongoose.startSession();
  let result: Record<string, unknown> | null = null;
  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({
        _id: new mongoose.Types.ObjectId(input.paymentId),
        tenantId: input.tenantId, propertyId: input.propertyId,
      }).session(session);
      if (!payment) throw new PaymentLifecycleError("Payment was not found.", "PAYMENT_NOT_FOUND");
      if (payment.status === input.outcome) {
        result = payment.toObject() as unknown as Record<string, unknown>;
        return;
      }
      if (input.requireSubmittedProof ? payment.status !== "pending_verification" : input.requirePendingOnly ? payment.status !== "pending" : payment.status !== "pending" && payment.status !== "pending_verification") {
        throw new PaymentLifecycleError("Payment is not in the required state for this action.", "INVALID_PAYMENT_STATE");
      }
      if (input.expectedMethods && !input.expectedMethods.includes(payment.method)) {
        throw new PaymentLifecycleError("Payment method is not eligible for this action.", "PAYMENT_METHOD_UNAVAILABLE");
      }
      const booking = await Booking.findOne({
        _id: payment.bookingId, tenantId: input.tenantId, propertyId: input.propertyId,
      }).session(session);
      if (!booking) throw new PaymentLifecycleError("Booking was not found.", "BOOKING_NOT_FOUND");
      if (input.outcome === "succeeded" && booking.status === "cancelled") {
        throw new PaymentLifecycleError("Cancelled bookings cannot be marked as paid. Resolve the payment manually.", "INVALID_PAYMENT_STATE");
      }

      payment.status = input.outcome;
      payment.isActive = false;
      payment.verifiedAt = new Date();
      payment.verifiedBy = new mongoose.Types.ObjectId(input.actorUserId);
      if (input.outcome === "failed") payment.failureReason = "Rejected or not received by property staff";
      await payment.save({ session });

      await refreshBookingPaymentStatus({
        tenantId: input.tenantId, propertyId: input.propertyId, booking, session,
      });
      await AuditLog.create([{
        tenantId: input.tenantId, propertyId: input.propertyId,
        actorUserId: new mongoose.Types.ObjectId(input.actorUserId),
        action: input.outcome === "succeeded" ? "payment.verified" : "payment.rejected",
        resourceType: "payment", resourceId: payment._id.toString(), outcome: "success",
        metadata: { method: payment.method, amount: payment.amount, currency: payment.currency },
      }], { session });
      result = payment.toObject() as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    return result;
  } catch (error) {
    if (error instanceof PaymentLifecycleError) throw error;
    if (error instanceof RangeError) throw new PaymentLifecycleError("Payment amount must use the precision supported by its currency.", "PAYMENT_AMOUNT_INVALID");
    return transactionError(error);
  } finally {
    await session.endSession();
  }
}

export function verifyManualPayment(input: {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId;
  paymentId: string; actorUserId: string; outcome: "succeeded" | "failed";
}) {
  return settlePayment({ ...input, expectedMethods: ["bank_transfer", "easypaisa", "jazzcash"], requireSubmittedProof: true });
}

export function collectCashPayment(input: {
  tenantId: mongoose.Types.ObjectId; propertyId: mongoose.Types.ObjectId;
  paymentId: string; actorUserId: string;
}) {
  return settlePayment({ ...input, outcome: "succeeded", expectedMethods: ["cash_on_arrival"], requirePendingOnly: true });
}


export async function settleStripeCheckoutEvent(input: {
  checkoutSessionId: string;
  paymentId: string;
  paymentIntentId?: string;
  outcome: "succeeded" | "failed";
  amountMinor: number;
  currency: string;
  tenantId: string;
  propertyId: string;
  bookingId: string;
  paymentStatus?: string;
}) {
  await dbConnect();
  for (const id of [input.tenantId, input.propertyId, input.bookingId]) {
    if (!mongoose.isValidObjectId(id)) throw new PaymentLifecycleError("Stripe event metadata is invalid.", "PAYMENT_NOT_FOUND");
  }
  const session = await mongoose.startSession();
  let result: Record<string, unknown> | null = null;
  try {
    await session.withTransaction(async () => {
      if (!mongoose.isValidObjectId(input.paymentId)) throw new PaymentLifecycleError("Stripe payment metadata is invalid.", "PAYMENT_NOT_FOUND");
      const payment = await Payment.findOne({
        _id: new mongoose.Types.ObjectId(input.paymentId),
        method: "stripe",
        providerPaymentId: input.checkoutSessionId,
        tenantId: new mongoose.Types.ObjectId(input.tenantId),
        propertyId: new mongoose.Types.ObjectId(input.propertyId),
        bookingId: new mongoose.Types.ObjectId(input.bookingId),
      }).session(session);
      if (!payment) throw new PaymentLifecycleError("Stripe checkout does not match a pending payment.", "PAYMENT_NOT_FOUND");
      const booking = await Booking.findOne({
        _id: payment.bookingId, tenantId: payment.tenantId, propertyId: payment.propertyId,
      }).session(session);
      if (!booking) throw new PaymentLifecycleError("Booking was not found.", "BOOKING_NOT_FOUND");
      if (payment.currency.toLowerCase() !== input.currency.toLowerCase() ||
          toMinorUnits(payment.amount, payment.currency) !== input.amountMinor ||
          booking.currency?.toLowerCase() !== input.currency.toLowerCase()) {
        throw new PaymentLifecycleError("Stripe amount or currency does not match the server-side booking total.", "PAYMENT_AMOUNT_INVALID");
      }
      if (input.outcome === "succeeded" && input.paymentStatus !== "paid") {
        throw new PaymentLifecycleError("Stripe has not confirmed that the Checkout session is paid.", "INVALID_PAYMENT_STATE");
      }
      if (payment.status === "succeeded") {
        result = payment.toObject() as unknown as Record<string, unknown>;
        return;
      }
      if (payment.status !== "pending") {
        if (payment.status === input.outcome) {
          result = payment.toObject() as unknown as Record<string, unknown>;
          return;
        }
        throw new PaymentLifecycleError("Stripe payment is no longer awaiting settlement.", "INVALID_PAYMENT_STATE");
      }
      if (input.outcome === "succeeded" && booking.status === "cancelled") {
        throw new PaymentLifecycleError("Cancelled bookings cannot be settled automatically.", "INVALID_PAYMENT_STATE");
      }
      payment.status = input.outcome;
      payment.isActive = false;
      payment.verifiedAt = new Date();
      payment.metadata = { ...(payment.metadata ?? {}), stripePaymentIntentId: input.paymentIntentId, stripeCheckoutSessionId: input.checkoutSessionId };
      if (input.outcome === "failed") payment.failureReason = "Stripe Checkout session expired or payment failed";
      await payment.save({ session });
      await refreshBookingPaymentStatus({
        tenantId: payment.tenantId, propertyId: payment.propertyId, booking, session,
      });
      await AuditLog.create([{
        tenantId: payment.tenantId, propertyId: payment.propertyId,
        action: input.outcome === "succeeded" ? "payment.stripe.succeeded" : "payment.stripe.failed",
        resourceType: "payment", resourceId: payment._id.toString(), outcome: "success",
        metadata: { checkoutSessionId: input.checkoutSessionId, paymentIntentId: input.paymentIntentId, amount: payment.amount, currency: payment.currency },
      }], { session });
      result = payment.toObject() as unknown as Record<string, unknown>;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    return result;
  } catch (error) {
    if (error instanceof PaymentLifecycleError) throw error;
    if (error instanceof RangeError) throw new PaymentLifecycleError("Stripe amount precision is invalid.", "PAYMENT_AMOUNT_INVALID");
    return transactionError(error);
  } finally {
    await session.endSession();
  }
}
