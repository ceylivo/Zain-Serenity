import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/auth/register/route.ts", import.meta.url), "utf8");

test("registration validates untrusted JSON, normalizes email and bounds inputs", () => {
  assert.match(route, /Invalid JSON body/);
  assert.match(route, /typeof body !== "object" \|\| Array\.isArray\(body\)/);
  assert.match(route, /trim\(\)\.toLowerCase\(\)/);
  assert.match(route, /email\.length > 254/);
  assert.match(route, /Buffer\.byteLength\(password, "utf8"\) > 72/);
});

test("registration safely handles duplicate races and verification email failures", () => {
  assert.match(route, /error\.code === 11000/);
  assert.match(route, /Unable to send verification email/);
  assert.match(route, /User\.deleteOne\(\{ _id: userId, isVerified: false, verificationToken: verificationTokenHash \}\)/);
});

test("registration escapes user-controlled email template content", () => {
  assert.match(route, /function escapeHtml\(/);
  assert.match(route, /escapeHtml\(name\)/);
  assert.match(route, /escapeHtml\(verifyUrl\.toString\(\)\)/);
});
