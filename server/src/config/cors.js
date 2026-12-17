/**
 * CORS configuration for the frontend (development + production URLs).
 *
 * - Allowed origins come from CLIENT_URL (comma-separated) in .env.
 * * Development additionally allows http://localhost:3000.
 * - Requests without an Origin header (curl, server-to-server) are allowed.
 * - Unknown browser origins get no CORS headers → the browser blocks them.
 */
const env = require('./env');
const logger = require('../utils/logger');

const DEV_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

function getAllowedOrigins() {
  const origins = new Set(env.CLIENT_URLS);
  if (!env.IS_PRODUCTION) {
    for (const origin of DEV_ORIGINS) origins.add(origin);
  }
  return [...origins];
}

const allowedOrigins = getAllowedOrigins();
const allowAll = allowedOrigins.includes('*');

const corsOptions = {
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
  origin(origin, callback) {
    // No Origin header → curl, Postman, server-to-server calls.
    if (!origin || allowAll || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    logger.warn(`CORS blocked origin: ${origin}`);
    return callback(null, false);
  },
};

module.exports = { corsOptions, allowedOrigins };
