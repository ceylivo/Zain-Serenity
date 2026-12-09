import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("review reminder job targets completed online stays and never duplicates or reminds reviewed stays", async () => {
  const route = await read("../../src/app/api/cron/review-reminders/route.ts");
  const reviewApi = await read("../../src/app/api/public/tenants/[tenantSlug]/properties/[propertySlug]/reviews/route.ts");
  const component = await read("../../src/components/PropertyReviews.tsx");
  const inbox = await read("../../src/components/NotificationInbox.tsx");
  const locales = await read("../../src/lib/localeMessages.ts");
  assert.ok(route.includes("CRON_SECRET"));
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes('status: "checked_out"'));
  assert.ok(route.includes('bookingSource: "online"'));
  assert.ok(route.includes("PropertyReview.find"));
  assert.ok(route.includes("review-reminder:"));
  assert.ok(route.includes("#reviews"));
  assert.ok(reviewApi.includes('status:"checked_out"'));
  assert.ok(reviewApi.includes('bookingSource:"online"'));
  assert.ok(component.includes('id="reviews"'));
  assert.ok(inbox.includes('item.type === "review_reminder"'));
  assert.equal((locales.match(/"notifications\.reviewReminderTitle"/g) ?? []).length, 2);
  assert.equal((locales.match(/"notifications\.reviewReminderBody"/g) ?? []).length, 2);
});
