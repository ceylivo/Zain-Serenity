import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const paymentsRoute = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/route.ts", import.meta.url),
  "utf8",
);
const refundsRoute = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/refunds/route.ts", import.meta.url),
  "utf8",
);
const verifyRoute = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/verify/route.ts", import.meta.url),
  "utf8",
);
const cashRoute = await readFile(
  new URL("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/collect-cash/route.ts", import.meta.url),
  "utf8",
);
const lifecycle = await readFile(
  new URL("../../src/lib/paymentLifecycle.ts", import.meta.url),
  "utf8",
);

test("payment creation requires an authenticated owner, enabled method and idempotency key", () => {
  assert.match(paymentsRoute, /getServerSession\(authOptions\)/);
  assert.match(paymentsRoute, /resolvePublicProperty\(\{ tenantSlug, propertySlug \}\)/);
  assert.match(paymentsRoute, /request\.headers\.get\("idempotency-key"\)/);
  assert.match(paymentsRoute, /PaymentSettings\.findOne\(\{ tenantId: property\.tenantId, propertyId: property\.propertyId \}\)/);
  assert.match(paymentsRoute, /createPaymentAttempt\(\{/);
});

test("payment listing is scoped to tenant and property, and guests only see their own payments", () => {
  assert.match(paymentsRoute, /tenantId: property\.tenantId, propertyId: property\.propertyId/);
  assert.match(paymentsRoute, /if \(!canReadAll\) filter\.userId = new mongoose\.Types\.ObjectId\(session\.user\.id\)/);
  assert.match(paymentsRoute, /limit\(100\)/);
});

test("refund read, request and transition routes enforce distinct permissions and property scope", () => {
  assert.match(refundsRoute, /permission: "payment:read"/);
  assert.match(refundsRoute, /permission: "payment:refund"/);
  assert.match(refundsRoute, /tenantId: access\.tenantId, propertyId: access\.propertyId, paymentId/);
  assert.match(refundsRoute, /request\.headers\.get\("idempotency-key"\)/);
  assert.match(refundsRoute, /Refund\.findOne\(\{ _id: refundId, paymentId, tenantId: access\.tenantId, propertyId: access\.propertyId \}\)/);
});

test("manual payment verification and cash collection require payment verification permission", () => {
  assert.match(verifyRoute, /permission: "payment:verify"/);
  assert.match(verifyRoute, /verifyManualPayment\(\{/);
  assert.match(cashRoute, /permission: "payment:verify"/);
  assert.match(cashRoute, /collectCashPayment\(\{/);
});

test("proof submission is restricted to the payment owner and manual transfer methods", () => {
  assert.match(lifecycle, /userId: new mongoose\.Types\.ObjectId\(input\.userId\)/);
  assert.match(lifecycle, /method: \{ \$in: \["bank_transfer", "easypaisa", "jazzcash"\] \}/);
  assert.match(lifecycle, /status: "pending"/);
  assert.match(lifecycle, /status: "pending_verification"/);
});

test("settlement rejects method mismatch and prevents successful payment on cancelled bookings", () => {
  assert.match(lifecycle, /input\.expectedMethods\.includes\(payment\.method\)/);
  assert.match(lifecycle, /input\.outcome === "succeeded" && booking\.status === "cancelled"/);
  assert.match(lifecycle, /payment\.isActive = false/);
  assert.match(lifecycle, /await refreshBookingPaymentStatus\(/);
});
