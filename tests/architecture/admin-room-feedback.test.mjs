import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/rooms/page.tsx", import.meta.url), "utf8");

test("legacy room management reports failed reads, updates and deletions instead of silently succeeding", () => {
  assert.match(page, /if \(!roomsRes\.ok \|\| !statsRes\.ok\)/);
  assert.match(page, /if \(!response\.ok\) throw new Error\("The room could not be deleted/);
  assert.match(page, /if \(!res\.ok\) throw new Error\("The room update was rejected/);
  assert.match(page, /role="alert"/);
  assert.match(page, /setError\(cause instanceof Error \? cause\.message/);
});
