import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("guest and staff message notifications commit atomically with the conversation message", async () => {
  const route = await read("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  assert.match(route, /dbSession\.withTransaction\(async \(\) => \{/);
  assert.match(route, /ConversationMessage\.create\(\[[\s\S]*?\], \{ session: dbSession \}\)/);
  assert.match(route, /Membership\.find\([\s\S]*?status: "active"/);
  assert.match(route, /Notification\.create\([\s\S]*?\{ session: dbSession \}\)/);
  assert.match(route, /message\.received:/);
  assert.match(route, /type: "message_received"/);
  assert.match(route, /workspace\/messages\?tenantSlug=/);
});

test("staff message links open the correct property and conversation from the inbox", async () => {
  const page = await read("../src/app/workspace/messages/page.tsx");
  assert.match(page, /useSearchParams/);
  assert.match(page, /<Suspense fallback=/);
  assert.match(page, /<WorkspaceMessagesContent \/>/);
  assert.match(page, /requestedTenantSlug/);
  assert.match(page, /requestedPropertySlug/);
  assert.match(page, /requestedConversationId/);
  assert.match(page, /setSelectedId\(current =>[\s\S]*?requestedConversationId/);
});

test("manual payment verification creates an idempotent guest notification", async () => {
  const route = await read("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/verify/route.ts");
  assert.match(route, /verifyManualPayment/);
  assert.match(route, /Notification\.updateOne/);
  assert.match(route, /payment\.updated:/);
  assert.match(route, /type: "payment_updated"/);
  assert.match(route, /href: "\/my-bookings"/);
});

test("receipt submission notifies active property payment staff without failing the receipt upload", async () => {
  const route = await read("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/receipt/route.ts");
  assert.match(route, /submitPaymentProof/);
  assert.match(route, /role: \{ \$in: \["property_manager", "payment_verifier", "booking_manager", "receptionist"\] \}/);
  assert.match(route, /Notification\.bulkWrite/);
  assert.match(route, /payment\.proof\.submitted:/);
  assert.match(route, /type: "payment_proof_submitted"/);
  assert.match(route, /catch \(notificationError\)/);
});

test("message and payment notifications render bilingual titles and safe generic copy", async () => {
  const inbox = await read("../src/components/NotificationInbox.tsx");
  const messages = await read("../src/lib/localeMessages.ts");
  const model = await read("../src/models/Notification.ts");
  for (const key of ["notifications.messageTitle", "notifications.messageBody", "notifications.paymentTitle", "notifications.paymentBody", "notifications.paymentProofTitle", "notifications.paymentProofBody"]) {
    assert.equal((messages.match(new RegExp(`"${key}"\\s*:`, "g")) ?? []).length, 2, `Expected English and Urdu key ${key}`);
  }
  assert.match(inbox, /t\("notifications\.messageTitle"\)/);
  assert.match(inbox, /t\("notifications\.paymentTitle"\)/);
  assert.match(inbox, /t\("notifications\.paymentProofTitle"\)/);
  assert.match(model, /"payment_proof_submitted"/);
});
