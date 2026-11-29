import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const contact = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");

test("contact endpoint validates and bounds user input before sending mail", () => {
  assert.match(contact, /request\.json\(\)/);
  assert.match(contact, /cleanName\.length > 100/);
  assert.match(contact, /cleanEmail\.length > 254/);
  assert.match(contact, /cleanMessage\.length > 5000/);
  assert.match(contact, /rateLimit\(`contact-\$\{ip\}`, 5, 60_000\)/);
});

test("contact email HTML escapes user-controlled fields and keeps reply address out of headers", () => {
  assert.match(contact, /function escapeHtml/);
  assert.match(contact, /escapeHtml\(cleanName\)/);
  assert.match(contact, /escapeHtml\(cleanEmail\)/);
  assert.match(contact, /escapeHtml\(cleanMessage\)/);
  assert.match(contact, /replyTo: cleanEmail/);
  assert.doesNotMatch(contact, /subject:.*cleanName/);
});
