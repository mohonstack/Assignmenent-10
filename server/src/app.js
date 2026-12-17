/**
 * Express application assembly (framework wiring only — no business logic).
 * Order matters: cors → body parsing → logging → routes → 404 → error handler.
 */
const express = require('express');
const cors = require('cors');

const env = require('./config/env');
const { corsOptions } = require('./config/cors');

const requestLogger = require('./middleware/requestLogger.middleware');
const notFound = require('./middleware/notFound.middleware');
const errorHandler = require('./middleware/error.middleware');

const healthRoutes = require('./modules/health/health.routes');
const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const donationsRoutes = require('./modules/donations/donations.routes');
const fundingRoutes = require('./modules/funding/funding.routes');
const chatbotRoutes = require('./modules/chatbot/chatbot.routes');

// eslint-disable-next-line import/no-dynamic-require
const { version } = require('../package.json');

const app = express();

// Behind Render/Vercel/etc. proxies so req.protocol/secure are correct.
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(requestLogger);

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
      v1: '/api/v1',
    },
  });
});

// ── Routes ────────────────────────────────────────────────────────────────
app.use('/api/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/donations', donationsRoutes);
app.use('/api/v1/funding', fundingRoutes);
app.use('/api/v1/chatbot', chatbotRoutes);

// ── 404 → centralized error handler (must stay last) ─────────────────────
app.use(notFound);
app.use(errorHandler);

module.exports = app;
