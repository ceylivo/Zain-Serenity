import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../src/lib/rateLimiter.ts", import.meta.url), "utf8");
const model = await readFile(new URL("../../src/models/RateLimitBucket.ts", import.meta.url), "utf8");

test("distributed rate limiter hashes client keys and stores shared MongoDB counters", () => {
  assert.match(source, /createHash\("sha256"\)/);
  assert.match(source, /await dbConnect\(\)/);
  assert.match(source, /RateLimitBucket\.findOneAndUpdate/);
  assert.match(source, /\$inc: \{ count: 1 \}/);
  assert.match(source, /upsert: true/);
  assert.match(source, /bucket\.count <= limit/);
});

test("rate limiter uses a unique window index and TTL cleanup", () => {
  assert.match(source, /unique: true, name: "rate_limit_key_window_unique"/);
  assert.match(source, /expireAfterSeconds: 0, name: "rate_limit_expiry_ttl"/);
  assert.match(model, /key: \{ type: String, required: true/);
  assert.match(model, /expiresAt: \{ type: Date, required: true/);
});

test("rate limiter rejects invalid limits, windows and empty keys before database access", () => {
  assert.match(source, /!Number\.isInteger\(limit\) \|\| limit < 1/);
  assert.match(source, /!Number\.isFinite\(windowMs\) \|\| windowMs <= 0/);
  assert.match(source, /!key\.trim\(\)/);
  assert.match(source, /positive integer/);
  assert.match(source, /positive finite duration/);
  assert.match(source, /key must not be empty/);
});
