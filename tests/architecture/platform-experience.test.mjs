import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("rooms workspace exposes tenant-scoped room category and physical room creation", async () => {
  const page = await read("../../src/app/workspace/rooms/page.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  assert.ok(shell.includes('href: "/workspace/rooms"'));
  assert.ok(page.includes("/room-types"));
  assert.ok(page.includes("/physical-rooms"));
  assert.ok(page.includes("Create room category"));
  assert.ok(page.includes("Add physical room"));
  assert.ok(page.includes('managers = ["tenant_owner", "property_manager"]'));
});

test("PWA manifest and worker provide install metadata without caching private application data", async () => {
  const manifest = await read("../../src/app/manifest.ts");
  const worker = await read("../../public/sw.js");
  const providers = await read("../../src/components/Providers.tsx");
  assert.ok(manifest.includes("display: \"standalone\""));
  assert.ok(manifest.includes("pwa-icon.svg"));
  assert.ok(providers.includes('register("/sw.js"'));
  for (const privatePath of ["/api/", "/workspace", "/admin", "/login", "/register", "/my-bookings"]) {
    assert.ok(worker.includes(`url.pathname.startsWith("${privatePath}")`));
  }
  assert.ok(worker.includes('const OFFLINE_URL = "/offline"'));
});

test("theme supports OS appearance changes and works when local storage is unavailable", async () => {
  const theme = await read("../../src/components/ThemeProvider.tsx");
  assert.ok(theme.includes('media.addEventListener("change", onChange)'));
  assert.ok(theme.includes("fallbackTheme = next"));
  assert.ok(theme.includes("dataset.theme = theme"));
});
