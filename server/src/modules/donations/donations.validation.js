/**
 * Request validation schemas for the donations module (requirement 9:
 * validate ALL request data on the server).
 *
 * Ownership fields (`requesterId`, `acceptedBy`) and the effective value of
 * `requesterEmail` are deliberately NOT client-writable — they come from the
 * verified token / server state (requirement 10). `donationStatus` is
 * validated here when present, but on create it is always forced to
 * 'pending' (requirement 1) and it can only change through the dedicated
 * accept / done / cancel endpoints (exact status transitions).
 *
 * Status vocabulary (assignment rules):
 *   pending → inprogress → done        (accept, then mark done)
 *   pending → canceled                 (requester/staff cancel before accept)
 *   inprogress → canceled              (assigned donor/staff cancel)
 * Legacy spellings are accepted as INPUT aliases and normalised to the
 * canonical value by normalizeStatus().
 */
const { BLOOD_GROUPS } = require('../auth/auth.validation');

/** Canonical status values — the only ones ever stored or returned. */
const STATUSES = ['pending', 'inprogress', 'done', 'canceled'];

/** Input aliases → canonical status. */
const STATUS_ALIASES = {
  cancelled: 'canceled',
  in_progress: 'inprogress',
  accepted: 'inprogress',
};

/** Everything accepted from a client as a status (canonical + aliases). */
const STATUS_VALUES = [...STATUSES, ...Object.keys(STATUS_ALIASES)];

/**
 * Statuses an action endpoint may target. 'pending' is excluded on purpose:
 * there is no transition back to pending (exact transitions only).
 */
const ACTION_STATUS_VALUES = STATUS_VALUES.filter(
  (value) => (STATUS_ALIASES[value] || value) !== 'pending'
);

/** 24-char hex — a MongoDB ObjectId. */
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

/** Calendar date as emitted by <input type="date"> (real-date check in the service). */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** 24-hour time as emitted by <input type="time">. */
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Normalise an input status alias to its canonical value. */
function normalizeStatus(value) {
  return STATUS_ALIASES[value] || value;
}

/**
 * POST /api/v1/donations/requests — create.
 * `requesterEmail` is optional: it is validated when supplied (so garbage is
 * rejected) but the stored value always comes from the authenticated user.
 */
const createRequestSchema = {
  requesterName: { required: true, type: 'string', minLength: 2, maxLength: 80 },
  requesterEmail: { type: 'email' },
  recipientName: { required: true, type: 'string', minLength: 2, maxLength: 80 },
  recipientDistrict: { required: true, type: 'string', minLength: 2, maxLength: 80 },
  recipientUpazila: { required: true, type: 'string', minLength: 2, maxLength: 80 },
  hospitalName: { required: true, type: 'string', minLength: 2, maxLength: 120 },
  fullAddress: { required: true, type: 'string', minLength: 5, maxLength: 200 },
  bloodGroup: { required: true, type: 'string', enum: BLOOD_GROUPS },
  donationDate: { required: true, type: 'string', pattern: DATE_PATTERN },
  donationTime: { required: true, type: 'string', pattern: TIME_PATTERN },
  requestMessage: { type: 'string', maxLength: 500 },
  // Validated when present; forced to 'pending' on create regardless.
  donationStatus: { type: 'string', enum: STATUS_VALUES },
};

/**
 * PATCH /api/v1/donations/requests/:id — same fields, nothing required
 * (an empty payload is a no-op, matching the profile PATCH behaviour).
 * Status and ownership are still ignored — they have their own endpoints.
 */
const updateRequestSchema = Object.fromEntries(
  Object.entries(createRequestSchema).map(([field, rules]) => [field, { ...rules, required: false }])
);

/** GET list query — shared by `/` (staff) and `/mine` (own requests). */
const listRequestsQuerySchema = {
  donationStatus: { type: 'string', enum: STATUS_VALUES },
  status: { type: 'string', enum: STATUS_VALUES }, // alias param
  bloodGroup: { type: 'string', enum: BLOOD_GROUPS },
  search: { type: 'string', maxLength: 100 },
  page: { type: 'number', min: 1, max: 100000 },
  limit: { type: 'number', min: 1, max: 100 },
};

/**
 * GET /public — anonymous pending list. Only a blood-group filter and
 * paging are exposed: the endpoint serves the public website, so status
 * and free-text search (which would reach non-pending rows) stay staff-only.
 */
const publicListQuerySchema = {
  bloodGroup: { type: 'string', enum: BLOOD_GROUPS },
  page: { type: 'number', min: 1, max: 100000 },
  limit: { type: 'number', min: 1, max: 100 },
};

/** /:id — malformed ids → 400 (valid-but-missing → 404 in the service). */
const requestIdParams = {
  id: { required: true, type: 'string', pattern: OBJECT_ID_PATTERN },
};

/** PATCH /:id/status — target status (never 'pending', see ACTION_STATUS_VALUES). */
const changeStatusSchema = {
  donationStatus: { required: true, type: 'string', enum: ACTION_STATUS_VALUES },
};

module.exports = {
  STATUSES,
  STATUS_VALUES,
  ACTION_STATUS_VALUES,
  normalizeStatus,
  createRequestSchema,
  updateRequestSchema,
  listRequestsQuerySchema,
  publicListQuerySchema,
  requestIdParams,
  changeStatusSchema,
};
