import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("rolling reporting windows validate input and use a deterministic reference instant", async () => {
  const source = await read("../../src/lib/dateWindows.ts");
  assert.match(source, /Number\.isInteger\(days\)/);
  assert.match(source, /days < 1 \|\| days > 3660/);
  assert.match(source, /now\.getTime\(\) - days \* 24 \* 60 \* 60 \* 1000/);
  assert.match(source, /getCurrentMonthStart\(now = new Date\(\)\)/);
});

test("platform overview counts unique visitors in MongoDB instead of materializing all visitor identifiers", async () => {
  const source = await read("../../src/app/platform/page.tsx");
  const adminUsers = await read("../../src/app/admin/(private)/users/page.tsx");
  assert.match(source, /getRollingWindowStart\(30\)/);
  assert.match(source, /\$group: \{ _id: "\$visitorId" \}/);
  assert.match(source, /\$count: "total"/);
  assert.doesNotMatch(source, /PlatformEvent\.distinct\("visitorId"/);
  assert.match(adminUsers, /getCurrentMonthStart\(\)/);
  assert.doesNotMatch(adminUsers, /const now = new Date\(\)/);
});

test("workspace insights cancel stale requests and render explicit empty states", async () => {
  const source = await read("../../src/app/workspace/insights/page.tsx");
  assert.match(source, /new AbortController\(\)/);
  assert.match(source, /controller\.abort\(\)/);
  assert.match(source, /No workspace access is available/);
  assert.match(source, /This workspace has no properties/);
  assert.match(source, /No property views were recorded/);
});
