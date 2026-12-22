/**
 * Authentication service — the only place that talks to Better Auth.
 *
 * Verified against better-auth@1.7.30 by calling the real API:
 *   auth.api.signUpEmail({ body, returnHeaders: true })
 *     → { headers: Headers, response: { token, user } }
 *   auth.api.getToken({ headers: <session cookies> })
 *     → { token: <JWT> }   (claims: sub, iss, aud, role, exp)
 *
 * The session cookie (Set-Cookie) keeps the user logged in across reloads;
 * the JWT is what Express API routes verify.
 */
const mongoose = require('mongoose');
const { getEsmDeps } = require('../../lib/esm');
const { fromNodeHeaders } = getEsmDeps();

const ApiError = require('../../utils/ApiError');
const logger = require('../../utils/logger');
const { auth } = require('../../lib/better-auth');
const { uploadImage } = require('../../lib/imagebb');

/**
 * Whitelist of fields allowed to leave the server. Better Auth stores no
 * password on the user record (credentials live in `account`), but an explicit
 * whitelist means a future field can never leak by accident (requirement 14).
 */
const PUBLIC_USER_FIELDS = [
  'id',
  'name',
  'email',
  'image',
  'emailVerified',
  'role',
  'status',
  'phone',
  'bloodGroup',
  'district',
  'upazila',
  'address',
  'lastDonationDate',
  'donationCount',
  'isFeaturedDonor',
  'createdAt',
  'updatedAt',
];

/** Project a user document down to the public whitelist. */
function sanitizeUser(user) {
  if (!user) return null;
  const safe = {};
  for (const field of PUBLIC_USER_FIELDS) {
    if (user[field] !== undefined) safe[field] = user[field];
  }
  return safe;
}

function isBlocked(user) {
  return user?.status === 'blocked';
}

/**
 * Load a user by id from Better Auth's `user` collection.
 * `_id` is stored as a BSON ObjectId (verified), so the id is cast explicitly.
 * @returns {Promise<object|null>} user with a string `id`, or null
 */
async function findUserById(id) {
  if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) return null;

  const doc = await mongoose.connection.db
    .collection('user')
    .findOne({ _id: new mongoose.Types.ObjectId(id) });

  if (!doc) return null;
  return { ...doc, id: doc._id.toString() };
}

/** Copy Better Auth's Set-Cookie headers onto the Express response. */
function forwardCookies(headers, res) {
  if (!headers || typeof headers.getSetCookie !== 'function') return 0;
  const setCookies = headers.getSetCookie();
  for (const cookie of setCookies) res.append('Set-Cookie', cookie);
  return setCookies.length;
}

/**
 * Rebuild a `name=value; name=value` Cookie header from Set-Cookie values,
 * so a response's cookies can be replayed against another Better Auth
 * endpoint (e.g. minting a JWT, or revoking a session we refuse to honour).
 */
function cookieHeaderFrom(headers) {
  if (!headers || typeof headers.getSetCookie !== 'function') return null;
  const setCookies = headers.getSetCookie();
  if (setCookies.length === 0) return null;
  return setCookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

/**
 * Exchange the freshly issued session cookies for a Better Auth JWT.
 * @returns {Promise<string|null>} JWT, or null when it cannot be minted
 */
async function mintJwt(headers) {
  const cookieHeader = cookieHeaderFrom(headers);
  if (!cookieHeader) return null;

  try {
    const { token } = await auth.api.getToken({
      headers: new Headers({ cookie: cookieHeader }),
    });
    return token ?? null;
  } catch (error) {
    // A failed mint must not fail the login itself — the session cookie is
    // still valid and the client can retry GET /api/auth/token.
    logger.warn(`JWT could not be minted: ${error.message}`);
    return null;
  }
}

/**
 * Invoke a Better Auth endpoint with `returnHeaders: true` and normalise the
 * shape it returns (`{ headers, response }`).
 */
async function callAuth(endpoint, args) {
  const result = await endpoint({ ...args, returnHeaders: true });
  const headers = result && result.headers instanceof Headers ? result.headers : null;
  const body = result && result.response !== undefined ? result.response : result;
  return { headers, body };
}

/** Drop null/undefined so optional fields are not sent as explicit nulls. */
function cleanBody(fields) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined && value !== null)
  );
}

/**
 * Register a new donor.
 * Avatar (base64) is uploaded to ImageBB first — the API key never leaves
 * the server — then Better Auth creates the account with the returned URL.
 *
 * @param {object} input validated registration payload
 * @param {import('express').Response} res used to forward the session cookie
 * @returns {Promise<{user: object|null, token: string|null}>}
 */
async function register(input, res) {
  const { avatar, ...fields } = input;

  let image;
  if (avatar) {
    const uploaded = await uploadImage(avatar);
    image = uploaded.url;
  }

  const { headers, body } = await callAuth(auth.api.signUpEmail, {
    body: cleanBody({ ...fields, ...(image ? { image } : {}) }),
  });

  forwardCookies(headers, res);
  const token = await mintJwt(headers);

  return { user: sanitizeUser(body.user), token };
}

/**
 * Sign in with email + password.
 * @returns {Promise<{user: object|null, token: string|null}>}
 */
async function login({ email, password }, res) {
  const { headers, body } = await callAuth(auth.api.signInEmail, {
    body: { email, password },
  });

  // Requirement 10: a blocked account must never receive credentials.
  // The password has already been verified above, so reporting the block only
  // to callers who typed the CORRECT password does not leak account existence
  // (a wrong password still gets the generic 401 from Better Auth).
  if (isBlocked(body?.user)) {
    const cookieHeader = cookieHeaderFrom(headers);
    if (cookieHeader) {
      // Revoke the session Better Auth just created — it must not outlive
      // this refusal.
      try {
        await auth.api.signOut({ headers: new Headers({ cookie: cookieHeader }) });
      } catch {
        /* best effort: the session would expire on its own anyway */
      }
    }
    throw ApiError.forbidden('Your account has been blocked');
  }

  forwardCookies(headers, res);
  const token = await mintJwt(headers);

  return { user: sanitizeUser(body.user), token };
}

/**
 * Sign out (revokes the session and clears the cookie).
 * Idempotent: signing out without a session still reports success.
 */
async function logout(req, res) {
  try {
    const { headers } = await callAuth(auth.api.signOut, {
      headers: fromNodeHeaders(req.headers),
    });
    forwardCookies(headers, res);
  } catch (error) {
    const status = error?.statusCode ?? error?.status;
    if (status !== 401 && status !== 'UNAUTHORIZED') throw error;
    // No active session → already logged out.
  }
  return { loggedOut: true };
}

module.exports = {
  register,
  login,
  logout,
  findUserById,
  sanitizeUser,
  isBlocked,
  PUBLIC_USER_FIELDS,
};
