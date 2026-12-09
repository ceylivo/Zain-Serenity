import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("blocked rate-limit requests create privacy-preserving hashed abuse signals", async () => {
  const limiter = await read("../../src/lib/rateLimiter.ts");
  const model = await read("../../src/models/PlatformAbuseSignal.ts");
  const page = await read("../../src/app/platform/abuse/page.tsx");
  assert.match(limiter, /if \(!ok\)/);
  assert.match(limiter, /createHmac\\("sha256", privacySecret\\)\\.update\\(subject\\)/);
  assert.match(limiter, /subjectHash/);
  assert.match(limiter, /30 \* 24 \* 60 \* 60_000/);
  assert.match(model, /subjectHash: \{ type: String, required: true/);
  assert.match(model, /expireAfterSeconds: 0/);
  assert.match(page, /raw IP addresses, email addresses and request bodies are not stored/);
});

test("abuse signal dashboard is platform-owner-only and never returns raw subject identifiers", async () => {
  const route = await read("../../src/app/api/platform/abuse/route.ts");
  const page = await read("../../src/app/platform/abuse/page.tsx");
  const layout = await read("../../src/app/platform/layout.tsx");
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /fingerprint: signal\.subjectHash\.slice\(0, 16\)/);
  assert.doesNotMatch(route, /ipAddress|emailAddress|requestBody/);
  assert.match(page, /subjectHash\.slice\(0,16\)/);
  assert.match(layout, /href:"\/platform\/abuse"/);
});
