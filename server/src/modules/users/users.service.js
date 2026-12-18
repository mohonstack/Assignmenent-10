/**
 * Users service — profile reads/updates and admin user management.
 *
 * User records live in Better Auth's `user` collection (no password on the
 * document — credentials live in `account`). Reads go through
 * auth.service.findUserById, which casts the BSON ObjectId and attaches a
 * string `id`; every response passes auth.service.sanitizeUser (field
 * whitelist) so no password material, session token or secret can leak.
 *
 * Authorization is enforced in the routes (requireAuth + requireRole) — and
 * additionally here for the two rules that are about *relationships* rather
 * than roles: nobody may block or promote themselves.
 */
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');
const { findUserById, sanitizeUser } = require('../auth/auth.service');
const { uploadImage } = require('../../lib/imagebb');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Fields a user may change about themselves (requirement: update name,
 * avatar, blood group, district, upazila — email stays read-only).
 * Anything not listed here is stripped from the payload, so `email`, `role`,
 * `status`, `password`, `donationCount`… can never be written by a client.
 */
const UPDATABLE_FIELDS = ['name', 'bloodGroup', 'district', 'upazila'];

function usersCollection() {
  return mongoose.connection.db.collection('user');
}

/** Escape regex metacharacters so search input is matched literally. */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toPublic(doc) {
  if (!doc) return null;
  return sanitizeUser({ ...doc, id: doc._id.toString() });
}

/**
 * Same-user check for the self-protection rules. Ids are compared
 * case-insensitively because a client may send upper- or lower-case hex for
 * the same ObjectId.
 */
function isSelf(id, actorId) {
  return Boolean(id && actorId) && String(id).toLowerCase() === String(actorId).toLowerCase();
}

// ── Profile (any authenticated user) ────────────────────────────────────────

/** GET /api/v1/users/me — the caller's own profile. */
async function getProfile(userId) {
  const user = await findUserById(userId);
  if (!user) throw ApiError.notFound('Account no longer exists');
  return sanitizeUser(user);
}

/**
 * PATCH /api/v1/users/me — update the caller's own profile.
 *
 * - Only UPDATABLE_FIELDS (+ avatar → ImageBB URL in `image`) are applied;
 *   `email` and every other field are silently ignored (read-only).
 * - The avatar is uploaded BEFORE anything is written: if ImageBB rejects it
 *   (or is not configured) the whole update fails and the profile is
 *   untouched, so a save is all-or-nothing.
 * - An empty effective update (e.g. only `email` was sent) returns the
 *   current profile with 200 — nothing to change, nothing changed.
 *
 * @returns {Promise<object>} the persisted profile
 */
async function updateProfile(userId, input) {
  const { avatar, ...fields } = input;

  const updates = {};
  for (const field of UPDATABLE_FIELDS) {
    if (fields[field] !== undefined) updates[field] = fields[field];
  }

  if (avatar) {
    const uploaded = await uploadImage(avatar);
    updates.image = uploaded.url;
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await usersCollection().updateOne(
      { _id: new mongoose.Types.ObjectId(userId) },
      { $set: updates }
    );
  }

  return getProfile(userId);
}

// ── Directory (admin / volunteer) ───────────────────────────────────────────

/**
 * GET /api/v1/users — list with search, filters and pagination.
 *
 * @param {object} query validated query string (all values still strings)
 * @returns {Promise<{users: object[], meta: object}>}
 */
async function listUsers(query = {}) {
  const page = Math.max(DEFAULT_PAGE, Number(query.page) || DEFAULT_PAGE);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(query.limit) || DEFAULT_LIMIT));

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.role) filter.role = query.role;
  if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [docs, total] = await Promise.all([
    usersCollection()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    usersCollection().countDocuments(filter),
  ]);

  return {
    users: docs.map(toPublic),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /api/v1/users/:id — one user (detail view). */
async function getUserById(id) {
  const user = await findUserById(id);
  if (!user) throw ApiError.notFound('User not found');
  return sanitizeUser(user);
}

// ── Admin actions ───────────────────────────────────────────────────────────

/**
 * PATCH /api/v1/users/:id/role — change a user's role (admin only).
 * Requirement: prevent users from promoting *themselves* → self changes are
 * refused even for an admin.
 *
 * @param {string} id target user id
 * @param {string} role new role
 * @param {string} actorId the admin performing the change (from req.user.id)
 */
async function changeRole(id, role, actorId) {
  if (isSelf(id, actorId)) {
    throw ApiError.forbidden('You cannot change your own role');
  }

  const existing = await findUserById(id);
  if (!existing) throw ApiError.notFound('User not found');

  await usersCollection().updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { role, updatedAt: new Date() } }
  );

  return getProfile(id);
}

/**
 * PATCH /api/v1/users/:id/status — block / unblock (admin only).
 * Self-blocking is refused (requirement: prevent users from blocking
 * themselves) — an admin cannot lock themselves out either.
 */
async function changeStatus(id, status, actorId) {
  if (isSelf(id, actorId)) {
    throw ApiError.forbidden('You cannot block or unblock yourself');
  }

  const existing = await findUserById(id);
  if (!existing) throw ApiError.notFound('User not found');

  await usersCollection().updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { status, updatedAt: new Date() } }
  );

  return getProfile(id);
}

module.exports = {
  UPDATABLE_FIELDS,
  getProfile,
  updateProfile,
  listUsers,
  getUserById,
  changeRole,
  changeStatus,
};
