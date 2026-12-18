/**
 * Stats module routes — bare paths (mounted in app.js at /api/v1/stats).
 *
 *   GET /dashboard   admin, volunteer (requireStaff)
 *
 * The donor dashboard home shows welcome + recent requests only, so the
 * statistics endpoint is staff-only (a donor gets 403 here).
 */
const router = require('express').Router();

const requireAuth = require('../../middleware/auth.middleware');
const { requireStaff } = require('../../middleware/role.middleware');
const controller = require('./stats.controller');

router.get('/dashboard', requireAuth, requireStaff, controller.dashboard);

module.exports = router;
