import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const contact = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");

test("contact endpoint validates and bounds user input before sending mail", () => {
  assert.match(contact, /request\.json\(\)/);
  assert.match(contact, /cleanName\.length > 100/);
  assert.match(contact, /cleanEmail\.length > 254/);
  assert.match(contact, /cleanMessage\.length > 5000/);
  assert.match(contact, /getTrustedClientIp\(request\.headers\)/);
  assert.match(contact, /rateLimit\(`contact-ip:\$\{ip\}`, 5, 60_000\)/);
});

test("contact email HTML escapes user-controlled fields and keeps reply address out of headers", () => {
  assert.match(contact, /function escapeHtml/);
  assert.match(contact, /escapeHtml\(cleanName\)/);
  assert.match(contact, /escapeHtml\(cleanEmail\)/);
  assert.match(contact, /escapeHtml\(cleanMessage\)/);
  assert.match(contact, /replyTo: cleanEmail/);
  assert.doesNotMatch(contact, /subject:.*cleanName/);
});

test("mail delivery uses the patched isolated Nodemailer 10 alias", async () => {
  const [register, forgot, adminBooking, authOptions, packageJson] = await Promise.all([
    readFile(new URL("../../src/app/api/auth/register/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../../src/app/api/auth/forgot-password/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../../src/app/api/admin/bookings/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../../src/app/api/auth/[...nextauth]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../../package.json", import.meta.url), "utf8").then(JSON.parse),
  ]);
  assert.match(contact, /from "nodemailer10"/);
  assert.match(register, /from "nodemailer10"/);
  assert.match(forgot, /from "nodemailer10"/);
  assert.match(adminBooking, /from "nodemailer10"/);
  assert.match(authOptions, /from "nodemailer10"/);
  assert.equal(packageJson.dependencies.nodemailer10, "npm:nodemailer@10.6.1");
  assert.equal(packageJson.dependencies.nodemailer, undefined);
});

test("npm install intentionally omits NextAuth's unused optional Nodemailer peer", async () => {
  const fs = await import("node:fs/promises");
  const npmrc = await fs.readFile(new URL("../../.npmrc", import.meta.url), "utf8");
  assert.match(npmrc, /NextAuth's optional EmailProvider Nodemailer peer is unused/);
  assert.match(npmrc, /legacy-peer-deps=true/);
});

test("contact form applies an account-scoped sender limit", async () => {
  const route = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");
  assert.match(route, /contact-sender:/);
});
