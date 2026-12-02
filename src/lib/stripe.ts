import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { toMinorUnits } from "@/lib/money";

export class StripeConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeConfigurationError";
  }
}

export function stripeCheckoutAvailable() {
  return process.env.STRIPE_MODE === "test" && process.env.STRIPE_ENABLED === "true" &&
    /^pk_test_[A-Za-z0-9]+$/.test(process.env.STRIPE_PUBLISHABLE_KEY ?? "") &&
    /^sk_test_[A-Za-z0-9]+$/.test(process.env.STRIPE_SECRET_KEY ?? "") &&
    /^whsec_[A-Za-z0-9_+/=-]+$/.test(process.env.STRIPE_WEBHOOK_SECRET ?? "");
}

export async function createStripeCheckoutSession(input: {
  paymentId: string;
  bookingId: string;
  tenantId: string;
  propertyId: string;
  tenantSlug: string;
  propertySlug: string;
  amount: number;
  currency: string;
}) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (process.env.STRIPE_MODE !== "test" || process.env.STRIPE_ENABLED !== "true" ||
      !/^pk_test_[A-Za-z0-9]+$/.test(publishableKey ?? "") ||
      !/^sk_test_[A-Za-z0-9]+$/.test(secretKey ?? "") ||
      !/^whsec_[A-Za-z0-9_+/=-]+$/.test(webhookSecret ?? "")) {
    throw new StripeConfigurationError("Stripe test checkout is not ready. Configure test publishable, secret and webhook signing keys, then enable Stripe.");
  }

  const originValue = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXTAUTH_URL;
  if (!originValue) throw new StripeConfigurationError("NEXT_PUBLIC_BASE_URL is required for Stripe return URLs.");
  let origin: URL;
  try { origin = new URL(originValue); }
  catch { throw new StripeConfigurationError("The application base URL is invalid."); }
  if (origin.protocol !== "https:" && origin.hostname !== "localhost" && origin.hostname !== "127.0.0.1") {
    throw new StripeConfigurationError("Stripe checkout requires an HTTPS application origin.");
  }

  let amountMinor: number;
  try { amountMinor = toMinorUnits(input.amount, input.currency); }
  catch { throw new StripeConfigurationError("Booking amount or currency precision is invalid for Stripe checkout."); }
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
    throw new StripeConfigurationError("Stripe checkout amount must be a positive minor-unit integer.");
  }

  const bookingUrl = new URL(`/book/${encodeURIComponent(input.tenantSlug)}/${encodeURIComponent(input.propertySlug)}`, origin);
  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("payment_method_types[0]", "card");
  params.set("success_url", new URL("/my-bookings?payment=processing", origin).toString());
  params.set("cancel_url", new URL("/my-bookings?payment=cancelled", origin).toString());
  params.set("client_reference_id", input.paymentId);
  params.set("metadata[paymentId]", input.paymentId);
  params.set("metadata[bookingId]", input.bookingId);
  params.set("metadata[tenantId]", input.tenantId);
  params.set("metadata[propertyId]", input.propertyId);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", input.currency.toLowerCase());
  params.set("line_items[0][price_data][unit_amount]", String(amountMinor));
  params.set("line_items[0][price_data][product_data][name]", `Zain Serenity booking ${input.bookingId}`);

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": `zain-serenity-checkout-${input.paymentId}`,
    },
    body: params,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json() as { id?: string; url?: string; error?: { message?: string } };
  if (!response.ok || !body.id || !body.url) {
    throw new Error(body.error?.message || "Stripe could not create a Checkout session.");
  }
  const checkoutUrl = new URL(body.url);
  if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") {
    throw new Error("Stripe returned an unexpected Checkout URL.");
  }
  return { id: body.id, url: body.url };
}


export function verifyStripeWebhookSignature(rawBody: string, signatureHeader: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  const parts = signatureHeader.split(",").map((part) => part.trim().split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value).filter((value): value is string => Boolean(value));
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest();
  return signatures.some((candidate) => {
    if (!/^[a-f0-9]{64}$/i.test(candidate)) return false;
    const received = Buffer.from(candidate, "hex");
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}
