/**
 * Basic request logging for successful responses: METHOD status duration path.
 * 4xx/5xx are logged once, with context, by the centralized error handler —
 * logging them here too would duplicate every error line.
 * Bodies are intentionally never logged (they may contain passwords).
 */
const logger = require('../utils/logger');

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    if (res.statusCode >= 400) return;

    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    logger.info(
      `${req.method} ${res.statusCode} ${durationMs.toFixed(1)}ms ${req.originalUrl}`
    );
  });

  next();
}

module.exports = requestLogger;
