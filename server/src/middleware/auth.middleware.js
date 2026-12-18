/**
 * Authentication middleware — verifies the Better Auth JWT on every request.
 *
 * Trust model (requirement 11):
 *   - The token is signed by Better Auth (EdDSA) and verified against the JWKS
 *     endpoint, so `sub` is server-issued and cannot be forged by the client.
 *   - role and status are NOT trusted from the token: they are re-read from
 *     the database on every request, so a role change or a block takes effect
 *     immediately instead of after the 15-minute token lifetime.
 *
 * Sets `req.user` to a sanitized user object (whitelist — never a password,
 * token or secret).
 */
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../lib/jwt');
const authService = require('../modules/auth/auth.service');

const BEARER_PREFIX = 'Bearer ';

/** Extract a Bearer token from the Authorization header. */
function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith(BEARER_PREFIX)) return null;
  const token = header.slice(BEARER_PREFIX.length).trim();
  return token || null;
}

const requireAuth = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw ApiError.unauthorized('Authentication required');
  }

  let payload;
  try {
    payload = await verifyAccessToken(token);
  } catch {
    // Signature, expiry, issuer, audience or JWKS mismatch — same message on
    // purpose so a caller cannot distinguish failure reasons.
    throw ApiError.unauthorized('Invalid or expired access token');
  }

  if (!payload?.sub) {
    throw ApiError.unauthorized('Invalid access token');
  }

  const user = await authService.findUserById(payload.sub);
  if (!user) {
    throw ApiError.unauthorized('Account no longer exists');
  }

  // Requirement 10: blocked users are rejected on every protected operation.
  if (authService.isBlocked(user)) {
    throw ApiError.forbidden('Your account has been blocked');
  }

  req.user = authService.sanitizeUser(user);
  return next();
});

module.exports = requireAuth;
module.exports.extractBearerToken = extractBearerToken;
