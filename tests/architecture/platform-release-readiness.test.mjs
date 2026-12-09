import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("release status centre is owner-only and checks Cloudflare-oriented runtime configuration safely", async () => {
  const page = await read("../../src/app/platform/releases/page.tsx");
  const layout = await read("../../src/app/platform/layout.tsx");
  assert.match(page, /canManagePlatform\(session\.user\)/);
  assert.match(page, /CF_PAGES_COMMIT_SHA/);
  assert.match(page, /CF_PAGES_BRANCH/);
  assert.match(page, /CLOUDFLARE_RUNTIME === "workers"/);
  assert.match(page, /NEXT_PUBLIC_BASE_URL/);
  assert.match(page, /NEXTAUTH_SECRET/);
  assert.match(page, /EMAIL_USER/);
  assert.match(page, /CLOUDINARY_API_SECRET/);
  assert.match(page, /STRIPE_MODE/);
  assert.match(page, /never displays secret values/);
  assert.match(page, /does not replace GitHub Actions CI, Cloudflare Workerd tests/);
  assert.match(layout, /href:"\/platform\/releases"/);
  assert.doesNotMatch(page, /VERCEL|vercel\.app/i);
});

test("release preflight does not expose environment values or claim external connectivity", async () => {
  const page = await read("../../src/app/platform/releases/page.tsx");
  assert.doesNotMatch(page, /process\.env\.[A-Z0-9_]+\s*\}\}/);
  assert.match(page, /live provider verification remains separate/);
  assert.match(page, /Live Stripe charging remains intentionally disabled/);
});
