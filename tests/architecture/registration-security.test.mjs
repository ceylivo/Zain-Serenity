import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/auth/register/route.ts", import.meta.url), "utf8");
const resetRoute = await readFile(new URL("../../src/app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
const passwordPolicy = await readFile(new URL("../../src/lib/passwordPolicy.ts", import.meta.url), "utf8");
const emailTemplates = await readFile(new URL("../../src/lib/emailTemplates.ts", import.meta.url), "utf8");

test("registration validates untrusted JSON, normalizes email and bounds inputs", () => {
  assert.match(route, /Invalid JSON body/);
  assert.match(route, /typeof body !== "object" \|\| Array\.isArray\(body\)/);
  assert.match(route, /trim\(\)\.toLowerCase\(\)/);
  assert.match(route, /email\.length > 254/);
  assert.match(route, /validatePassword\(password\)/);
  assert.match(passwordPolicy, /Buffer\.byteLength\(password, "utf8"\)/);
});

test("registration safely handles duplicate races and verification email failures", () => {
  assert.match(route, /error\.code === 11000/);
  assert.match(route, /Unable to send verification email/);
  assert.match(route, /User\.deleteOne\(\{ _id: userId, isVerified: false, verificationToken: verificationTokenHash \}\)/);
});

test("registration escapes user-controlled email template content", () => {
  assert.match(route, /verificationEmail\(name, verifyUrl\.toString\(\)\)/);
  assert.match(emailTemplates, /export function verificationEmail/);
  assert.match(emailTemplates, /escapeEmailText\(name\)/);
  assert.match(emailTemplates, /escapeEmailText\(verifyUrl\)/);
});

test("registration and password reset enforce the same 12-character bcrypt-safe policy", () => {
  assert.match(route, /validatePassword\(password\)/);
  assert.match(resetRoute, /validatePassword\(newPassword\)/);
  assert.match(passwordPolicy, /PASSWORD_MIN_LENGTH = 12/);
  assert.match(passwordPolicy, /PASSWORD_MAX_UTF8_BYTES = 72/);
  assert.match(passwordPolicy, /Buffer\.byteLength\(password, "utf8"\)/);
  assert.match(passwordPolicy, /uppercase, lowercase, and a number/);
});

test("registration and reset forms communicate and enforce the server password policy", async () => {
  const registerPage = await readFile(new URL("../../src/app/register/RegisterContent.tsx", import.meta.url), "utf8");
  const resetPage = await readFile(new URL("../../src/app/reset-password/ResetPasswordContent.tsx", import.meta.url), "utf8");
  for (const page of [registerPage, resetPage]) {
    assert.match(page, /length < 12/);
    assert.match(page, /TextEncoder\(\)\.encode\(/);
    assert.match(page, /72 UTF-8 bytes/);
    assert.match(page, /uppercase, lowercase/);
  }
});

test("registration applies an account-scoped limit after email normalization", () => {
  assert.match(route, /register-account:/);
});
