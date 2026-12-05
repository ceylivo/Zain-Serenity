import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("experience system documents distinct hospitality brand and accessibility principles", async () => {
  const doc = await read("../../docs/EXPERIENCE_SYSTEM.md");
  const css = await read("../../src/app/globals.css");
  assert.ok(doc.includes("hospitality marketplace and operating system"));
  assert.ok(doc.includes("prefers-reduced-motion"));
  assert.ok(css.includes("--background: #f6f7fb"));
  assert.ok(css.includes("--background: #0b1020"));
  assert.ok(css.includes("max-width: min(82vw, 1760px)"));
  assert.ok(css.includes("max-width: min(78vw, 1920px)"));
  assert.ok(!css.includes("max-width: min(94vw, 6800px)"));
});

test("workspace guide is discoverable and includes the real owner workflow", async () => {
  const guide = await read("../../src/app/workspace/guide/page.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  assert.ok(guide.includes("/workspace/rooms"));
  assert.ok(guide.includes("/workspace/inventory"));
  assert.ok(guide.includes("/workspace/payment-settings"));
  assert.ok(shell.includes('href: "/workspace/guide"'));
});

test("platform live pulse exposes only anonymous aggregate sessions and public paths", async () => {
  const route = await read("../../src/app/api/platform/live/route.ts");
  const component = await read("../../src/components/platform/PlatformLivePulse.tsx");
  const page = await read("../../src/app/platform/page.tsx");
  assert.ok(route.includes('getPlatformRole(session.user)'));
  assert.ok(route.includes("5 * 60 * 1000"));
  assert.ok(route.includes("activeVisitors: visitors.size"));
  assert.ok(route.includes("locationPrecision: \"not-collected\""));
  assert.ok(!route.includes("email"));
  assert.ok(!route.includes("ipAddress"));
  assert.ok(component.includes("30_000"));
  assert.ok(page.includes("<PlatformLivePulse/>"));
});
