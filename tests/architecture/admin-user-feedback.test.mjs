import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/users/page.tsx", import.meta.url), "utf8");

test("admin user management checks API responses before mutating the displayed user state", () => {
  assert.match(page, /if \(!res\.ok\) throw new Error\(data\.error/);
  assert.match(page, /if \(!Array\.isArray\(data\)\)/);
  assert.match(page, /if \(!response\.ok\) throw new Error\(body\.error/);
  assert.match(page, /finally \{\s*setDeleteLoading\(false\)/);
  assert.match(page, /role="alert"/);
});
