import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("legacy admin role never implies platform owner privileges", async () => {
  const access = await read("../../src/lib/platformAccess.ts");
  const auth = await read("../../src/app/api/auth/[...nextauth]/route.ts");
  assert.doesNotMatch(access, /user\.role\s*===\s*["']admin["']\s*\)\s*return\s*["']owner["']/);
  assert.doesNotMatch(auth, /role\s*===\s*["']admin["']\s*\?\s*["']owner["']/);
  assert.match(access, /user\.platformRole\s*===\s*["']owner["']/);
});

test("credentials login has a normalized account-scoped attempt budget", async () => {
  const auth = await read("../../src/app/api/auth/[...nextauth]/route.ts");
  assert.match(auth, /credentials\.email\.trim\(\)\.toLowerCase\(\)/);
  assert.match(auth, /auth-login-account:/);
  assert.match(auth, /rateLimit\([^\n]+10,\s*15\s*\*\s*60_000/);
});

test("OAuth provider is registered only when both credentials are configured", async () => {
  const auth = await read("../../src/app/api/auth/[...nextauth]/route.ts");
  assert.match(auth, /process\.env\.GOOGLE_CLIENT_ID\s*&&\s*process\.env\.GOOGLE_CLIENT_SECRET/);
});

test("authentication IP throttling ignores spoofable forwarded-for values", async () => {
  const proxy = await read("../../src/proxy.ts");
  const ip = await read("../../src/lib/trustedClientIp.ts");
  assert.match(proxy, /getTrustedClientIp\(req\.headers\)/);
  assert.doesNotMatch(proxy, /x-forwarded-for/);
  assert.match(ip, /headers\.get\("x-real-ip"\)/);
  assert.match(ip, /isIP\(value\)/);
  assert.doesNotMatch(ip, /x-forwarded-for/);
});

test("anonymous analytics enforces a source-IP budget independent of visitor IDs", async () => {
  const events = await read("../../src/app/api/platform/events/route.ts");
  assert.match(events, /platform-event-ip:/);
  assert.match(events, /platform-event-visitor:/);
  assert.match(events, /getTrustedClientIp\(request\.headers\)/);
});
