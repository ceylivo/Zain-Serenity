import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("offline Stay Passport export is owner-scoped and only available after confirmation", () => {
  const route = read("src/app/api/my-bookings/[bookingId]/offline-passport/route.ts");
  assert.match(route, /userId: session\.user\.id/);
  assert.match(route, /\["confirmed", "checked_in", "checked_out"\]/);
  assert.match(route, /BOOKING_NOT_CONFIRMED/);
  assert.match(route, /Content-Disposition/);
  assert.match(route, /private, no-store/);
  assert.match(route, /Content-Security-Policy/);
});

test("offline passport escapes user-controlled fields and excludes private guide/payment details", () => {
  const route = read("src/app/api/my-bookings/[bookingId]/offline-passport/route.ts");
  assert.match(route, /function escapeHtml/);
  assert.match(route, /escapeHtml\(property\.name\)/);
  assert.match(route, /escapeHtml\(addressLine\)/);
  assert.doesNotMatch(route, /PropertyGuide|Payment\.find|wifi\.password|guestContact/);
});

test("confirmed Stay Passport page exposes an explicit offline download", () => {
  const page = read("src/app/my-bookings/[bookingId]/passport/page.tsx");
  assert.match(page, /offline-passport/);
  assert.match(page, /Save offline copy/);
  assert.match(page, /private Wi-Fi and property-guide credentials are excluded/);
});
