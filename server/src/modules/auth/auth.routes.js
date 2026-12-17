/**
 * Auth module — SCAFFOLD ONLY (not implemented yet).
 *
 * Planned endpoints (Better Auth + JWT, see DEVELOPMENT_PLAN.md §5):
 *   POST   /api/v1/auth/register
 *   POST   /api/v1/auth/login
 *   POST   /api/v1/auth/logout
 *   GET    /api/v1/auth/me
 *
 * Planned files: auth.controller.js, auth.service.js, auth.model.js, auth.validation.js
 */
const router = require('express').Router();
const ApiError = require('../../utils/ApiError');

// Express 5 no longer supports '*' paths — router.use() matches everything.
router.use((req, res, next) => {
  next(ApiError.notImplemented('auth module: not implemented yet'));
});

module.exports = router;
