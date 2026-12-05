import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("conversation messages store separate guest and staff read timestamps with query indexes", async () => {
  const model = await read("../src/models/ConversationMessage.ts");
  assert.match(model, /readAtGuest\?: Date/);
  assert.match(model, /readAtStaff\?: Date/);
  assert.match(model, /readAtGuest: \{ type: Date \}/);
  assert.match(model, /readAtStaff: \{ type: Date \}/);
  assert.match(model, /senderRole: 1, readAtStaff: 1/);
  assert.match(model, /senderRole: 1, readAtGuest: 1/);
});

test("guest inbox reads mark property messages read only in guest-owned conversations", async () => {
  const route = await read("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  assert.match(route, /guestUserId: new mongoose\.Types\.ObjectId\(userId\)/);
  assert.match(route, /if \(!resolved\.staff && ids\.length\)/);
  assert.match(route, /senderRole: "staff", readAtGuest: \{ \$exists: false \}/);
  assert.match(route, /readAtGuest: message\.readAtGuest \?\? null/);
  assert.match(route, /message\.senderRole === "staff" && !message\.readAtGuest/);
});

test("staff can mark one scoped conversation read without needing reply permission", async () => {
  const route = await read("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/messages/route.ts");
  assert.match(route, /if \(!resolved\.staff\) return fail\("Staff message access is required\."/);
  assert.match(route, /if \(body\.action === "mark_read"\)/);
  assert.match(route, /MessageConversation\.findOne\(scope\)/);
  assert.match(route, /senderRole: "guest", readAtStaff: \{ \$exists: false \}/);
  assert.match(route, /if \(!resolved\.canReply\) return fail\("Staff reply permission is required/);
});

test("workspace shows unread counts and seen receipts and marks only the selected conversation read", async () => {
  const page = await read("../src/app/workspace/messages/page.tsx");
  assert.match(page, /item\.unreadCount > 0/);
  assert.match(page, /action: "mark_read"/);
  assert.match(page, /selectedUnreadCount === 0/);
  assert.match(page, /message\.readAtGuest/);
  assert.match(page, /messages\.seenByGuest/);
});

test("guest sees a read receipt when the property team has read their message", async () => {
  const component = await read("../src/components/GuestPropertyMessaging.tsx");
  assert.match(component, /readAtStaff\?: string \| null/);
  assert.match(component, /message\.senderRole === "guest" && message\.readAtStaff/);
  assert.match(component, /Seen by property team/);
});
