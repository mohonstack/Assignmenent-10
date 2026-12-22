/**
 * Better Auth instance — single source of truth for authentication.
 *
 * Written against the INSTALLED version (better-auth@1.7.30). Verified from
 * its type definitions and source, not from memory:
 *
 *  - `mongodbAdapter(db, config)` takes a MongoDB `Db` handle as its FIRST
 *    argument (not an options object). The adapter captures that handle
 *    eagerly, but mongoose only exposes `connection.db` after connect(),
 *    hence the `lazyDb` delegate below — the adapter only ever calls
 *    `db.collection(...)`.
 *  - The `jwt` plugin (better-auth/plugins/jwt) signs with an EdDSA key pair
 *    stored (encrypted) in the `jwks` collection and publishes the public keys
 *    at `GET /api/auth/jwks`. Its `verifyJWT()` helper only works inside a
 *    Better Auth endpoint context, so Express verifies through the JWKS
 *    endpoint instead — see lib/jwt.js.
 *  - `user.additionalFields` extends the user record. `input: false` removes a
 *    field from the accepted input, so a client can never supply it.
 *  - `trustedOrigins` is REQUIRED for cross-origin browser requests that carry
 *    a session cookie, otherwise Better Auth answers 403 INVALID_ORIGIN.
 */
const { getEsmDeps } = require('./esm');
const { betterAuth, mongodbAdapter, jwt } = getEsmDeps();
const mongoose = require('mongoose');

const env = require('../config/env');
const { allowedOrigins } = require('../config/cors');
const logger = require('../utils/logger');

/**
 * Lazy MongoDB handle for the adapter.
 * Resolves `mongoose.connection.db` at query time, i.e. after connectDB().
 */
const lazyDb = {
  collection(name) {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('MongoDB is not connected — connectDB() must run before auth is used.');
    }
    return db.collection(name);
  },
};

const auth = betterAuth({
  // Explicit issuer/audience so Express verification (lib/jwt.js) matches
  // exactly what the plugin signs, regardless of how baseURL is derived.
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,

  // Browser origins allowed to send credentialed (cookie) requests.
  trustedOrigins: allowedOrigins,

  // Cross-origin deployments (e.g. separate *.vercel.app domains) require
  // SameSite=None; Secure so the session cookie is sent on credentialed calls.
  advanced: {
    defaultCookieAttributes: env.IS_PRODUCTION
      ? { sameSite: 'none', secure: true }
      : { sameSite: 'lax' },
  },

  database: mongodbAdapter(lazyDb),

  emailAndPassword: {
    enabled: true,
    // Requirement: no email verification, no password reset.
    requireEmailVerification: false,
    minPasswordLength: 8,
  },

  user: {
    additionalFields: {
      // `input: false` ⇒ never accepted from the client (requirement 11).
      role: { type: 'string', defaultValue: 'donor', input: false },
      status: { type: 'string', defaultValue: 'active', input: false },
      // Collected at registration, provided by the client.
      bloodGroup: { type: 'string', required: false },
      district: { type: 'string', required: false },
      upazila: { type: 'string', required: false },
      phone: { type: 'string', required: false },
      address: { type: 'string', required: false },
      // Maintained by the application, never client-writable.
      lastDonationDate: { type: 'date', required: false, input: false },
      donationCount: { type: 'number', defaultValue: 0, input: false },
      isFeaturedDonor: { type: 'boolean', defaultValue: false, input: false },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Server-side guarantee (requirement 3 + 11): every new account is an
        // active donor. Runs after input filtering, so it cannot be bypassed.
        before: async (user) => ({
          data: { ...user, role: 'donor', status: 'active' },
        }),
      },
    },
  },

  plugins: [
    jwt({
      jwt: {
        issuer: env.BETTER_AUTH_URL,
        audience: env.BETTER_AUTH_URL,
        expirationTime: env.AUTH_JWT_EXPIRATION,
        // Keep the token small: identity lives in `sub`, everything else is
        // re-read from the database on every request (see auth.middleware.js).
        definePayload: (session) => ({ role: session.user.role }),
      },
    }),
  ],
});

// `betterAuth()` builds the MongoDB adapter during construction (index
// setup runs right away), so `auth.$context` rejects when MongoDB is not
// reachable at that moment. Without a handler Node reports it as an
// unhandled promise rejection; this turns it into one clear log line.
// Requests awaiting the context still reject and flow through Express's
// centralized error handler as a 500.
if (auth.$context && typeof auth.$context.catch === 'function') {
  auth.$context.catch((err) => {
    logger.warn(`Better Auth initialization failed: ${err.message}`);
  });
}

module.exports = { auth };
