/**
 * Donors service — anonymous donor search (DEVELOPMENT_PLAN.md §7.3).
 *
 * Collection: `user` (Better Auth's collection, raw driver — same style as
 * the users/stats modules).
 *
 * Privacy rules (requirement: "do not expose private information"):
 *   - only ACTIVE users are returned (blocked accounts disappear instantly)
 *   - the projection leaves out email, phone, role, status, ids, timestamps
 *     and every credential-related field — a donor card gets exactly
 *     {name, avatar, bloodGroup, district, upazila}
 *   - the avatar is only forwarded when it is a plain http(s) URL, so a
 *     stored base64 blob can never leak through this endpoint or bloat it
 *   - district/upazila match case-insensitively BUT exactly: profile fields
 *     are free text, so 'dhaka' finds 'Dhaka', while 'Dhak' matches nothing
 *
 * Authorization lives in the route (this endpoint is public by design).
 */
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 100;

function usersCollection() {
  return mongoose.connection.db.collection('user');
}

/** Escape regex metacharacters so search input is matched literally. */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Case-insensitive exact match (anchored — a prefix never matches). */
function exactMatch(value) {
  return new RegExp(`^${escapeRegex(String(value).trim())}$`, 'i');
}

/** Public donor card shape — the ONLY fields that ever leave the server. */
function toDonor(doc) {
  const avatar =
    typeof doc.avatar === 'string' && /^https?:\/\//i.test(doc.avatar.trim())
      ? doc.avatar.trim()
      : null;
  return {
    name: doc.name ?? null,
    avatar,
    bloodGroup: doc.bloodGroup ?? null,
    district: doc.district ?? null,
    upazila: doc.upazila ?? null,
  };
}

/**
 * GET /api/v1/donors — paginated search of active donors.
 *
 * @param {object} query validated query string (values still strings)
 * @returns {Promise<{donors: object[], meta: object}>}
 */
async function searchDonors(query = {}) {
  const db = mongoose.connection.db;
  if (!db) throw ApiError.internal('Database is not connected');

  const page = Math.max(DEFAULT_PAGE, Number(query.page) || DEFAULT_PAGE);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(query.limit) || DEFAULT_LIMIT));

  const filter = { status: 'active', bloodGroup: query.bloodGroup };
  if (query.district) filter.district = exactMatch(query.district);
  if (query.upazila) filter.upazila = exactMatch(query.upazila);

  const [docs, total] = await Promise.all([
    usersCollection()
      .find(filter, { projection: { name: 1, avatar: 1, bloodGroup: 1, district: 1, upazila: 1 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    usersCollection().countDocuments(filter),
  ]);

  return {
    donors: docs.map(toDonor),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

module.exports = { searchDonors };
