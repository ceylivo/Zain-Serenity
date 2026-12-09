import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const robots = await readFile(new URL("../../src/app/robots.ts", import.meta.url), "utf8");
const sitemap = await readFile(new URL("../../src/app/sitemap.ts", import.meta.url), "utf8");
const propertyPage = await readFile(new URL("../../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx", import.meta.url), "utf8");
const layout = await readFile(new URL("../../src/app/layout.tsx", import.meta.url), "utf8");
const home = await readFile(new URL("../../src/app/page.tsx", import.meta.url), "utf8");
const propertiesPage = await readFile(new URL("../../src/app/properties/page.tsx", import.meta.url), "utf8");
const contactPage = await readFile(new URL("../../src/app/contact/page.tsx", import.meta.url), "utf8");

test("search crawlers are kept away from private application and API routes", () => {
  for (const route of ["/api/", "/admin", "/workspace", "/my-bookings", "/reset-password"]) {
    assert.ok(robots.includes(JSON.stringify(route)), `robots.txt should disallow ${route}`);
  }
});

test("sitemap publishes public entry points and active tenant-scoped property pages only", () => {
  for (const route of ["/properties", "/about", "/contact"]) assert.ok(sitemap.includes(route));
  assert.ok(sitemap.includes('Tenant.find({ status: "active" })'));
  assert.ok(sitemap.includes('status: "active"'));
  assert.ok(sitemap.includes("/properties/"));
  assert.doesNotMatch(sitemap, /workspace|admin|my-bookings|api\//);
});

test("property pages publish property-specific canonical, Open Graph and Twitter metadata", () => {
  assert.ok(propertyPage.includes("generateMetadata"));
  assert.ok(propertyPage.includes("alternates: { canonical }"));
  assert.ok(propertyPage.includes("openGraph:"));
  assert.ok(propertyPage.includes("twitter:"));
  assert.ok(propertyPage.includes("robots: { index: true, follow: true }"));
});

test("canonical metadata follows the configured deployment origin", () => {
  assert.match(layout, /const canonicalOrigin = process\.env\.NEXT_PUBLIC_BASE_URL/);
  assert.match(layout, /metadataBase: new URL\(canonicalOrigin\)/);
  assert.match(layout, /url: canonicalOrigin/);
  assert.doesNotMatch(layout, /vercel\.app/);
});

test("analytics is not loaded without an explicit GA4 measurement ID", () => {
  assert.match(layout, /process\.env\.NEXT_PUBLIC_GA_ID \?/);
});

test("public entry pages expose canonical metadata and homepage structured data", () => {
  assert.ok(home.includes('alternates: { canonical: "/" }'));
  assert.ok(home.includes('type="application/ld+json"'));
  assert.ok(home.includes('"SoftwareApplication"'));
  assert.ok(propertiesPage.includes('alternates: { canonical: "/properties" }'));
  assert.ok(contactPage.includes('alternates: { canonical: "/contact" }'));
});

test("saved light or dark appearance is applied before hydration", () => {
  assert.ok(layout.includes('id="theme-preload"'));
  assert.ok(layout.includes('strategy="beforeInteractive"'));
  assert.ok(layout.includes('localStorage.getItem("zain-serenity-theme")'));
});
