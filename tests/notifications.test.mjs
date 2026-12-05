import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("notification records are private to one recipient and indexed for inbox reads", async () => {
  const model = await read("../src/models/Notification.ts");
  assert.match(model, /recipientUserId: \{ type: Schema\.Types\.ObjectId, ref: "User", required: true/);
  assert.match(model, /NotificationSchema\.index\(\{ recipientUserId: 1, createdAt: -1 \}\)/);
  assert.match(model, /partialFilterExpression: \{ dedupeKey: \{ \$type: "string" \} \}/);
});

test("notification inbox and mark-read APIs always scope by the authenticated recipient", async () => {
  const list = await read("../src/app/api/notifications/route.ts");
  const single = await read("../src/app/api/notifications/[notificationId]/route.ts");
  const robots = await read("../src/app/robots.ts");
  assert.match(list, /recipientUserId: new mongoose\.Types\.ObjectId\(userId\)/);
  assert.match(list, /Notification\.updateMany\([\s\S]*?recipientUserId: new mongoose\.Types\.ObjectId\(userId\)/);
  assert.match(single, /_id: new mongoose\.Types\.ObjectId\(notificationId\), recipientUserId: new mongoose\.Types\.ObjectId\(userId\)/);
  assert.match(robots, /"\/notifications"/);
});

test("booking and notifications commit in the same inventory transaction", async () => {
  const service = await read("../src/lib/inventoryReservation.ts");
  assert.match(service, /await session\.withTransaction\(async \(\) => \{/);
  assert.match(service, /Membership\.find\([\s\S]*?status: "active"/);
  assert.match(service, /Notification\.create\(notifications, \{ session \}\)/);
  assert.match(service, /dedupeKey: `booking\.created:/);
});
