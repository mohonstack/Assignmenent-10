/**
 * Minimal leveled logger (no external dependency).
 * Format: [ISO-timestamp] LEVEL  message  meta
 *
 * Never log request bodies or secrets here — pass redacted data only.
 */
const env = require('../config/env');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

function write(level, message, meta) {
  if (LEVELS[level] > LEVELS[env.LOG_LEVEL]) return;

  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] ${level.toUpperCase().padEnd(5)}`;
  const line = `${prefix} ${message}`;

  const sink =
    level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;

  if (meta !== undefined) sink(line, meta);
  else sink(line);
}

const logger = {
  error: (message, meta) => write('error', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  info: (message, meta) => write('info', message, meta),
  debug: (message, meta) => write('debug', message, meta),
};

module.exports = logger;
