/**
 * Users module — SCAFFOLD ONLY (not implemented yet).
 *
 * Planned endpoints (see DEVELOPMENT_PLAN.md §7.2):
 *   GET    /api/v1/users/me
 *   PATCH  /api/v1/users/me
 *   GET    /api/v1/users            (volunteer, admin)
 *   PATCH  /api/v1/users/:id/role   (admin)
 *   PATCH  /api/v1/users/:id/status (admin)
 *
 * Planned files: users.controller.js, users.service.js, users.model.js, users.validation.js
 */
const router = require('express').Router();
const ApiError = require('../../utils/ApiError');

// Express 5 no longer supports '*' paths — router.use() matches everything.
router.use((req, res, next) => {
  next(ApiError.notImplemented('users module: not implemented yet'));
});

module.exports = router;
