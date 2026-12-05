import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("wide layouts use a centered readable measure instead of unlimited edge-to-edge growth", async () => {
  const css = await read("../../src/app/globals.css");
  assert.match(css, /--content-max: 1440px/);
  assert.match(css, /max-width: min\(82vw, 1760px\)/);
  assert.match(css, /workspace-shell main > \*/);
  assert.doesNotMatch(css, /#main-content > \.mx-auto\.max-w-7xl \{ width: 100%; max-width: none/);
  assert.doesNotMatch(css, /workspace-shell > div\.lg\\:pl-/);
});

test("traveller navigation exposes discovery, bookings, saved stays and help on desktop and mobile", async () => {
  const nav = await read("../../src/components/Navbar.tsx");
  const footer = await read("../../src/components/Footer.tsx");
  for (const route of ["/properties", "/my-bookings", "/my-wishlist", "/help"]) {
    assert.ok(nav.includes(route), "navbar should include " + route);
    assert.ok(footer.includes(route), "footer should include " + route);
  }
  assert.match(nav, /aria-label="Mobile navigation"/);
  assert.match(nav, /aria-expanded/);
});

test("traveller help page explains the booking journey through localized message keys", async () => {
  const help = await read("../../src/components/HelpContent.tsx");
  const messages = await read("../../src/lib/localeMessages.ts");
  assert.match(help, /t\("help\.step1\.title"\)/);
  assert.match(help, /t\("help\.step2\.title"\)/);
  assert.match(help, /t\("help\.step3\.title"\)/);
  assert.match(help, /t\("help\.step4\.title"\)/);
  assert.match(messages, /"help\.step1\.title": "Find the right stay"/);
  assert.match(messages, /"help\.step2\.title": "Choose dates and guests"/);
  assert.match(messages, /"help\.step3\.title": "Review payment details"/);
  assert.match(messages, /"help\.step4\.title": "Keep your trip organised"/);
  assert.match(messages, /Availability is checked before you submit/);
});

test("legacy green promotional banner is replaced with the purple-indigo brand", async () => {
  const home = await read("../../src/app/page.tsx");
  assert.match(home, /bg-\[#171a35\] p-7 text-white/);
  assert.doesNotMatch(home, /bg-\[#142b2a\]/);
});

test("reduced motion preference disables ambient continuous animations", async () => {
  const css = await read("../../src/app/globals.css");
  assert.match(css, /\.zs-float \{ animation: zs-float/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.zs-float/);
});


test("traveller-facing pages use the loaded editorial font while the workspace keeps its UI font", async () => {
  const wrapper = await read("../../src/components/PublicLayoutWrapper.tsx");
  const css = await read("../../src/app/globals.css");
  const layout = await read("../../src/app/layout.tsx");
  assert.match(wrapper, /public-site/);
  assert.match(css, /\.public-site h1, \.public-site h2/);
  assert.match(layout, /DM_Serif_Display/);
  assert.match(layout, /Outfit/);
});

test("help centre is discoverable and private guest account pages stay out of search indexing", async () => {
  const sitemap = await read("../../src/app/sitemap.ts");
  const robots = await read("../../src/app/robots.ts");
  assert.match(sitemap, /\$\{baseUrl\}\/help/);
  assert.match(robots, /"\/help"/);
  assert.match(robots, /"\/my-wishlist"/);
  assert.match(robots, /"\/my-bookings"/);
});
