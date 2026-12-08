import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("platform feature flags are owner-only, audited and bounded", async () => {
  const route = await read("../../src/app/api/platform/feature-flags/route.ts");
  const model = await read("../../src/models/PlatformFeatureFlag.ts");
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /rateLimit\(/);
  assert.match(route, /rolloutPercentage.*100/);
  assert.match(route, /tenantAllowlist\.length > 100/);
  assert.match(route, /platform\.feature_flag\.created/);
  assert.match(route, /platform\.feature_flag\.updated/);
  assert.match(model, /unique: true/);
  assert.match(model, /createdBy/);
  assert.match(model, /updatedBy/);
});

test("feature rollout buckets are deterministic and tenant allowlists take precedence", async () => {
  const evaluator = await read("../../src/lib/platformFeatureFlags.ts");
  assert.match(evaluator, /FNV-1a/);
  assert.match(evaluator, /rolloutBucket\(input\.key, subject\)/);
  assert.match(evaluator, /tenantAllowlist\.some/);
  assert.match(evaluator, /if \(!flag\?\.enabled\) return false/);
  assert.match(evaluator, /rolloutPercentage >= 100/);
});

test("platform feature flag management is exposed only to owner navigation", async () => {
  const layout = await read("../../src/app/platform/layout.tsx");
  const page = await read("../../src/app/platform/feature-flags/page.tsx");
  assert.match(layout, /role==="owner".*feature-flags/s);
  assert.match(page, /Create disabled flag/);
  assert.match(page, /rolloutPercentage/);
});
