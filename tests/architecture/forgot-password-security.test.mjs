import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/auth/forgot-password/route.ts", import.meta.url), "utf8");

test("forgot-password validates and normalizes untrusted email input", () => {
  assert.match(route, /Invalid JSON body/);
  assert.match(route, /typeof body !== "object" \|\| Array\.isArray\(body\)/);
  assert.match(route, /trim\(\)\.toLowerCase\(\)/);
  assert.match(route, /email\.length > 254/);
});

test("forgot-password uses a generic response and never leaves a failed-delivery token active", () => {
  assert.match(route, /GENERIC_RESPONSE/);
  assert.match(route, /User\.updateOne\(/);
  assert.match(route, /resetToken: resetTokenHash/);
  assert.match(route, /\$unset: \{ resetToken: 1, resetTokenExpiry: 1 \}/);
});

test("forgot-password escapes the reset URL before HTML interpolation", () => {
  assert.match(route, /safeResetUrl/);
  assert.match(route, /styledButton\(safeResetUrl,/);
  assert.match(route, /href=.*safeResetUrl/);
});

test("password recovery adds account-scoped throttling in addition to IP throttling", async () => {
  const forgotRoute = await readFile(new URL("../../src/app/api/auth/forgot-password/route.ts", import.meta.url), "utf8");
  const resetRoute = await readFile(new URL("../../src/app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
  assert.match(forgotRoute, /forgot-account:\$\{email\}/);
  assert.match(forgotRoute, /return NextResponse\.json\(GENERIC_RESPONSE\)/);
  assert.match(resetRoute, /reset-account:\$\{email\.trim\(\)\.toLowerCase\(\)\}/);
  assert.match(resetRoute, /15 \* 60_000/);
});
