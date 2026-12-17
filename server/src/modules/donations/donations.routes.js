/**
 * Donations module — SCAFFOLD ONLY (not implemented yet).
 *
 * Planned endpoints (see DEVELOPMENT_PLAN.md §7.3–7.4):
 *   GET    /api/v1/donations/donors                 (public donor search)
 *   POST   /api/v1/donations/requests               (create request)
 *   GET    /api/v1/donations/requests               (volunteer, admin)
 *   GET    /api/v1/donations/requests/mine
 *   PATCH  /api/v1/donations/requests/:id/status
 *
 * Planned files: donations.controller.js, donations.service.js,
 *                donationRequest.model.js, donations.validation.js
 */
const router = require('express').Router();
const ApiError = require('../../utils/ApiError');

// Express 5 no longer supports '*' paths — router.use() matches everything.
router.use((req, res, next) => {
  next(ApiError.notImplemented('donations module: not implemented yet'));
});

module.exports = router;
