/**
 * Donors module routes — bare paths (mounted in app.js at /api/v1/donors).
 *
 *   GET /   public   ?bloodGroup=&district=&upazila=&page=&limit=
 *                    → paginated ACTIVE donors, sanitized card fields only
 *
 * Public by design (DEVELOPMENT_PLAN.md §7.3 — the donor search page is
 * readable by anonymous visitors); privacy is enforced in the service
 * projection, not by hiding the route.
 */
const router = require('express').Router();

const validate = require('../../middleware/validate.middleware');
const controller = require('./donors.controller');
const { searchDonorsQuerySchema } = require('./donors.validation');

router.get('/', validate(searchDonorsQuerySchema, 'query'), controller.search);

module.exports = router;
