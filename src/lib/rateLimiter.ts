import "server-only";
import { createHash } from "node:crypto";
import dbConnect from "@/lib/dbConnect";
import RateLimitBucket from "@/models/RateLimitBucket";

let indexesReady: Promise<unknown[]> | undefined;

async function ensureIndexes() {
  indexesReady ??= Promise.all([
    RateLimitBucket.collection.createIndex({ key: 1, windowStart: 1 }, { unique: true, name: "rate_limit_key_window_unique" }),
    RateLimitBucket.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_expiry_ttl" }),
  ]);
  try {
    await indexesReady;
  } catch (error) {
    indexesReady = undefined;
    throw error;
  }
}

export async function rateLimit(
  key: string,
  limit = 5,
  windowMs = 60_000
): Promise<{ ok: boolean; remaining: number }> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Rate limit must be a positive integer.");
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new RangeError("Rate limit window must be a positive finite duration.");
  if (!key.trim()) throw new TypeError("Rate limit key must not be empty.");

  await dbConnect();
  await ensureIndexes();

  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const expiresAt = new Date(windowStart.getTime() + Math.max(windowMs * 2, 60_000));
  const digest = createHash("sha256").update(key).digest("hex");
  const filter = { key: digest, windowStart };

  let bucket;
  try {
    bucket = await RateLimitBucket.findOneAndUpdate(
      filter,
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after" },
    ).select("count").lean();
  } catch (error) {
    // Concurrent first requests can race on the unique (key, window) index.
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) throw error;
    bucket = await RateLimitBucket.findOneAndUpdate(
      filter,
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    ).select("count").lean();
  }

  if (!bucket) throw new Error("Rate limiter storage did not return a counter.");
  return {
    ok: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
  };
}
