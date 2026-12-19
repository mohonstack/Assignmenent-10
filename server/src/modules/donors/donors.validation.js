/**
 * Request validation schemas for the donors module (public donor search,
 * DEVELOPMENT_PLAN.md §7.3).
 *
 * `bloodGroup` is required — a blood-group search is the whole point of the
 * page and an unbounded "everyone" query would needlessly load the user
 * collection. district/upazila are optional refinements (nationwide search
 * when omitted) and are length-capped only; the service matches them
 * case-insensitively but exactly.
 */
const { BLOOD_GROUPS } = require('../auth/auth.validation');

/** GET /api/v1/donors?bloodGroup=&district=&upazila=&page=&limit= */
const searchDonorsQuerySchema = {
  bloodGroup: { required: true, type: 'string', enum: BLOOD_GROUPS },
  district: { type: 'string', maxLength: 80 },
  upazila: { type: 'string', maxLength: 80 },
  page: { type: 'number', min: 1, max: 100000 },
  limit: { type: 'number', min: 1, max: 100 },
};

module.exports = { searchDonorsQuerySchema };
