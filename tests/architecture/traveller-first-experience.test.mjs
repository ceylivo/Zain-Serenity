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

test("traveller help page explains the booking journey without promising unsupported payment or availability guarantees", async () => {
  const help = await read("../../src/app/help/page.tsx");
  assert.match(help, /Find the right stay/);
  assert.match(help, /Choose dates and guests/);
  assert.match(help, /Review payment details/);
  assert.match(help, /Keep your trip organised/);
  assert.match(help, /availability is checked in the reservation flow/i);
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
