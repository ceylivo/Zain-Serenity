import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolvePublicProperty } from "@/lib/publicProperty";
import { isRecord, readString } from "@/lib/inputValidation";
import dbConnect from "@/lib/dbConnect";
import Booking from "@/models/Booking";
import Payment from "@/models/Payment";
import PaymentSettings from "@/models/PaymentSettings";
import { createPaymentAttempt, PaymentLifecycleError } from "@/lib/paymentLifecycle";
import { createStripeCheckoutSession, StripeConfigurationError, stripeCheckoutAvailable } from "@/lib/stripe";

export const runtime = "nodejs";
type Context = { params: Promise<{ tenantSlug: string; propertySlug: string }> };
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: Request, context: Context) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) return fail("UNAUTHENTICATED", "Authentication required.", 401);
  if (!stripeCheckoutAvailable()) return fail("STRIPE_NOT_READY", "Stripe test checkout requires STRIPE_ENABLED=true and valid test publishable, secret and webhook signing keys.", 503);

  const { tenantSlug, propertySlug } = await context.params;
  const property = await resolvePublicProperty({ tenantSlug, propertySlug });
  if (!property.ok) return fail(property.reason.toUpperCase(), "This property is not available.", property.reason === "tenant_unavailable" ? 403 : 404);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Request body must be valid JSON.", 400); }
  if (!isRecord(body)) return fail("VALIDATION_ERROR", "A JSON object is required.", 422);
  const bookingId = readString(body.bookingId, { min: 24, max: 24 });
  const idempotencyKey = readString(request.headers.get("idempotency-key"), { min: 8, max: 128 });
  if (!bookingId || !mongoose.isValidObjectId(bookingId) || !idempotencyKey) return fail("VALIDATION_ERROR", "A valid bookingId and Idempotency-Key header are required.", 422);

  await dbConnect();
  const settings = await PaymentSettings.findOne({ tenantId: property.tenantId, propertyId: property.propertyId }).select("enabledMethods").lean();
  if (!settings?.enabledMethods.includes("stripe")) return fail("PAYMENT_METHOD_DISABLED", "Card payments are not enabled for this property.", 422);

  try {
    const existing = await Payment.findOne({ tenantId: property.tenantId, propertyId: property.propertyId, bookingId: new mongoose.Types.ObjectId(bookingId), userId: new mongoose.Types.ObjectId(session.user.id), method: "stripe", status: "pending", isActive: true });
    const paymentData = existing ? { _id: existing._id } : await createPaymentAttempt({
      tenantId: property.tenantId, propertyId: property.propertyId,
      bookingId, userId: session.user.id, method: "stripe", idempotencyKey,
    });
    const paymentId = String(paymentData?._id ?? "");
    if (!mongoose.isValidObjectId(paymentId)) throw new Error("Payment attempt could not be created.");
    const [payment, booking] = await Promise.all([
      Payment.findOne({ _id: paymentId, tenantId: property.tenantId, propertyId: property.propertyId, userId: new mongoose.Types.ObjectId(session.user.id), method: "stripe" }),
      Booking.findOne({ _id: bookingId, tenantId: property.tenantId, propertyId: property.propertyId, userId: session.user.id }),
    ]);
    if (!payment || !booking || !booking.currency) return fail("BOOKING_NOT_FOUND", "Booking was not found.", 404);

    const checkoutSession = await createStripeCheckoutSession({
      paymentId, bookingId, tenantId: property.tenantId.toString(), propertyId: property.propertyId.toString(),
      tenantSlug, propertySlug, amount: payment.amount, currency: payment.currency,
    });
    payment.providerPaymentId = checkoutSession.id;
    payment.metadata = { ...(payment.metadata ?? {}), stripeCheckoutSessionId: checkoutSession.id, stripeCheckoutUrl: checkoutSession.url };
    await payment.save();
    return NextResponse.json({ data: { paymentId, checkoutUrl: checkoutSession.url } }, { status: 201 });
  } catch (error) {
    console.error("Stripe Checkout session creation failed", error);
    if (error instanceof PaymentLifecycleError) return fail(error.code, error.message, error.code === "PAYMENT_ATTEMPT_EXISTS" ? 409 : 422);
    if (error instanceof StripeConfigurationError) return fail("STRIPE_NOT_READY", error.message, 503);
    return fail("STRIPE_CHECKOUT_FAILED", "Unable to start secure Stripe Checkout. No payment was confirmed.", 502);
  }
}
