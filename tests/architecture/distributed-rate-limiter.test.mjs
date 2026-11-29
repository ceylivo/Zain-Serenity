import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const limiter = await readFile(new URL("../../src/lib/rateLimiter.ts", import.meta.url), "utf8");
const bucketModel = await readFile(new URL("../../src/models/RateLimitBucket.ts", import.meta.url), "utf8");
const authRoutes = await Promise.all([
  "forgot-password", "register", "reset-password",
].map((name) => readFile(new URL(`../../src/app/api/auth/${name}/route.ts`, import.meta.url), "utf8")));
const contactRoute = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");

test("abuse-sensitive routes use shared atomic MongoDB counters with TTL cleanup", () => {
  assert.match(limiter, /RateLimitBucket\.findOneAndUpdate/);
  assert.match(limiter, /\$inc: \{ count: 1 \}/);
  assert.match(limiter, /createHash\("sha256"\)/);
  assert.match(limiter, /rate_limit_key_window_unique/);
  assert.match(bucketModel, /unique: true/);
  assert.match(bucketModel, /expireAfterSeconds: 0/);
  for (const route of [...authRoutes, contactRoute]) assert.match(route, /await rateLimit\(/);
});
