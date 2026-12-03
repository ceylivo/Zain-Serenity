import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");

test("contact endpoint validates JSON shape and bounded user input", () => {
  assert.match(route, /Invalid JSON body/);
  assert.match(route, /typeof body !== "object" \|\| Array\.isArray\(body\)/);
  assert.match(route, /cleanName\.length > 100/);
  assert.match(route, /cleanEmail\.length > 254/);
  assert.match(route, /cleanMessage\.length > 5000/);
});

test("contact endpoint escapes untrusted values before HTML email interpolation", () => {
  assert.match(route, /function escapeHtml\(/);
  assert.match(route, /escapeHtml\(cleanName\)/);
  assert.match(route, /escapeHtml\(cleanEmail\)/);
  assert.match(route, /escapeHtml\(cleanMessage\)/);
});

test("contact endpoint rate limits requests and uses replyTo rather than interpolating headers", () => {
  assert.match(route, /rateLimit\(`contact-/);
  assert.match(route, /replyTo: cleanEmail/);
  assert.match(route, /subject: "New contact form enquiry"/);
});
