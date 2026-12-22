/**
 * Vercel Serverless Function entry point for the Express API.
 *
 * Loads ESM-only dependencies via dynamic import() (required on Vercel's
 * runtime), reuses a single MongoDB connection promise across warm invocations,
 * and delegates every incoming request to the Express app.
 */
const { connectDB, isDBConnected } = require('../src/config/db');
const { loadEsmDeps } = require('../src/lib/esm');

let connectionPromise = null;
let cachedApp = null;

async function ensureDB() {
  if (isDBConnected()) return;
  if (!connectionPromise) {
    connectionPromise = connectDB({ exitOnError: false }).finally(() => {
      connectionPromise = null;
    });
  }
  await connectionPromise;
}

async function getApp() {
  if (!cachedApp) {
    await loadEsmDeps();
    // Building the app constructs the Better Auth adapter, which touches the
    // database immediately — refuse to build it while disconnected so the
    // rejection surfaces here (503) instead of as an unhandled rejection.
    if (!isDBConnected()) {
      throw new Error('MongoDB is not connected');
    }
    cachedApp = require('../src/app');
  }
  return cachedApp;
}

module.exports = async (req, res) => {
  try {
    await ensureDB();
  } catch (err) {
    console.error('Failed to connect to database:', err.message);
    if (req.url && req.url.startsWith('/api/health')) {
      return res.status(503).json({
        success: false,
        message: 'Database connection unavailable',
        data: { status: 'degraded', database: { status: 'disconnected' } },
      });
    }
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
    });
  }

  let app;
  try {
    app = await getApp();
  } catch (err) {
    console.error('Failed to initialize API:', err);
    return res.status(500).json({
      success: false,
      message: 'API initialization failed',
    });
  }

  return app(req, res);
};
