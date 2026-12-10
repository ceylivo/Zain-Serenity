import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/users/page.tsx", import.meta.url), "utf8");

test("admin user management checks API responses before mutating the displayed user state", async () => {
  assert.match(page, /if \(!res\.ok\) throw new Error\(data\.error/);
  assert.match(page, /if \(!Array\.isArray\(data\.data\)/);
  assert.match(page, /directoryTruncated/);
  const listRoute = await readFile(new URL("../../src/app/api/admin/users/route.ts", import.meta.url), "utf8");
  assert.match(listRoute, /\.limit\(500\)/);
  assert.match(listRoute, /truncated: total > 500/);
  assert.match(page, /if \(!response\.ok\) throw new Error\(body\.error/);
  assert.match(page, /finally \{\s*setDeleteLoading\(false\)/);
  assert.match(page, /role="alert"/);
});

test("platform user mutations audit changes, revoke credentials and protect the last owner", async () => {
  const route = await readFile(new URL("../../src/app/api/admin/users/[id]/route.ts", import.meta.url), "utf8");
  assert.match(route, /Only legacy role and verification status can be updated/);
  assert.match(route, /You cannot change your own legacy account role/);
  assert.match(route, /You cannot revoke your own platform-owner account/);
  assert.match(route, /body\.isVerified === false/);
  assert.match(route, /tokenVersion: 1/);
  assert.match(route, /resetTokenExpiry: 1/);
  assert.match(route, /The last active platform owner cannot be deactivated/);
  assert.match(route, /platform\.user\.updated/);
  assert.match(route, /platform\.user\.deactivated/);
});
