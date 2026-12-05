import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("English and Urdu dictionaries provide the same typed traveller message keys", async () => {
  const messages = await read("../src/lib/localeMessages.ts");
  assert.match(messages, /export const localeMessages = \{/);
  assert.match(messages, /en: \{/);
  assert.match(messages, /ur: \{/);
  for (const key of ["nav.explore", "nav.bookings", "nav.notifications", "help.step1.title", "help.step4.body", "notifications.emptyTitle", "booking.roomType", "booking.promo", "myBookings.title", "myBookings.paymentAttempts", "workspace.overview", "workspace.paymentSettingsDesc"]) {
    assert.ok(messages.includes(`"${key}"`), `Missing locale key: ${key}`);
    assert.equal((messages.match(new RegExp(`"${key}"\\s*:`, "g")) ?? []).length, 2, `Locale key must exist in English and Urdu: ${key}`);
  }
});

test("locale selection persists as a cookie and updates document language and direction", async () => {
  const provider = await read("../src/components/LocaleProvider.tsx");
  const layout = await read("../src/app/layout.tsx");
  assert.match(provider, /zs-locale=\$\{next\}/);
  assert.match(provider, /useSyncExternalStore\(subscribe, getSnapshot, getServerSnapshot\)/);
  assert.match(provider, /document\.documentElement\.lang = next/);
  assert.match(provider, /document\.documentElement\.dir = next === "ur" \? "rtl" : "ltr"/);
  assert.match(layout, /id="locale-preload"/);
  assert.match(layout, /document\.documentElement\.dir = isUrdu \? "rtl" : "ltr"/);
  assert.match(layout, /LocaleProvider initialLocale=\{locale\}/);
});

test("traveller navigation, help and notification inbox consume the locale provider", async () => {
  const navbar = await read("../src/components/Navbar.tsx");
  const workspace = await read("../src/components/WorkspaceShell.tsx");
  const help = await read("../src/components/HelpContent.tsx");
  const notifications = await read("../src/components/NotificationInbox.tsx");
  const switcher = await read("../src/components/LanguageSwitcher.tsx");
  const booking = await read("../src/app/book/[tenantSlug]/[propertySlug]/BookingFlow.tsx");
  const history = await read("../src/app/my-bookings/page.tsx");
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
});
