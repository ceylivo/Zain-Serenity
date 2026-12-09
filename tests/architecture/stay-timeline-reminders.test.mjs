import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("arrival and checkout reminders are scheduler-protected and idempotent", async () => {
  const route = await read("../../src/app/api/cron/stay-timeline/route.ts");
  const model = await read("../../src/models/Notification.ts");
  const inbox = await read("../../src/components/NotificationInbox.tsx");
  const locales = await read("../../src/lib/localeMessages.ts");
  assert.ok(route.includes("CRON_SECRET"));
  assert.ok(route.includes("crypto.timingSafeEqual"));
  assert.ok(route.includes('status: "checked_in"'));
  assert.ok(route.includes("23 * 60 * 60_000"));
  assert.ok(route.includes("3 * 60 * 60_000"));
  assert.ok(route.includes("stay-arrival:"));
  assert.ok(route.includes("stay-checkout:"));
  assert.ok(model.includes('"stay_arrival_reminder"'));
  assert.ok(model.includes('"stay_checkout_reminder"'));
  assert.ok(inbox.includes('item.type === "stay_arrival_reminder"'));
  assert.ok(inbox.includes('item.type === "stay_checkout_reminder"'));
  assert.equal((locales.match(/"notifications\.arrivalReminderTitle"/g) ?? []).length, 2);
  assert.equal((locales.match(/"notifications\.checkoutReminderTitle"/g) ?? []).length, 2);
});
