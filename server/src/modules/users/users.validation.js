/**
 * Request validation schemas for the users module.
 * Consumed by middleware/validate.middleware.js.
 *
 * Note: `email`, `role`, `status` and `donationCount` are deliberately absent
 * from updateProfileSchema — they are never client-writable (email is
 * read-only, role/status are admin-only via their own endpoints). Unknown
 * fields are stripped again in users.service.updateProfile, so a client that
 * sends them changes nothing.
 */
const { BLOOD_GROUPS, MAX_AVATAR_CHARS } = require('../auth/auth.validation');

const ROLES = ['donor', 'volunteer', 'admin'];
const STATUSES = ['active', 'blocked'];

/** 24-char lowercase hex — a MongoDB ObjectId. */
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

/** GET /api/v1/users/me — no input. */

/** PATCH /api/v1/users/me — the five editable fields (requirement: email read-only). */
const updateProfileSchema = {
  name: { type: 'string', minLength: 2, maxLength: 80 },
  bloodGroup: { type: 'string', enum: BLOOD_GROUPS },
  district: { type: 'string', maxLength: 80 },
  upazila: { type: 'string', maxLength: 80 },
  // ~1.1 MB image once base64-encoded; the JSON body limit for
  // /api/v1/users is sized to match (see app.js).
  avatar: { type: 'string', maxLength: MAX_AVATAR_CHARS },
};

/** GET /api/v1/users?search=&status=&role=&bloodGroup=&page=&limit= */
const listUsersQuerySchema = {
  search: { type: 'string', maxLength: 100 },
  status: { type: 'string', enum: STATUSES },
  role: { type: 'string', enum: ROLES },
  bloodGroup: { type: 'string', enum: BLOOD_GROUPS },
  page: { type: 'number', min: 1, max: 100000 },
  limit: { type: 'number', min: 1, max: 100 },
};

/** /api/v1/users/:id — reject malformed ids with 400 (valid-but-missing → 404). */
const userIdParams = {
  id: { required: true, type: 'string', pattern: OBJECT_ID_PATTERN },
};

/** PATCH /api/v1/users/:id/role */
const changeRoleSchema = {
  role: { required: true, type: 'string', enum: ROLES },
};

/** PATCH /api/v1/users/:id/status */
const changeStatusSchema = {
  status: { required: true, type: 'string', enum: STATUSES },
};

module.exports = {
  ROLES,
  STATUSES,
  updateProfileSchema,
  listUsersQuerySchema,
  userIdParams,
  changeRoleSchema,
  changeStatusSchema,
};
