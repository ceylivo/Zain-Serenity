import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const register = await readFile(new URL("../../src/app/api/auth/register/route.ts", import.meta.url), "utf8");
const verify = await readFile(new URL("../../src/app/api/auth/verify/route.ts", import.meta.url), "utf8");
const forgot = await readFile(new URL("../../src/app/api/auth/forgot-password/route.ts", import.meta.url), "utf8");
const reset = await readFile(new URL("../../src/app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
const auth = await readFile(new URL("../../src/app/api/auth/[...nextauth]/route.ts", import.meta.url), "utf8");
const userModel = await readFile(new URL("../../src/models/User.ts", import.meta.url), "utf8");
const emailTemplates = await readFile(new URL("../../src/lib/emailTemplates.ts", import.meta.url), "utf8");

test("new email verification tokens are hashed before persistence", () => {
  assert.ok(register.includes('crypto.createHash("sha256").update(verificationToken).digest("hex")'));
  assert.ok(register.includes("verificationToken: verificationTokenHash"));
  assert.ok(register.includes('verifyUrl.searchParams.set("email", email)'));
  assert.ok(register.includes("verificationEmail(name, verifyUrl.toString())"));
  assert.ok(emailTemplates.includes("export function verificationEmail(name: string, verifyUrl: string)"));
  assert.ok(emailTemplates.includes("const safeName = escapeEmailText(name)"));
  assert.ok(emailTemplates.includes("const safeVerifyUrl = escapeEmailText(verifyUrl)"));
});

test("email verification requires an unexpired token and consumes it atomically once", () => {
  assert.ok(verify.includes("verificationToken: { $in: [tokenHash, token] }"));
  assert.ok(verify.includes("verificationTokenExpiry: { $gt: Date.now() }"));
  assert.ok(verify.includes("isVerified: false"));
  assert.ok(verify.includes("User.findOneAndUpdate("));
  assert.ok(verify.includes("$unset: { verificationToken: 1, verificationTokenExpiry: 1 }"));
  assert.ok(verify.includes("__Secure-next-auth.session-token"));
});

test("password reset tokens are hashed at rest and expire after one hour", () => {
  assert.ok(forgot.includes('crypto.createHash("sha256").update(resetToken).digest("hex")'));
  assert.ok(forgot.includes("resetToken = resetTokenHash"));
  assert.ok(forgot.includes("Date.now() + 3600_000"));
});

test("password reset atomically consumes a valid token, changes password and increments session version", () => {
  assert.ok(reset.includes("resetToken: { $in: [tokenHash, token] }"));
  assert.ok(reset.includes("resetTokenExpiry: { $gt: Date.now() }"));
  assert.ok(reset.includes("User.findOneAndUpdate("));
  assert.ok(reset.includes("$set: { passwordHash }"));
  assert.ok(reset.includes("$inc: { tokenVersion: 1 }"));
  assert.ok(reset.includes("$unset: { resetToken: 1, resetTokenExpiry: 1 }"));
  assert.ok(reset.includes('rateLimit(`reset-'));
});

test("JWT sessions are invalidated when the persisted user token version changes", () => {
  assert.ok(userModel.includes("tokenVersion: { type: Number, default: 0, min: 0 }"));
  assert.ok(auth.includes("token.tokenVersion = user.tokenVersion ?? 0"));
  assert.ok(auth.includes("User.findById(token.id)"));
  assert.ok(auth.includes("token.sessionInvalidated = true"));
  assert.ok(auth.includes("user: undefined"));
});

test("verification and reset keep a legacy-token compatibility path during rollout", () => {
  assert.ok(verify.includes("$in: [tokenHash, token]"));
  assert.ok(reset.includes("$in: [tokenHash, token]"));
});
