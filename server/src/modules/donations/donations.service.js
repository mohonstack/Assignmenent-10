/**
 * Donations service — donation request lifecycle.
 *
 * Collection: `donation_requests` (raw driver, same style as the users
 * module — Better Auth owns the connection, we own our own collections).
 *
 * Rules enforced here (in addition to requireAuth/requireRole in the routes):
 *   1.  create always stores donationStatus 'pending'
 *   2.  blocked users never reach the service (requireAuth rejects them)
 *   3.  donors manage only their own requests (owner check below)
 *   4.  admins bypass the owner check
 *   5.  volunteers get read + status transitions only (no owner bypass →
 *       field edits and deletes are refused unless they own the request)
 *   6.  accept: pending → inprogress, any authenticated active user
 *   7.  done / cancel from inprogress: the ASSIGNED donor (acceptedBy) or
 *       staff; cancel from pending: the requester or staff
 *   8.  accept is a single atomic findOneAndUpdate on {status:'pending'} —
 *       a second concurrent accept matches nothing → 409
 *   10. requesterId / requesterEmail / acceptedBy always come from the
 *       server; client-supplied values are stripped (whitelist below)
 *
 * On done the assigned donor's donationCount is incremented and
 * lastDonationDate set (DEVELOPMENT_PLAN.md §7.4).
 */
const mongoose = require('mongoose');

const ApiError = require('../../utils/ApiError');
const logger = require('../../utils/logger');
const { STATUSES, normalizeStatus } = require('./donations.validation');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Content fields a client may write on create/update. Everything else is
 * either server-owned (requesterId, requesterEmail, acceptedBy,
 * donationStatus, timestamps) or ignored.
 */
const UPDATABLE_FIELDS = [
  'requesterName',
  'recipientName',
  'recipientDistrict',
  'recipientUpazila',
  'hospitalName',
  'fullAddress',
  'bloodGroup',
  'donationDate',
  'donationTime',
  'requestMessage',
];

function requestsCollection() {
  return mongoose.connection.db.collection('donation_requests');
}

function usersCollection() {
  return mongoose.connection.db.collection('user');
}

function objectId(id) {
  return new mongoose.Types.ObjectId(id);
}

/** Plan §4.3 indexes — created once, lazily, failures are logged not fatal. */
let indexesReady = null;
function ensureIndexes() {
  if (!indexesReady) {
    indexesReady = requestsCollection()
      .createIndexes([
        { key: { donationStatus: 1, bloodGroup: 1, recipientDistrict: 1 } },
        { key: { requesterId: 1, createdAt: -1 } },
        { key: { createdAt: -1 } },
      ])
      .catch((err) => logger.warn(`donation_requests indexes: ${err.message}`));
  }
  return indexesReady;
}

/** Escape regex metacharacters so search input is matched literally. */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Public JSON shape: string ids, no _id. */
function toPublic(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return {
    ...rest,
    id: _id ? _id.toString() : null,
    requesterId: doc.requesterId ? doc.requesterId.toString() : null,
    acceptedBy: doc.acceptedBy ? doc.acceptedBy.toString() : null,
  };
}

function isSelf(id, actorId) {
  return Boolean(id && actorId) && String(id).toLowerCase() === String(actorId).toLowerCase();
}

/** True when the actor may manage (edit/delete) this request: owner or admin. */
function canManage(actor, doc) {
  return actor.role === 'admin' || isSelf(doc.requesterId, actor.id);
}

/**
 * Reject impossible calendar dates (regex only checks the shape, e.g.
 * 2026-02-30 passes the pattern — and V8 rolls it over to 2026-03-02
 * instead of returning NaN, so the parts must be checked explicitly).
 */
function assertRealDate(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const valid = (() => {
    if (!parts || Number.isNaN(Date.parse(value))) return false;
    const [, y, m, d] = parts.map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  })();
  if (!valid) {
    throw ApiError.badRequest('Validation failed', ['donationDate must be a valid calendar date']);
  }
}

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : value;
}

// ── Create ──────────────────────────────────────────────────────────────────

/**
 * POST /api/v1/donations/requests — requirement 1 (default pending) and
 * requirement 10 (ownership from the token, never the body).
 */
async function createRequest(actor, input) {
  await ensureIndexes();

  assertRealDate(input.donationDate);

  const now = new Date();
  const doc = {
    // Server-owned identity — hostile body values are dropped.
    requesterId: objectId(actor.id),
    requesterName: trimmed(input.requesterName) || actor.name,
    requesterEmail: actor.email,

    recipientName: trimmed(input.recipientName),
    recipientDistrict: trimmed(input.recipientDistrict),
    recipientUpazila: trimmed(input.recipientUpazila),
    hospitalName: trimmed(input.hospitalName),
    fullAddress: trimmed(input.fullAddress),
    bloodGroup: input.bloodGroup,
    donationDate: input.donationDate,
    donationTime: input.donationTime,
    requestMessage: trimmed(input.requestMessage) || '',

    donationStatus: 'pending', // requirement 1 — never taken from the client
    acceptedBy: null,
    acceptedByName: null,
    acceptedByEmail: null,

    createdAt: now,
    updatedAt: now,
  };

  const result = await requestsCollection().insertOne(doc);
  return toPublic({ ...doc, _id: result.insertedId });
}

// ── Reads ───────────────────────────────────────────────────────────────────

/** GET /:id — any authenticated user may view a request (staff included). */
async function getRequest(id) {
  const doc = await requestsCollection().findOne({ _id: objectId(id) });
  if (!doc) throw ApiError.notFound('Donation request not found');
  return toPublic(doc);
}

function buildFilter(query = {}, requesterId = null) {
  const filter = {};
  if (requesterId) filter.requesterId = objectId(requesterId);

  const status = query.donationStatus ?? query.status;
  if (status) filter.donationStatus = normalizeStatus(status);
  if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ recipientName: rx }, { hospitalName: rx }, { requesterName: rx }];
  }
  return filter;
}

async function runList(filter, query = {}) {
  const page = Math.max(DEFAULT_PAGE, Number(query.page) || DEFAULT_PAGE);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(query.limit) || DEFAULT_LIMIT));

  const [docs, total] = await Promise.all([
    requestsCollection()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    requestsCollection().countDocuments(filter),
  ]);

  return {
    requests: docs.map(toPublic),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET / — all requests (route: volunteer, admin). */
async function listRequests(query) {
  await ensureIndexes();
  return runList(buildFilter(query), query);
}

/** GET /mine — only the caller's own requests, whatever their role. */
async function listMine(userId, query) {
  await ensureIndexes();
  return runList(buildFilter(query, userId), query);
}

/**
 * GET /public — anonymous list of OPEN (pending) requests for the website.
 *
 * Privacy first: only the fields the public cards actually display leave the
 * server. Requester identity/contact details, the full street address and
 * the free-text message are never projected, and the status filter is hard
 * coded to 'pending' (query params cannot widen it).
 *
 * Sorted soonest-needed first (donationDate is a lexicographically
 * sortable 'YYYY-MM-DD' string), ties broken newest-first.
 */
const PUBLIC_PROJECTION = {
  recipientName: 1,
  recipientDistrict: 1,
  recipientUpazila: 1,
  hospitalName: 1,
  bloodGroup: 1,
  donationDate: 1,
  donationTime: 1,
  createdAt: 1,
};

async function listPublic(query = {}) {
  await ensureIndexes();

  const page = Math.max(DEFAULT_PAGE, Number(query.page) || DEFAULT_PAGE);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(query.limit) || DEFAULT_LIMIT));

  const filter = { donationStatus: 'pending' };
  if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;

  const [docs, total] = await Promise.all([
    requestsCollection()
      .find(filter, { projection: PUBLIC_PROJECTION })
      .sort({ donationDate: 1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    requestsCollection().countDocuments(filter),
  ]);

  return {
    requests: docs.map((doc) => ({
      id: doc._id.toString(),
      recipientName: doc.recipientName ?? null,
      recipientDistrict: doc.recipientDistrict ?? null,
      recipientUpazila: doc.recipientUpazila ?? null,
      hospitalName: doc.hospitalName ?? null,
      bloodGroup: doc.bloodGroup ?? null,
      donationDate: doc.donationDate ?? null,
      donationTime: doc.donationTime ?? null,
      createdAt: doc.createdAt ?? null,
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

// ── Update / delete (owner or admin — rules 3, 4, 5) ────────────────────────

/**
 * PATCH /:id — content fields only. donationStatus / requesterId /
 * requesterEmail / acceptedBy in the body are ignored (rule 10 + status has
 * its own endpoints). Empty effective payload → 200 with the request
 * unchanged, matching the profile PATCH behaviour.
 */
async function updateRequest(id, actor, input) {
  const doc = await requestsCollection().findOne({ _id: objectId(id) });
  if (!doc) throw ApiError.notFound('Donation request not found');

  if (!canManage(actor, doc)) {
    throw ApiError.forbidden('You can only manage your own donation requests');
  }

  if (input.donationDate !== undefined) assertRealDate(input.donationDate);

  const updates = {};
  for (const field of UPDATABLE_FIELDS) {
    if (input[field] !== undefined) updates[field] = trimmed(input[field]);
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await requestsCollection().updateOne({ _id: doc._id }, { $set: updates });
  }

  const fresh = await requestsCollection().findOne({ _id: doc._id });
  return toPublic(fresh);
}

/** DELETE /:id — owner or admin (volunteers can't delete, rule 5). */
async function deleteRequest(id, actor) {
  const doc = await requestsCollection().findOne({ _id: objectId(id) });
  if (!doc) throw ApiError.notFound('Donation request not found');

  if (!canManage(actor, doc)) {
    throw ApiError.forbidden('You can only manage your own donation requests');
  }

  await requestsCollection().deleteOne({ _id: doc._id });
  return { deleted: true };
}

// ── Status transitions (rules 6–8 + exact transition table) ─────────────────

/**
 * Single entry point for accept / done / cancel / generic status updates.
 * Keeps the transition rules in one place so every endpoint behaves the same.
 *
 * @param {string} id request id
 * @param {{id:string, role:string, name:string}} actor authenticated user
 * @param {string} target canonical status (already normalised)
 */
async function setStatus(id, actor, target) {
  switch (target) {
    case 'inprogress':
      return acceptRequest(id, actor);
    case 'done':
      return markDone(id, actor);
    case 'canceled':
      return cancelRequest(id, actor);
    default:
      throw ApiError.badRequest('Validation failed', ['donationStatus has an invalid format']);
  }
}

/**
 * Accept — pending → inprogress (rule 6), any authenticated active user.
 * Rule 8: ONE atomic update filtered on donationStatus:'pending'. A second
 * acceptor (even a concurrent one) matches nothing → 409, never a double
 * assignment.
 */
async function acceptRequest(id, actor) {
  const updated = await requestsCollection().findOneAndUpdate(
    { _id: objectId(id), donationStatus: 'pending' },
    {
      $set: {
        donationStatus: 'inprogress',
        // Identity of the assigned donor comes from the verified token —
        // shown on the detail page while the request is inprogress.
        acceptedBy: objectId(actor.id),
        acceptedByName: actor.name || null,
        acceptedByEmail: actor.email || null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  const doc = unwrap(updated);
  if (!doc) {
    const existing = await requestsCollection().findOne({ _id: objectId(id) });
    if (!existing) throw ApiError.notFound('Donation request not found');
    throw ApiError.conflict('This request is no longer pending — another donor may have accepted it');
  }
  return toPublic(doc);
}

/**
 * Mark done — inprogress → done (rule 7: the assigned donor, plus staff per
 * rules 4/5). Also credits the assigned donor (plan §7.4).
 */
async function markDone(id, actor) {
  const doc = await requestsCollection().findOne({ _id: objectId(id) });
  if (!doc) throw ApiError.notFound('Donation request not found');
  if (doc.donationStatus !== 'inprogress') {
    throw ApiError.conflict('Only an in-progress request can be marked as done');
  }

  const assigned = doc.acceptedBy && isSelf(doc.acceptedBy, actor.id);
  const staff = actor.role === 'admin' || actor.role === 'volunteer';
  if (!assigned && !staff) {
    throw ApiError.forbidden('Only the donor assigned to this request can mark it as done');
  }

  const updated = await requestsCollection().findOneAndUpdate(
    { _id: doc._id, donationStatus: 'inprogress' },
    { $set: { donationStatus: 'done', updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  const fresh = unwrap(updated);
  if (!fresh) throw ApiError.conflict('This request has already been updated');

  // Credit the assigned donor (best effort — the status change stands even
  // if the donor document vanished).
  if (doc.acceptedBy) {
    await usersCollection()
      .updateOne(
        { _id: doc.acceptedBy },
        { $inc: { donationCount: 1 }, $set: { lastDonationDate: new Date() } }
      )
      .catch((err) => logger.warn(`donation credit failed: ${err.message}`));
  }

  return toPublic(fresh);
}

/**
 * Cancel — pending → canceled (requester or staff) or inprogress → canceled
 * (assigned donor or staff). Rule 7: nobody else can cancel an in-progress
 * request; done/canceled requests are terminal (409).
 */
async function cancelRequest(id, actor) {
  const doc = await requestsCollection().findOne({ _id: objectId(id) });
  if (!doc) throw ApiError.notFound('Donation request not found');

  const staff = actor.role === 'admin' || actor.role === 'volunteer';
  let allowed;
  if (doc.donationStatus === 'pending') {
    allowed = staff || isSelf(doc.requesterId, actor.id);
  } else if (doc.donationStatus === 'inprogress') {
    allowed = staff || (doc.acceptedBy && isSelf(doc.acceptedBy, actor.id));
  } else {
    throw ApiError.conflict(
      `A ${doc.donationStatus} request can no longer be canceled`
    );
  }

  if (!allowed) {
    throw ApiError.forbidden(
      doc.donationStatus === 'pending'
        ? 'Only the requester or a staff member can cancel this request'
        : 'Only the assigned donor or a staff member can cancel this request'
    );
  }

  const updated = await requestsCollection().findOneAndUpdate(
    { _id: doc._id, donationStatus: doc.donationStatus },
    { $set: { donationStatus: 'canceled', updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  const fresh = unwrap(updated);
  if (!fresh) throw ApiError.conflict('This request has already been updated');
  return toPublic(fresh);
}

/**
 * Driver-version shim: mongoose 9 / driver 7 return the document (or null)
 * from findOneAndUpdate, older shapes wrapped it in `{ value }`.
 */
function unwrap(result) {
  if (!result) return null;
  if (result.value !== undefined && result._id === undefined) return result.value;
  return result;
}

module.exports = {
  UPDATABLE_FIELDS,
  STATUSES,
  createRequest,
  getRequest,
  listRequests,
  listMine,
  listPublic,
  updateRequest,
  deleteRequest,
  setStatus,
};
