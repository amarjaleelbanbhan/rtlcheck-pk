/**
 * Fixed-window in-memory rate limiter.
 *
 * Limitation: on serverless platforms each instance has its own memory, so
 * this is best-effort abuse protection, not a hard global quota. The Gemini
 * project quota remains the real upper bound.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
/** Hard cap on tracked keys; oldest entries are evicted first (Map keeps insertion order). */
export const MAX_BUCKETS = 10_000;

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.delete(key); // re-insert at the end so eviction order follows recency
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > MAX_BUCKETS) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      for (const k of buckets.keys()) {
        if (buckets.size <= MAX_BUCKETS) break;
        buckets.delete(k);
      }
    }
    return { ok: true, retryAfterS: 0 };
  }
  if (b.count >= limit) return { ok: false, retryAfterS: Math.ceil((b.resetAt - now) / 1000) };
  b.count++;
  return { ok: true, retryAfterS: 0 };
}

export function resetRateLimits() {
  buckets.clear();
}

export function bucketCount() {
  return buckets.size;
}
