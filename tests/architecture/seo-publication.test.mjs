import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const robots = await readFile(new URL("../../src/app/robots.ts", import.meta.url), "utf8");
const sitemap = await readFile(new URL("../../src/app/sitemap.ts", import.meta.url), "utf8");
const layout = await readFile(new URL("../../src/app/layout.tsx", import.meta.url), "utf8");

test("search crawlers are kept away from private application and API routes", () => {
  for (const route of ["/api/", "/admin/", "/workspace/", "/my-bookings", "/reset-password"]) {
    assert.ok(robots.includes(JSON.stringify(route)), `robots.txt should disallow ${route}`);
  }
});

test("sitemap publishes only public entry points", () => {
  assert.match(sitemap, /new URL\("\/", baseUrl\)/);
  assert.match(sitemap, /new URL\("\/properties", baseUrl\)/);
  assert.doesNotMatch(sitemap, /workspace|admin|my-bookings|api\//);
});

test("canonical metadata follows the configured deployment origin", () => {
  assert.match(layout, /metadataBase: new URL\(process\.env\.NEXT_PUBLIC_BASE_URL/);
  assert.match(layout, /url: process\.env\.NEXT_PUBLIC_BASE_URL/);
});

test("analytics is not loaded without an explicit GA4 measurement ID", () => {
  assert.match(layout, /process\.env\.NEXT_PUBLIC_GA_ID \?/);
});
