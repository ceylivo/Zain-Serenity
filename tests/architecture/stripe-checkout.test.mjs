import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Stripe Checkout uses server-side test credentials and server-calculated minor units", async () => {
  const stripe = await read("../../src/lib/stripe.ts");
  const checkout = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/stripe-checkout/route.ts");
  assert.match(stripe, /STRIPE_SECRET_KEY/);
  assert.match(stripe, /STRIPE_PUBLISHABLE_KEY/);
  assert.match(stripe, /STRIPE_WEBHOOK_SECRET/);
  assert.match(stripe, /toMinorUnits\(input\.amount, input\.currency\)/);
  assert.match(stripe, /api\.stripe\.com\/v1\/checkout\/sessions/);
  assert.match(checkout, /Booking\.findOne/);
  assert.match(checkout, /Payment\.findOne/);
  assert.match(checkout, /method: "stripe"/);
  assert.match(checkout, /checkoutSession\.id/);
  assert.doesNotMatch(checkout, /body\.amount|body\.currency/);
});

test("Stripe webhook verifies raw request signature and rejects stale or live events", async () => {
  const stripe = await read("../../src/lib/stripe.ts");
  const webhook = await read("../../src/app/api/stripe/webhook/route.ts");
  assert.match(stripe, /createHmac\("sha256"/);
  assert.match(stripe, /timingSafeEqual/);
  assert.match(stripe, /nowSeconds - timestampSeconds\) > 300/);
  assert.match(webhook, /request\.text\(\)/);
  assert.match(webhook, /stripe-signature/);
  assert.match(webhook, /checkout\.livemode !== false/);
  assert.match(webhook, /checkout\.payment_status !== "paid"/);
});

test("Stripe settlement checks tenant, property, booking, amount and currency transactionally", async () => {
  const lifecycle = await read("../../src/lib/paymentLifecycle.ts");
  assert.match(lifecycle, /settleStripeCheckoutEvent/);
  assert.match(lifecycle, /providerPaymentId: input\.checkoutSessionId/);
  assert.match(lifecycle, /toMinorUnits\(payment\.amount, payment\.currency\) !== input\.amountMinor/);
  assert.match(lifecycle, /booking\.currency\?\.toLowerCase\(\) !== input\.currency\.toLowerCase\(\)/);
  assert.match(lifecycle, /session\.withTransaction/);
  assert.match(lifecycle, /refreshBookingPaymentStatus/);
});

test("Stripe property settings stay disabled unless all test credentials are valid", async () => {
  const env = await read("../../.env.example");
  const preflight = await read("../../scripts/check-deployment-env.mjs");
  const settings = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payment-settings/route.ts");
  assert.match(env, /^STRIPE_MODE=test$/m);
  assert.match(env, /^STRIPE_ENABLED=false$/m);
  assert.match(preflight, /STRIPE_WEBHOOK_SECRET/);
  assert.match(preflight, /when Stripe is enabled/);
  assert.match(settings, /stripeCheckoutAvailable\(\)/);
});

test("customer booking flow redirects only to Stripe-hosted Checkout", async () => {
  const page = await read("../../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  assert.match(page, /payments\/stripe-checkout/);
  assert.match(page, /checkout\.stripe\.com/);
  assert.match(page, /window\.location\.assign/);
});
