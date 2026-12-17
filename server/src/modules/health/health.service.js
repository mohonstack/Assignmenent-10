/**
 * Health check service — assembles the status report.
 * No secrets or connection strings are included in the payload.
 */
const env = require('../../config/env');
const { getDBStatus } = require('../../config/db');

const startedAt = Date.now();
// eslint-disable-next-line import/no-dynamic-require
const { version } = require('../../../package.json');

function getReport() {
  const dbStatus = getDBStatus();

  return {
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    service: 'blood-donation-api',
    version,
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString(),
    database: { status: dbStatus },
    system: {
      node: process.version,
      memoryUsageMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    },
  };
}

module.exports = { getReport };
