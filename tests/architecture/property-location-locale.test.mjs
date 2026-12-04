import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("public property page renders a real address-based map and respects Urdu locale direction", async () => {
  const page = await read("../../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx");
  const map = await read("../../src/components/PropertyLocationMap.tsx");
  assert.ok(page.includes('dir={isUrdu ? "rtl" : "ltr"}'));
  assert.ok(page.includes('lang={isUrdu ? "ur" : "en"}'));
  assert.ok(page.includes("<PropertyLocationMap"));
  assert.ok(map.includes("maps.google.com/maps?q="));
  assert.ok(map.includes("encodeURIComponent(query)"));
  assert.ok(map.includes('locale === "ur"'));
  assert.ok(map.includes('loading="lazy"'));
});

test("platform owner can inspect saved property locations without collecting visitor GPS", async () => {
  const page = await read("../../src/app/platform/listings/page.tsx");
  const map = await read("../../src/components/platform/PlatformPropertyMap.tsx");
  const live = await read("../../src/app/api/platform/live/route.ts");
  assert.ok(page.includes("<PlatformPropertyMap locations={mapLocations}/>"));
  assert.ok(page.includes("address.city"));
  assert.ok(map.includes("Select a property"));
  assert.ok(map.includes("maps.google.com/maps?q="));
  assert.ok(live.includes('locationPrecision: "not-collected"'));
  assert.ok(!live.includes("ipAddress"));
  assert.ok(!live.includes("latitude"));
});
