/**
 * Secure environment configuration.
 *
 * - Loads .env exactly once (the real file is git-ignored; see .env.example).
 * - Fails fast in production when a required variable is missing.
 * - Never prints secret values: use safeSummary() for logging.
 */
const path = require('path');
const dotenv = require('dotenv');

// Explicit path first (works no matter where node is launched from),
// then the default cwd location as a fallback for root-level .env files.
dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });
dotenv.config({ quiet: true });

const NODE_ENV = (process.env.NODE_ENV || 'development').trim().toLowerCase();
const IS_PRODUCTION = NODE_ENV === 'production';
const IS_DEVELOPMENT = NODE_ENV === 'development';

/** Keys matching this pattern are redacted before any logging. */
const SECRET_KEY_PATTERN =
  /(secret|password|passwd|pwd|token|api[-_]?key|private[-_]?key|credential|database[-_]?uri|connection[-_]?string|mongo)/i;

function fail(message) {
  // Deliberately uses console directly to avoid a require cycle with utils/logger.
  console.error(`\n[env] FATAL: ${message}\n`);
  process.exit(1);
}

function read(name, { required = false, fallback = '' } = {}) {
  const raw = process.env[name];
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value) return value;
  if (required && IS_PRODUCTION) {
    fail(`Missing required variable "${name}" — see server/.env.example`);
  }
  if (required) {
    console.warn(`[env] "${name}" is not set — required before production deploy.`);
  }
  return fallback;
}

function readPort() {
  const raw = read('PORT', { fallback: '5000' });
  const port = Number.parseInt(raw, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.warn(`[env] Invalid PORT "${raw}" — falling back to 5000.`);
    return 5000;
  }
  return port;
}

function readBoolean(name, fallback) {
  const value = read(name).toLowerCase();
  if (!value) return fallback;
  if (['true', '1', 'yes'].includes(value)) return true;
  if (['false', '0', 'no'].includes(value)) return false;
  console.warn(`[env] Invalid boolean for "${name}" — using ${fallback}.`);
  return fallback;
}

function readList(name) {
  return read(name)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const LOG_LEVELS = ['error', 'warn', 'info', 'debug'];
const requestedLogLevel = read('LOG_LEVEL', {
  fallback: IS_PRODUCTION ? 'info' : 'debug',
}).toLowerCase();

const config = {
  NODE_ENV,
  IS_PRODUCTION,
  IS_DEVELOPMENT,
  PORT: readPort(),
  LOG_LEVEL: LOG_LEVELS.includes(requestedLogLevel) ? requestedLogLevel : 'info',

  // Database — required in production, optional (warned) in development.
  DATABASE_URI: read('DATABASE_URI', { required: true }),

  // CORS — comma-separated list of allowed frontend origins.
  CLIENT_URLS: readList('CLIENT_URL'),
  // Behind Render/Vercel/etc. proxies need this for correct protocol detection.
  TRUST_PROXY: readBoolean('TRUST_PROXY', IS_PRODUCTION),

  // Better Auth — secret is required (fails fast in production).
  BETTER_AUTH_SECRET: read('BETTER_AUTH_SECRET', { required: true }),
  BETTER_AUTH_URL: read('BETTER_AUTH_URL', {
    required: true,
    fallback: 'http://localhost:5000',
  }),
  // Access-token lifetime signed by the Better Auth JWT plugin.
  AUTH_JWT_EXPIRATION: read('AUTH_JWT_EXPIRATION', { fallback: '15m' }),

  // Secrets reserved for later stages (validated when those modules land).
  JWT_SECRET: read('JWT_SECRET'),
  IMAGEBB_API_KEY: read('IMAGEBB_API_KEY'),
  SSLCOMMERZ_STORE_ID: read('SSLCOMMERZ_STORE_ID'),
  SSLCOMMERZ_STORE_PASSWORD: read('SSLCOMMERZ_STORE_PASSWORD'),
  // SSLCommerz gateway base — sandbox by default (requirement: sandbox mode
  // first). Flip to https://securepay.sslcommerz.com only for live payments.
  SSLCOMMERZ_BASE_URL: read('SSLCOMMERZ_BASE_URL', {
    fallback: 'https://sandbox.sslcommerz.com',
  }),
  // Public URL of the FRONTEND — where the API sends the browser after a
  // callback has been processed (/funding?payment=…). The public API origin
  // itself (callback target + IPN listener) reuses BETTER_AUTH_URL.
  APP_BASE_URL: read('APP_BASE_URL', { fallback: 'http://localhost:3001' }),
  AI_API_KEY: read('AI_API_KEY'),
  // OpenAI-compatible chat-completions endpoint + model (any provider that
  // speaks the /chat/completions dialect works — OpenAI, Groq, OpenRouter…).
  // With no AI_API_KEY the chatbot serves its built-in educational fallback,
  // clearly identified as such in the UI.
  AI_BASE_URL: read('AI_BASE_URL', { fallback: 'https://api.openai.com/v1' }),
  AI_MODEL: read('AI_MODEL', { fallback: 'gpt-4o-mini' }),
  // Chatbot requests allowed per IP per minute (tunable without a redeploy;
  // the default 20 is far above human typing speed).
  CHAT_RATE_MAX: read('CHAT_RATE_MAX', { fallback: '20' }),
};

/**
 * Redacted view of the app's own config keys, safe to write to logs.
 * Only reports keys this module defines — never dumps the whole process.env.
 * @returns {Record<string, string>}
 */
config.safeSummary = function safeSummary() {
  const summary = {};
  for (const key of Object.keys(config)) {
    if (key === 'safeSummary') continue;
    const value = config[key];
    if (value === '' || value === undefined || value === null) {
      summary[key] = '(not set)';
    } else if (SECRET_KEY_PATTERN.test(key)) {
      summary[key] = '***REDACTED***';
    } else {
      summary[key] = String(value);
    }
  }
  return summary;
};

Object.freeze(config);
module.exports = config;
