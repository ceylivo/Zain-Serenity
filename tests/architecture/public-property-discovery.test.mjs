import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const listingApi = await readFile(new URL("../../src/app/api/public/properties/route.ts", import.meta.url), "utf8");
const directory = await readFile(new URL("../../src/components/PropertyDirectory.tsx", import.meta.url), "utf8");
const directoryPage = await readFile(new URL("../../src/app/properties/page.tsx", import.meta.url), "utf8");
const detailPage = await readFile(new URL("../../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx", import.meta.url), "utf8");
const homepage = await readFile(new URL("../../src/app/page.tsx", import.meta.url), "utf8");
const navbar = await readFile(new URL("../../src/components/Navbar.tsx", import.meta.url), "utf8");

test("public directory only lists active properties belonging to active tenants", () => {
  assert.match(listingApi, /Tenant\.find\(\{ status: "active" \}\)/);
  assert.match(listingApi, /tenantId: \{ \$in: tenantIds \ }, status: "active" \}/);
  assert.match(listingApi, /escapeRegex/);
  assert.match(listingApi, /RoomType\.find/);
  assert.match(listingApi, /RatePlan\.find/);
  assert.match(listingApi, /propertyScopes = items\.map\(\(property\) => \(\{ tenantId: property\.tenantId, propertyId: property\._id \}\)\)/);
  assert.match(listingApi, /RoomType\.find\(\{ \$or: propertyScopes, status: "active" \}\)/);
  assert.match(listingApi, /RatePlan\.find\(\{ \$or: propertyScopes, isActive: true \}\)/);
  assert.match(listingApi, /coverImage/);
  assert.match(listingApi, /startingRate/);
  assert.match(listingApi, /rate\.currency !== propertyCurrencyById\.get\(key\)/);
  assert.match(listingApi, /address\.city address\.region address\.countryCode/);
  assert.doesNotMatch(listingApi, /address\.line1/);
  assert.match(listingApi, /limit\(limit\)/);
  assert.match(listingApi, /Cache-Control.*no-store/);
});

test("public directory provides debounced search, cancellation, pagination and empty/error states", () => {
  assert.match(directory, /\/api\/public\/properties/);
  assert.match(directory, /AbortController/);
  assert.match(directory, /setTimeout\(\(\) =>/);
  assert.match(directory, /Previous/);
  assert.match(directory, /Next/);
  assert.match(directory, /No properties found/);
  assert.match(directory, /property\.coverImage/);
  assert.match(directory, /property\.startingRate/);
  assert.match(directory, /role="alert"/);
  assert.match(directoryPage, /PropertyDirectory/);
});

test("public property detail is scoped to the active tenant/property and publishes only active room and rate records", () => {
  assert.match(detailPage, /resolvePublicProperty\(\{ tenantSlug, propertySlug \}\)/);
  assert.match(detailPage, /status: "active"/);
  assert.match(detailPage, /isActive: true/);
  assert.match(detailPage, /tenantId: resolved\.tenantId, propertyId: resolved\.propertyId/);
  assert.match(detailPage, /\/book\//);
  assert.match(detailPage, /notFound\(\)/);
});

test("homepage and public navigation link customers to the SaaS property directory", () => {
  assert.match(homepage, /href="\/properties"/);
  assert.match(navbar, /href: "\/properties", label: "Stays"/);
});
