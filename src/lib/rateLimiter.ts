type RateRecord = { count: number; start: number };

const rateMap = new Map<string, RateRecord>();
const MAX_RATE_LIMIT_KEYS = 10_000;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

function pruneExpired(now: number, windowMs: number) {
  const threshold = now - Math.max(CLEANUP_INTERVAL_MS, windowMs);
  for (const [key, record] of rateMap) {
    if (record.start < threshold) rateMap.delete(key);
  }
}

function makeRoom(now: number, windowMs: number) {
  if (rateMap.size < MAX_RATE_LIMIT_KEYS) return;
  pruneExpired(now, windowMs);
  // Bound memory even during a high-cardinality request flood. Map insertion
  // order makes this deterministic; distributed enforcement belongs in a
  // shared store at deployment time, not this per-process fallback.
  while (rateMap.size >= MAX_RATE_LIMIT_KEYS) {
    const oldest = rateMap.keys().next();
    if (oldest.done) break;
    rateMap.delete(oldest.value);
  }
}

export function rateLimit(
  key: string,
  limit = 5,
  windowMs = 60_000
): { ok: boolean; remaining: number } {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("Rate limit must be a positive integer.");
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError("Rate limit window must be a positive finite duration.");
  }
  if (!key.trim()) {
    throw new TypeError("Rate limit key must not be empty.");
  }
  const now = Date.now();
  const record = rateMap.get(key);

  if (!record || now - record.start > windowMs) {
    if (!record) makeRoom(now, windowMs);
    rateMap.set(key, { count: 1, start: now });
    return { ok: true, remaining: Math.max(0, limit - 1) };
  }

  if (record.count >= limit) {
    return { ok: false, remaining: 0 };
  }

  record.count++;
  return { ok: true, remaining: Math.max(0, limit - record.count) };
}
