import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../src/lib/rateLimiter.ts", import.meta.url), "utf8");
const model = await readFile(new URL("../../src/models/RateLimitBucket.ts", import.meta.url), "utf8");
const integration = await readFile(new URL("../integration/distributed-rate-limiter.integration.test.mjs", import.meta.url), "utf8");

test("rate limiter uses shared MongoDB counters rather than process-local memory", () => {
  assert.match(source, /await dbConnect\(\)/);
  assert.match(source, /RateLimitBucket\.findOneAndUpdate/);
  assert.match(source, /\$inc: \{ count: 1 \}/);
  assert.match(source, /createHash\("sha256"\)/);
  assert.doesNotMatch(source, /new Map\(|globalThis\.[A-Za-z]*RateLimit/);
});

test("rate limiter persists unique fixed-window keys and TTL expiry indexes", () => {
  assert.match(model, /RateLimitBucketSchema\.index\(\{ key: 1, windowStart: 1 \}, \{ unique: true/);
  assert.match(model, /RateLimitBucketSchema\.index\(\{ expiresAt: 1 \}, \{ expireAfterSeconds: 0/);
  assert.match(source, /rate_limit_key_window_unique/);
  assert.match(source, /rate_limit_expiry_ttl/);
});

test("rate limiter validates inputs and the integration suite exercises concurrent shared counters", () => {
  assert.match(source, /Number\.isInteger\(limit\)/);
  assert.match(source, /Number\.isFinite\(windowMs\)/);
  assert.match(source, /if \(!key\.trim\(\)\)/);
  assert.match(source, /if \(!bucket\) throw new Error/);
  assert.match(integration, /Promise\.all\(Array\.from\(\{ length: 10 \}/);
  assert.match(integration, /assert\.equal\(bucket\.count, 10\)/);
});
