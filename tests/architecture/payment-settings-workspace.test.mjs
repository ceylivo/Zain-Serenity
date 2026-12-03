import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("payment settings workspace uses tenant and property scoped APIs", async () => {
  const page = await read("../../src/app/workspace/payment-settings/page.tsx");
  assert.ok(page.includes('fetch("/api/tenants"'));
  assert.ok(page.includes("/payment-settings"));
  assert.ok(page.includes('method: "PUT"'));
});

test("payment settings workspace exposes supported manual methods and gated Stripe test Checkout", async () => {
  const page = await read("../../src/app/workspace/payment-settings/page.tsx");
  for (const method of ["bank_transfer", "easypaisa", "jazzcash", "cash_on_arrival", "stripe"]) assert.ok(page.includes(method));
  assert.ok(page.includes("Stripe test mode"));
});

test("payment settings editing is restricted to tenant owners in the UI", async () => {
  const page = await read("../../src/app/workspace/payment-settings/page.tsx");
  assert.ok(page.includes('tenant?.role === "tenant_owner"'));
  assert.ok(page.includes("Only a tenant owner can edit payment settings."));
});

test("payment settings workspace sends configured fields to the server without accepting prices", async () => {
  const page = await read("../../src/app/workspace/payment-settings/page.tsx");
  assert.ok(page.includes("JSON.stringify(settings)"));
  assert.ok(!page.includes("totalPrice"));
});


test("Stripe remains disabled until publishable, secret and webhook test credentials are configured", async () => {
  const envExample = await read("../../.env.example");
  const preflight = await read("../../scripts/check-deployment-env.mjs");
  assert.match(envExample, /^STRIPE_MODE=test$/m);
  assert.match(envExample, /^STRIPE_ENABLED=false$/m);
  assert.match(envExample, /^STRIPE_PUBLISHABLE_KEY=$/m);
  assert.match(envExample, /^STRIPE_SECRET_KEY=$/m);
  assert.match(envExample, /^STRIPE_WEBHOOK_SECRET=$/m);
  assert.match(preflight, /STRIPE_WEBHOOK_SECRET/);
  assert.match(preflight, /when Stripe is enabled/);
  assert.match(preflight, /STRIPE_MODE must remain test/);
});
