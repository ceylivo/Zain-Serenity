import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("canonical metadata origin follows the configured deployment origin, not a Vercel default", async () => {
  const layout = await readFile(new URL("../../src/app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /const canonicalOrigin = process\.env\.NEXT_PUBLIC_BASE_URL \|\| "http:\/\/localhost:3000"/);
  assert.match(layout, /metadataBase: new URL\(canonicalOrigin\)/);
  assert.match(layout, /url: canonicalOrigin/);
  assert.doesNotMatch(layout, /zainserenity\.vercel\.app|vercel\.app/);
});
