/**
 * Server entry point.
 * Loads env config → connects MongoDB → starts HTTP server → handles shutdown.
 */
const env = require('./src/config/env');
const logger = require('./src/utils/logger');
const { connectDB, disconnectDB } = require('./src/config/db');
const { allowedOrigins } = require('./src/config/cors');

async function bootstrap() {
  logger.info(`Starting blood-donation-api [${env.NODE_ENV}]`);
  logger.debug('Environment (secrets redacted):', env.safeSummary());
  logger.info(
    `CORS allowed origins: ${allowedOrigins.length ? allowedOrigins.join(', ') : '(none configured — set CLIENT_URL)'}`
  );

  // connectDB() MUST come first: requiring ./src/app builds the Better Auth
  // instance, which touches MongoDB while setting up its adapter/indexes.
  await connectDB();

  const app = require('./src/app');

  const server = app.listen(env.PORT, () => {
    logger.info(`API ready → http://localhost:${env.PORT}`);
    logger.info(`Health check → GET http://localhost:${env.PORT}/api/health`);
  });

  const shutdown = (signal) => {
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
}

bootstrap().catch((err) => {
  logger.error(`Fatal startup error: ${err.message}`);
  process.exit(1);
});
