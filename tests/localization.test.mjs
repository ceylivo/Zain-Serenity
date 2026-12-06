import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const keysIn = (source) => [...source.matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]);

test("English and Urdu dictionaries have identical complete message-key sets", async () => {
  const messages = await read("../src/lib/localeMessages.ts");
  const enStart = messages.indexOf("  en: {");
  const urStart = messages.indexOf("  ur: {");
  const end = messages.lastIndexOf("  },\n} as const;");
  assert.ok(enStart >= 0 && urStart > enStart && end > urStart);
  const englishKeys = keysIn(messages.slice(enStart, urStart)).sort();
  const urduKeys = keysIn(messages.slice(urStart, end)).sort();
  assert.ok(englishKeys.length > 200, "The shared catalog should cover the implemented product surfaces.");
  assert.deepEqual(urduKeys, englishKeys, "Every English key must have an Urdu translation and vice versa.");
  assert.equal(new Set(englishKeys).size, englishKeys.length, "English catalog keys must be unique.");
  assert.equal(new Set(urduKeys).size, urduKeys.length, "Urdu catalog keys must be unique.");
});

test("locale selection persists and updates document language and RTL direction", async () => {
  const provider = await read("../src/components/LocaleProvider.tsx");
  const layout = await read("../src/app/layout.tsx");
  assert.match(provider, /zs-locale=\$\{next\}/);
  assert.match(provider, /useSyncExternalStore\(subscribe, getSnapshot, getServerSnapshot\)/);
  assert.match(provider, /document\.documentElement\.lang = next/);
  assert.match(provider, /document\.documentElement\.dir = next === "ur" \? "rtl" : "ltr"/);
  assert.match(provider, /entry\.trim\(\) === "zs-locale=ur"/);
  assert.match(layout, /id="locale-preload"/);
  assert.match(layout, /document\.documentElement\.dir = isUrdu \? "rtl" : "ltr"/);
  assert.match(layout, /LocaleProvider initialLocale=\{locale\}/);
});

test("traveller navigation, discovery, booking, saved stays, help and inbox use localized copy", async () => {
  const navbar = await read("../src/components/Navbar.tsx");
  const workspace = await read("../src/components/WorkspaceShell.tsx");
  const help = await read("../src/components/HelpContent.tsx");
  const notifications = await read("../src/components/NotificationInbox.tsx");
  const switcher = await read("../src/components/LanguageSwitcher.tsx");
  const booking = await read("../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  const history = await read("../src/app/my-bookings/page.tsx");
  const directory = await read("../src/components/PropertyDirectory.tsx");
  const wishlist = await read("../src/app/my-wishlist/page.tsx");
  const footer = await read("../src/components/Footer.tsx");
  const offline = await read("../src/components/OfflineStatus.tsx");
  assert.match(navbar, /useLocale\(\)/);
  assert.match(navbar, /t\(link\.labelKey\)/);
  assert.match(workspace, /t\(item\.labelKey\)/);
  assert.match(workspace, /t\(item\.descriptionKey\)/);
  assert.match(help, /t\("help\.step1\.title"\)/);
  assert.match(notifications, /t\("notifications\.emptyTitle"\)/);
  assert.match(switcher, /setLocale\(event\.target\.value as "en" \| "ur"\)/);
  assert.match(booking, /t\("booking\.roomType"\)/);
  assert.match(booking, /t\(methodLabelKeys\[item\]\)/);
  assert.match(history, /t\("myBookings\.title"\)/);
  assert.match(directory, /t\("directory\.heroTitle"\)/);
  assert.match(directory, /t\("directory\.ownerCta"\)/);
  assert.match(wishlist, /t\("wishlist\.emptyTitle"\)/);
  assert.match(footer, /t\("footer\.tagline"\)/);
  assert.match(offline, /t\("offline\.body"\)/);
  assert.match(offline, /useSyncExternalStore/);
});

test("property details respect the traveller cookie and pass locale to guest widgets", async () => {
  const property = await read("../src/app/properties/[tenantSlug]/[propertySlug]/page.tsx");
  const reviews = await read("../src/components/PropertyReviews.tsx");
  const gallery = await read("../src/components/RoomImageGallery.tsx");
  const save = await read("../src/components/SaveStayButton.tsx");
  assert.match(property, /cookies\(\)[\s\S]*zs-locale/);
  assert.match(property, /preferredLocale === "ur"/);
  assert.match(property, /locale=\{locale\}/);
  assert.match(reviews, /urdu \? "مہمانوں کے تجربات"/);
  assert.match(gallery, /Room photos coming soon/);
  assert.match(save, /urdu \? "رہائش محفوظ کریں"/);
});

test("Urdu pages load and apply a real Arabic-script web font", async () => {
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(layout, /Noto_Naskh_Arabic/);
  assert.match(layout, /subsets: \["arabic"\]/);
  assert.match(layout, /urduFont\.variable/);
  assert.match(css, /font-family: var\(--font-urdu\)/);
});
