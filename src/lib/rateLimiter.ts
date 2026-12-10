import "server-only";
import { createHash, createHmac } from "node:crypto";
import dbConnect from "@/lib/dbConnect";
import RateLimitBucket from "@/models/RateLimitBucket";
import PlatformAbuseSignal from "@/models/PlatformAbuseSignal";

let indexesReady: Promise<unknown[]> | undefined;

async function ensureIndexes() {
  indexesReady ??= Promise.all([
    RateLimitBucket.collection.createIndex({ key: 1, windowStart: 1 }, { unique: true, name: "rate_limit_key_window_unique" }),
    RateLimitBucket.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_expiry_ttl" }),
    PlatformAbuseSignal.collection.createIndex({ key: 1 }, { unique: true, name: "platform_abuse_signal_key_unique" }),
    PlatformAbuseSignal.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "platform_abuse_signal_expiry_ttl" }),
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
  const ok = bucket.count <= limit;
  if (!ok) {
    const separator = key.indexOf(":");
    const scope = (separator >= 0 ? key.slice(0, separator) : key).slice(0, 64);
    const subject = separator >= 0 ? key.slice(separator + 1) : key;
    const privacySecret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
    if (privacySecret) {
      const subjectHash = createHmac("sha256", privacySecret).update(subject).digest("hex");
      const signalKey = createHmac("sha256", privacySecret).update(scope + ":" + subjectHash).digest("hex");
      const signalTime = new Date(now);
      await PlatformAbuseSignal.findOneAndUpdate(
        { key: signalKey },
        { $inc: { blockedCount: 1 }, $set: { lastSeen: signalTime, expiresAt: new Date(now + 30 * 24 * 60 * 60_000) }, $setOnInsert: { scope, subjectHash, firstSeen: signalTime } },
        { upsert: true, returnDocument: "after" },
      ).catch(() => null);
    }
  }
  return { ok, remaining: Math.max(0, limit - bucket.count) };
}
