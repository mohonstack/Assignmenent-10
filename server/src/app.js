/**
 * Express application assembly (framework wiring only — no business logic).
 *
 * Order matters:
 *   cors → logging → Better Auth (needs the RAW body and the full
 *   "/api/auth/..." path) → body parsing → routes → 404 → error handler.
 *
 * NOTE: requiring this module builds the Better Auth instance, which touches
 * MongoDB during construction. connectDB() must therefore run first — see
 * server.js.
 */
const express = require('express');
const cors = require('cors');
const { getEsmDeps } = require('./lib/esm');
const { toNodeHandler } = getEsmDeps();

const env = require('./config/env');
const { corsOptions } = require('./config/cors');
const { auth } = require('./lib/better-auth');

const requestLogger = require('./middleware/requestLogger.middleware');
const notFound = require('./middleware/notFound.middleware');
const errorHandler = require('./middleware/error.middleware');

const healthRoutes = require('./modules/health/health.routes');
const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const donorsRoutes = require('./modules/donors/donors.routes');
const donationsRoutes = require('./modules/donations/donations.routes');
const statsRoutes = require('./modules/stats/stats.routes');
const fundingRoutes = require('./modules/funding/funding.routes');
const chatbotRoutes = require('./modules/chatbot/chatbot.routes');

// eslint-disable-next-line import/no-dynamic-require
const { version } = require('../package.json');

const app = express();

// Behind Render/Vercel/etc. proxies so req.protocol/secure are correct.
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(cors(corsOptions));
app.use(requestLogger);

// ── Better Auth ────────────────────────────────────────────────────────────
// Two constraints, both verified against better-auth@1.7.30:
//   1. It reads the raw request body itself, so it must run BEFORE
//      express.json() — otherwise the stream is already consumed.
//   2. Its router rejects any URL that does not start with the auth base
//      path ("/api/auth"), but Express's app.use('/api/auth', ...) trims that
//      prefix off req.url. So the handler is mounted un-pathed and filtered
//      by hand, leaving req.url untouched.
const AUTH_PREFIX = '/api/auth';
const authHandler = toNodeHandler(auth);

app.use((req, res, next) => {
  if (req.url !== AUTH_PREFIX && !req.url.startsWith(`${AUTH_PREFIX}/`)) {
    return next();
  }
  return authHandler(req, res).catch(next);
});

// ── Body parsing ───────────────────────────────────────────────────────────
// Registration and profile edits carry a base64 avatar, so /api/v1/auth and
// /api/v1/users need a larger limit than the rest of the API. body-parser
// skips a body it has already parsed, so the narrower parser never re-reads
// an auth/users request.
app.use('/api/v1/auth', express.json({ limit: '2mb' }));
app.use('/api/v1/users', express.json({ limit: '2mb' }));
app.use('/api/v1', express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Root banner (helps confirm the API base URL after deploy).
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Blood Donation API',
    data: {
      name: 'blood-donation-api',
      version,
      environment: env.NODE_ENV,
      health: '/api/health',
      auth: AUTH_PREFIX,
      v1: '/api/v1',
    },
  });
});

// ── Routes ────────────────────────────────────────────────────────────────
app.use('/api/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/donors', donorsRoutes);
// Donation request routes are defined with bare paths and mounted twice:
// primary (module convention) + the plan's /donation-requests alias.
app.use('/api/v1/donations/requests', donationsRoutes);
app.use('/api/v1/donation-requests', donationsRoutes);
app.use('/api/v1/stats', statsRoutes);
app.use('/api/v1/funding', fundingRoutes);
app.use('/api/v1/chatbot', chatbotRoutes);

// ── 404 → centralized error handler (must stay last) ─────────────────────
app.use(notFound);
app.use(errorHandler);

module.exports = app;
