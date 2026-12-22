/**
 * Server entry point.
 * Loads env config → connects MongoDB → starts HTTP server → handles shutdown.
 *
 * Boot order matters: Better Auth builds its MongoDB adapter while ./src/app is
 * being required, so the app must not be assembled before the database is up.
 * In production connectDB() fails fast (process exits). In development the
 * server still listens when MongoDB is unreachable: a standby app serves
 * /api/health, every other route answers 503, and a retry loop swaps in the
 * full API the moment the connection succeeds — no restart required.
 */
const http = require('http');
const express = require('express');

const env = require('./src/config/env');
const logger = require('./src/utils/logger');
const { connectDB, disconnectDB, isDBConnected } = require('./src/config/db');
const { allowedOrigins } = require('./src/config/cors');
const { loadEsmDeps } = require('./src/lib/esm');

/** Delay between background MongoDB connection attempts (development). */
const DB_RETRY_MS = 5000;

let stopping = false;

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (timer.unref) timer.unref();
  });
}

/**
 * Serves /api/health (reports "disconnected") while MongoDB is down and
 * answers everything else with 503 instead of failing inside Better Auth.
 * @returns {import('express').Express}
 */
function createStandbyApp() {
  const standby = express();

  standby.get('/', (req, res) => {
    res.json({
      success: true,
      message: 'Blood Donation API (standby — database unavailable)',
      data: { status: 'degraded', database: { status: 'disconnected' } },
    });
  });
  standby.use('/api/health', require('./src/modules/health/health.routes'));
  standby.use((req, res) => {
    res.status(503).json({
      success: false,
      message: 'Database unavailable — the API is starting up. Check GET /api/health.',
      data: { status: 'degraded', database: { status: 'disconnected' } },
    });
  });

  return standby;
}

/**
 * Retry MongoDB until it connects, then assemble the real Express app
 * (this is what builds the Better Auth instance).
 * @returns {Promise<import('express').Express|null>} the ready app, or null on shutdown
 */
async function enableApiWhenReady() {
  let attempt = 0;

  while (!stopping) {
    await sleep(DB_RETRY_MS);
    if (stopping) return null;
    attempt += 1;

    let connection = null;
    try {
      connection = await connectDB({ exitOnError: false });
    } catch (err) {
      logger.error(`MongoDB retry failed: ${err.message}`);
    }

    if (!connection || !isDBConnected()) {
      if (attempt === 1 || attempt % 12 === 0) {
        logger.warn(
          `MongoDB still unavailable — standby mode continues, retrying every ${DB_RETRY_MS / 1000}s (attempt ${attempt}).`
        );
      }
      continue;
    }

    try {
      const app = require('./src/app');
      logger.info('MongoDB connected — full API (auth + routes) enabled.');
      return app;
    } catch (err) {
      logger.error(`MongoDB connected but building the API failed: ${err.message}`);
      // connectDB() returns immediately while the connection stays up, so the
      // next loop iteration simply retries the build.
    }
  }

  return null;
}

async function bootstrap() {
  logger.info(`Starting blood-donation-api [${env.NODE_ENV}]`);
  logger.debug('Environment (secrets redacted):', env.safeSummary());
  logger.info(
    `CORS allowed origins: ${allowedOrigins.length ? allowedOrigins.join(', ') : '(none configured — set CLIENT_URL)'}`
  );

  // ESM-only dependencies (better-auth, jose) must load before ./src/app.
  await loadEsmDeps();

  const connected = Boolean(await connectDB());

  // The database must be up before ./src/app is required — see file header.
  let app = connected ? require('./src/app') : createStandbyApp();

  const server = http.createServer((req, res) => app(req, res));

  const shutdown = (signal) => {
    stopping = true;
    logger.warn(`${signal} received — shutting down gracefully`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    // Force-exit if something hangs.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error(
      'Unhandled promise rejection:',
      reason instanceof Error ? reason.message : reason
    );
  });

  process.on('uncaughtException', (err) => {
    logger.error(`Uncaught exception: ${err.message}`);
    process.exit(1);
  });

  server.listen(env.PORT, () => {
    logger.info(`API ready → http://localhost:${env.PORT}`);
    logger.info(`Health check → GET http://localhost:${env.PORT}/api/health`);

    if (connected) return;

    logger.warn(
      'MongoDB is unavailable — serving /api/health only; every other route answers 503 until the database connects.'
    );
    enableApiWhenReady()
      .then((readyApp) => {
        if (readyApp) app = readyApp;
      })
      .catch((err) => {
        logger.error(`Standby recovery failed: ${err.message}`);
      });
  });
}

bootstrap().catch((err) => {
  logger.error(`Fatal startup error: ${err.message}`);
  process.exit(1);
});
