/**
 * Dependency-free in-memory sliding-window rate limiter.
 *
 * Usage:
 *   const limit = createRateLimit({ windowMs: 60_000, max: 20 });
 *   router.post('/chat', limit, controller.chat);
 *
 * Tracks request timestamps per key (defaults to the client IP) inside a
 * Map; expired entries are swept lazily (no timers → nothing keeps the
 * process alive). Over the limit → 429 with a Retry-After header.
 *
 * Deliberately basic: a single-process counter is enough for this app —
 * swap in a shared store (Redis) if the API is ever scaled horizontally.
 */
const ApiError = require('../utils/ApiError');

/**
 * @param {object} [options]
 * @param {number} [options.windowMs] window length in ms (default 60s)
 * @param {number} [options.max] allowed requests per window (default 20)
 * @param {(req) => string} [options.keyFn] bucket key (default req.ip)
 * @param {string} [options.message] 429 message shown to the client
 * @returns {import('express').RequestHandler}
 */
function createRateLimit({ windowMs = 60_000, max = 20, keyFn, message } = {}) {
  const buckets = new Map(); // key → [timestamps inside the window]
  let sweepAt = 0;

  return function rateLimit(req, res, next) {
    const now = Date.now();

    // Lazy sweep once per window: drop buckets whose stamps all expired.
    if (now > sweepAt) {
      sweepAt = now + windowMs;
      for (const [key, stamps] of buckets) {
        if (stamps.every((t) => now - t >= windowMs)) buckets.delete(key);
      }
    }

    const key = keyFn ? keyFn(req) : req.ip || 'unknown';
    const stamps = (buckets.get(key) || []).filter((t) => now - t < windowMs);

    if (stamps.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - stamps[0])) / 1000));
      res.set('Retry-After', String(retryAfter));
      return next(
        new ApiError(
          429,
          message || 'Too many requests — please wait a moment and try again.'
        )
      );
    }

    stamps.push(now);
    buckets.set(key, stamps);
    return next();
  };
}

module.exports = createRateLimit;
