import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("account data export is authenticated, rate limited and excludes secrets and staff-only data", async () => {
  const route = await read("../../src/app/api/account/export/route.ts");
  const page = await read("../../src/app/my-bookings/page.tsx");
  assert.ok(route.includes("getServerSession"));
  assert.ok(route.includes("account-export:"));
  assert.ok(route.includes("Booking.find({ userId })"));
  assert.ok(route.includes("Payment.find({ userId: userObjectId"));
  assert.ok(route.includes("GuestServiceRequest.find({ guestUserId: userId })"));
  assert.ok(route.includes("ConversationMessage.find"));
  assert.ok(route.includes("Content-Disposition"));
  assert.ok(route.includes("Cache-Control"));
  assert.ok(route.includes("Passwords, authentication tokens"));
  assert.ok(route.includes("GuestCRMProfile"));
  assert.ok(route.includes("marketingConsent"));
  assert.ok(route.includes("preferences"));
  assert.ok(!route.includes("PaymentReceipt"));
  assert.ok(!route.includes("reviewNote"));
  assert.ok(page.includes('href="/api/account/export"'));
  assert.ok(page.includes("Export my data"));
});

test("guest preference exports include only guest-controlled preference and consent fields", async () => {
  const route = await read("../../src/app/api/account/export/route.ts");
  assert.ok(route.includes('select("tenantId propertyId preferences marketingConsent marketingConsentAt marketingConsentSource updatedAt")'));
  assert.ok(!route.includes("internalNotes"));
});
