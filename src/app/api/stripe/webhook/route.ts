import { NextResponse } from "next/server";
import { settleStripeCheckoutEvent, PaymentLifecycleError } from "@/lib/paymentLifecycle";
import { verifyStripeWebhookSignature } from "@/lib/stripe";

export const runtime = "nodejs";

type StripeCheckoutSession = {
  id?: string;
  livemode?: boolean;
  payment_status?: string;
  amount_total?: number | null;
  currency?: string | null;
  payment_intent?: string | { id?: string } | null;
  metadata?: Record<string, string | undefined> | null;
};
type StripeEvent = { id?: string; type?: string; data?: { object?: StripeCheckoutSession } };

const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (process.env.STRIPE_MODE !== "test" || !/^whsec_[A-Za-z0-9_+/=-]+$/.test(secret)) {
    return fail("STRIPE_WEBHOOK_NOT_CONFIGURED", "Stripe test webhook signing secret is not configured.", 503);
  }
  const signature = request.headers.get("stripe-signature") ?? "";
  const rawBody = await request.text();
  if (!verifyStripeWebhookSignature(rawBody, signature, secret)) {
    return fail("INVALID_STRIPE_SIGNATURE", "Stripe webhook signature is invalid or expired.", 400);
  }

  let event: StripeEvent;
  try { event = JSON.parse(rawBody) as StripeEvent; }
  catch { return fail("INVALID_JSON", "Webhook body is not valid JSON.", 400); }
  if (!event.id || !event.type || !event.data?.object?.id) return fail("INVALID_STRIPE_EVENT", "Stripe event payload is incomplete.", 400);

  const success = event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded";
  const failure = event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed";
  if (!success && !failure) return NextResponse.json({ received: true, ignored: true });

  const checkout = event.data.object;
  if (checkout.livemode !== false) return fail("LIVE_EVENT_REJECTED", "Only Stripe test-mode events are accepted by this endpoint.", 400);
  const metadata = checkout.metadata;
  const paymentId = metadata?.paymentId;
  const bookingId = metadata?.bookingId;
  const tenantId = metadata?.tenantId;
  const propertyId = metadata?.propertyId;
  const amountMinor = checkout.amount_total;
  const currency = checkout.currency;
  if (!paymentId || !bookingId || !tenantId || !propertyId || typeof amountMinor !== "number" || !Number.isSafeInteger(amountMinor) || !currency) {
    return fail("INVALID_STRIPE_METADATA", "Checkout metadata, amount or currency is missing.", 400);
  }
  if (success && checkout.payment_status !== "paid") {
    return NextResponse.json({ received: true, pending: true });
  }
  const paymentIntentId = typeof checkout.payment_intent === "string"
    ? checkout.payment_intent : checkout.payment_intent?.id;
  try {
    await settleStripeCheckoutEvent({
      checkoutSessionId: checkout.id!,
      paymentId,
      paymentIntentId,
      outcome: success ? "succeeded" : "failed",
      amountMinor,
      currency,
      tenantId,
      propertyId,
      bookingId,
      paymentStatus: checkout.payment_status,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof PaymentLifecycleError) {
      const status = error.code === "PAYMENT_NOT_FOUND" || error.code === "BOOKING_NOT_FOUND" ? 404
        : error.code === "INVALID_PAYMENT_STATE" || error.code === "PAYMENT_AMOUNT_INVALID" ? 409 : 503;
      return fail(error.code, error.message, status);
    }
    console.error("Stripe webhook settlement failed", error);
    return fail("STRIPE_WEBHOOK_PROCESSING_FAILED", "Stripe event could not be processed; retry delivery.", 500);
  }
}
