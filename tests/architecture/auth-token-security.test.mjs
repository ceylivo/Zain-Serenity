import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const register = await readFile(new URL("../../src/app/api/auth/register/route.ts", import.meta.url), "utf8");
const verify = await readFile(new URL("../../src/app/api/auth/verify/route.ts", import.meta.url), "utf8");
const forgot = await readFile(new URL("../../src/app/api/auth/forgot-password/route.ts", import.meta.url), "utf8");
const reset = await readFile(new URL("../../src/app/api/auth/reset-password/route.ts", import.meta.url), "utf8");

test("new email verification tokens are hashed before persistence", () => {
  assert.match(register, /crypto\.createHash\("sha256"\)\.update\(verificationToken\)\.digest\("hex"\)/);
  assert.match(register, /verificationToken: verificationTokenHash/);
  assert.match(register, /encodeURIComponent\(email\)/);
});

test("email verification requires an unexpired token and consumes it atomically once", () => {
  assert.match(verify, /verificationToken: \{ \$in: \[tokenHash, token\] \}/);
  assert.match(verify, /verificationTokenExpiry: \{ \$gt: Date\.now\(\) \}/);
  assert.match(verify, /isVerified: false/);
  assert.match(verify, /User\.findOneAndUpdate\([\s\S]*?\$unset: \{ verificationToken: 1, verificationTokenExpiry: 1 \}/);
  assert.match(verify, /__Secure-next-auth\.session-token/);
});

test("password reset tokens are hashed at rest and expire after one hour", () => {
  assert.match(forgot, /crypto\.createHash\("sha256"\)\.update\(resetToken\)\.digest\("hex"\)/);
  assert.match(forgot, /resetToken = resetTokenHash/);
  assert.match(forgot, /Date\.now\(\) \+ 3600_000/);
});

test("password reset atomically consumes a valid token and changes the password", () => {
  assert.match(reset, /resetToken: \{ \$in: \[tokenHash, token\] \}/);
  assert.match(reset, /resetTokenExpiry: \{ \$gt: Date\.now\(\) \}/);
  assert.match(reset, /User\.findOneAndUpdate\(/);
  assert.match(reset, /\$set: \{ passwordHash \}/);
  assert.match(reset, /\$unset: \{ resetToken: 1, resetTokenExpiry: 1 \}/);
  assert.match(reset, /rateLimit\(`reset-/);
});

test("verification and reset keep a legacy-token compatibility path during rollout", () => {
  assert.match(verify, /\$in: \[tokenHash, token\]/);
  assert.match(reset, /\$in: \[tokenHash, token\]/);
});
