/**
 * Dynamic loader for ESM-only dependencies (better-auth, jose).
 *
 * Vercel's serverless Node loader rejects synchronous require() of .mjs
 * modules (ERR_REQUIRE_ESM). Call `await loadEsmDeps()` once during startup
 * (before requiring ./src/app), then read the cached exports via getEsmDeps().
 */
let loaded = null;
let loadPromise = null;

async function loadEsmDeps() {
  if (loaded) return loaded;
  if (!loadPromise) {
    loadPromise = Promise.all([
      import('better-auth'),
      import('better-auth/node'),
      import('better-auth/adapters/mongodb'),
      import('better-auth/plugins/jwt'),
      import('jose'),
    ])
      .then(([betterAuth, betterAuthNode, mongodbAdapter, jwtPlugin, jose]) => {
        loaded = {
          betterAuth: betterAuth.betterAuth,
          toNodeHandler: betterAuthNode.toNodeHandler,
          fromNodeHeaders: betterAuthNode.fromNodeHeaders,
          mongodbAdapter: mongodbAdapter.mongodbAdapter,
          jwt: jwtPlugin.jwt,
          createRemoteJWKSet: jose.createRemoteJWKSet,
          jwtVerify: jose.jwtVerify,
        };
        return loaded;
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

function getEsmDeps() {
  if (!loaded) {
    throw new Error('ESM dependencies not initialized — call await loadEsmDeps() first.');
  }
  return loaded;
}

module.exports = { loadEsmDeps, getEsmDeps };
