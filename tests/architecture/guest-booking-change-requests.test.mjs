import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("guest booking change requests are ownership-scoped, rate-limited and structurally validated", () => {
  const route = read("src/app/api/my-bookings/[bookingId]/requests/route.ts");
  assert.match(route, /ownedBooking\(bookingId, session\.user\.id\)/);
  assert.match(route, /rateLimit\("guest-service-request:/);
  assert.match(route, /isValidDateOnly/);
  assert.match(route, /INVALID_GUEST_COUNTS/);
  assert.match(route, /INVALID_ROOM_PREFERENCE/);
  assert.match(route, /requestedChanges/);
});

test("My Bookings requests cancellation without directly mutating booking or inventory state", () => {
  const page = read("src/app/my-bookings/page.tsx");
  assert.match(page, /api\/my-bookings\/\$\{encodeURIComponent\(booking\._id\)\}\/requests/);
  assert.match(page, /kind: "cancellation"/);
  assert.doesNotMatch(page, /bookings\/\$\{booking\._id\}\/cancel/);
});

test("staff responses remain tenant/property scoped and are visible to the booking guest", () => {
  const staff = read("src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guest-requests/route.ts");
  const guest = read("src/app/api/my-bookings/[bookingId]/requests/route.ts");
  assert.match(staff, /permission: "message:reply"/);
  assert.match(staff, /latestStaffNote/);
  assert.match(guest, /latestStaffNote/);
  assert.match(staff, /statusHistory/);
});
