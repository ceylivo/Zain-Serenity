import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("traveller homepage leads with stay discovery and keeps the owner journey visible", async () => {
  const home = await read("../../src/app/page.tsx");
  assert.ok(home.includes("<SearchBar/>"));
  assert.ok(home.includes("<FeaturedStays/>"));
  assert.ok(home.includes("Manage it free"));
  assert.ok(home.includes("traveller"));
});

test("property directory carries guest dates and guest count into direct booking", async () => {
  const directory = await read("../../src/components/PropertyDirectory.tsx");
  assert.ok(directory.includes('stayQuery.set("checkIn", checkIn)'));
  assert.ok(directory.includes('stayQuery.set("checkOut", checkOut)'));
  assert.ok(directory.includes('stayQuery.set("guests", guests)'));
  assert.ok(directory.includes("/book/"));
  assert.ok(directory.includes('t("directory.checkRooms")'));
});

test("property owners are told about the free core workspace and external-channel operations", async () => {
  const home = await read("../../src/app/page.tsx");
  const guide = await read("../../docs/PRODUCT_GUIDE.md");
  assert.ok(home.includes("currently has no subscription fee"));
  assert.ok(home.includes("walk-ins, phone calls, WhatsApp"));
  assert.ok(guide.includes("Offline and external-channel reservations"));
});

test("privacy and terms are linked in the public footer, sitemap and have canonical pages", async () => {
  const footer = await read("../../src/components/Footer.tsx");
  const privacy = await read("../../src/app/privacy/page.tsx");
  const terms = await read("../../src/app/terms/page.tsx");
  const sitemap = await read("../../src/app/sitemap.ts");
  assert.ok(footer.includes('href: "/privacy"'));
  assert.ok(footer.includes('href: "/terms"'));
  assert.ok(privacy.includes("Privacy policy"));
  assert.ok(terms.includes("Terms of service"));
  assert.ok(sitemap.includes("`${baseUrl}/privacy`"));
  assert.ok(sitemap.includes("`${baseUrl}/terms`"));
});

test("brand lockups and social artwork use the same centered, symmetric arch mark", async () => {
  const logo = await read("../../public/brand/zain-serenity-logo.svg");
  const mark = await read("../../public/brand/zain-serenity-mark.svg");
  const social = await read("../../public/brand/zain-serenity-social.svg");
  assert.ok(logo.includes("M17 55V33a19 19 0 0 1 38 0v22"));
  assert.ok(mark.includes("M17 55V33a19 19 0 0 1 38 0v22"));
  assert.ok(social.includes("M148 326V278a34 34 0 0 1 68 0v48"));
  assert.ok(social.includes("width=\"1200\" height=\"630\""));
});
