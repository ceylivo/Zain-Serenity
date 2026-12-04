import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("dark theme preserves readable contrast for white and brand action buttons", async () => {
  const css = await read("../../src/app/globals.css");
  assert.match(css, /\.auth-page button\[type="submit"\][\s\S]*?background-color:\s*#b8b9ff/);
  assert.match(css, /\.auth-page button\[type="submit"\]/);
  assert.match(css, /button\[class\*="bg-white"\]/);
  assert.match(css, /\[class\*="bg-\[var\(--brand-strong\)\]"\]/);
  assert.match(css, /\[class\*="bg-gradient-to-b"\]\[class\*="from-white"\]/);
});

test("product guide records the current page inventory and product boundaries", async () => {
  const guide = await read("../../docs/PRODUCT_GUIDE.md");
  assert.match(guide, /41 page entry points/);
  assert.match(guide, /Stripe hosted Checkout is implemented for test mode but disabled by default/);
  assert.match(guide, /No verified Booking\.com, Expedia or Airbnb channel-manager sync/);
  assert.match(guide, /\/workspace\/housekeeping/);
});

test("PWA icon uses the simplified hospitality brand mark", async () => {
  const [manifest, icon] = await Promise.all([
    read("../../src/app/manifest.ts"),
    read("../../public/brand/pwa-icon.svg"),
  ]);
  assert.match(manifest, /pwa-icon\.svg/);
  assert.match(icon, /<title[^>]*>Zain Serenity<\/title>/);
  assert.match(icon, /<linearGradient id="arch"/);
  assert.match(icon, /M126 402V246/);
});
