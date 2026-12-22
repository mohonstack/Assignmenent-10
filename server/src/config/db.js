/**
 * MongoDB connection lifecycle.
 *
 * - Connects using env.DATABASE_URI (never hardcoded, never logged).
 * - Production: connection failure aborts the boot (fail fast).
 * - Development: server still boots (standby app) so /api/health can report
 *   the outage, and retries in the background until the database returns.
 */
const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');
const { ensureResolvableDns } = require('./dns');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

mongoose.set('strictQuery', true);

mongoose.connection.on('error', (err) => {
  logger.error(`MongoDB error: ${err.message}`);
});
mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected');
});
mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB reconnected');
});

/**
 * Establish the MongoDB connection.
 * @param {{exitOnError?: boolean}} [options]
 * @returns {Promise<import('mongoose').Connection|null>} connection or null when unavailable
 */
async function connectDB({ exitOnError = env.IS_PRODUCTION } = {}) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!env.DATABASE_URI) {
    logger.warn('DATABASE_URI is not set — skipping MongoDB connection (copy server/.env.example → server/.env).');
    return null;
  }

  try {
    await ensureResolvableDns();
    const connection = await mongoose.connect(env.DATABASE_URI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    logger.info(`MongoDB connected (db: ${connection.connection.name})`);
    return connection;
  } catch (error) {
    logger.error(`MongoDB connection failed: ${error.message}`);
    if (exitOnError) {
      logger.error('Aborting startup: DATABASE_URI must point to a reachable database in production.');
      process.exit(1);
    }
    if (env.IS_PRODUCTION) {
      throw error;
    }
    logger.warn('Continuing without a database connection — /api/health will report "disconnected".');
    return null;
  }
}

/** @returns {'connected'|'connecting'|'disconnected'|'disconnecting'|'unknown'} */
function getDBStatus() {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
}

function isDBConnected() {
  return mongoose.connection.readyState === 1;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB, getDBStatus, isDBConnected };
