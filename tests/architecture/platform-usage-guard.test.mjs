import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("platform usage guard is restricted to the platform owner", () => {
  const page = read("src/app/platform/usage/page.tsx");
  const layout = read("src/app/platform/layout.tsx");
  assert.match(page, /getPlatformRole\(session\.user\) !== "owner"/);
  assert.match(layout, /role==="owner"\?\[\{href:"\/platform\/communications"/);
  assert.match(layout, /href:"\/platform\/usage"/);
});

test("usage aggregation is bounded to a tenant set and advisory thresholds only", () => {
  const page = read("src/app/platform/usage/page.tsx");
  assert.match(page, /limit\(200\)/);
  assert.match(page, /tenantId: \{ \$in: ids \}/);
  assert.match(page, /10,000/);
  assert.match(page, /500/);
  assert.match(page, /Review recommended/);
  assert.match(page, /no automatic suspension, throttling or data deletion/);
  assert.match(page, /not measured Cloudflare CPU/);
});
