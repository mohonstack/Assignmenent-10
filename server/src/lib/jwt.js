/**
 * JWT verification for Express API requests.
 *
 * The Better Auth `jwt` plugin signs with an asymmetric EdDSA key whose public
 * half is served at `GET /api/auth/jwks`. Its own `verifyJWT()` helper cannot
 * be reused here: it calls `getCurrentAuthEndpointContext()` and therefore only
 * runs inside a Better Auth endpoint.
 *
 * So Express verifies the way any OAuth resource server does: fetch the JWKS
 * (cached + rotation-aware by jose) and verify signature, issuer and audience.
 */
const { getEsmDeps } = require('./esm');
const { createRemoteJWKSet, jwtVerify } = getEsmDeps();

const env = require('../config/env');

// Must match the `jwt.issuer` / `jwt.audience` options in lib/better-auth.js.
const ISSUER = env.BETTER_AUTH_URL;
const AUDIENCE = env.BETTER_AUTH_URL;

let jwks = null;

function getJwks() {
  if (!jwks) {
    // Absolute path keeps this correct whether BETTER_AUTH_URL is an origin
    // ("http://localhost:5000") or already includes the auth base path.
    jwks = createRemoteJWKSet(new URL('/api/auth/jwks', env.BETTER_AUTH_URL));
  }
  return jwks;
}

/**
 * Verify a Better Auth access token.
 * @param {string} token raw JWT (without the "Bearer " prefix)
 * @returns {Promise<import('jose').JWTPayload>} decoded payload (`sub` = user id)
 * @throws {Error} when the token is invalid, expired, tampered with, or untrusted
 */
async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, getJwks(), {
    issuer: ISSUER,
    audience: AUDIENCE,
  });
  return payload;
}

/** Reset the cached JWKS — used by tests to force a re-fetch. */
function resetJwksCache() {
  jwks = null;
}

module.exports = { verifyAccessToken, resetJwksCache, ISSUER, AUDIENCE };
