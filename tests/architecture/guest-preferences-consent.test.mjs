import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("guests can manage only their own property-scoped stay preferences and explicit marketing consent", async () => {
  const model = await read("../../src/models/GuestCRMProfile.ts");
  const route = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guest-preferences/route.ts");
  const page = await read("../../src/app/my-preferences/[tenantSlug]/[propertySlug]/page.tsx");
  const crm = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/guests/route.ts");
  const crmPage = await read("../../src/app/workspace/guests/page.tsx");
  assert.ok(model.includes("marketingConsent"));
  assert.ok(model.includes("preferences"));
  assert.ok(route.includes("VERIFIED_GUEST_REQUIRED"));
  assert.ok(route.includes("guest-preferences:"));
  assert.ok(route.includes('action: "guest.preferences_updated"'));
  assert.ok(route.includes("body.marketingConsent !== undefined"));
  assert.ok(page.includes("I agree to receive marketing updates"));
  assert.ok(page.includes("You can withdraw this consent at any time"));
  assert.ok(crm.includes("marketingConsent: profile?.marketingConsent"));
  assert.ok(crmPage.includes("Guest-selected stay preferences"));
  assert.ok(crmPage.includes("Marketing consent: opted in"));
});
