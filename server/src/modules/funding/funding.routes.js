/**
 * Funding module — SCAFFOLD ONLY (not implemented yet).
 *
 * Planned endpoints (see DEVELOPMENT_PLAN.md §7.6):
 *   GET    /api/v1/funding/campaigns
 *   POST   /api/v1/funding/campaigns        (volunteer, admin)
 *   POST   /api/v1/funding/payments/initiate (SSLCommerz)
 *   POST   /api/v1/funding/payments/success|fail|cancel
 *
 * Planned files: funding.controller.js, funding.service.js,
 *                campaign.model.js, payment.model.js, sslcommerz.lib.js
 */
const router = require('express').Router();
const ApiError = require('../../utils/ApiError');

// Express 5 no longer supports '*' paths — router.use() matches everything.
router.use((req, res, next) => {
  next(ApiError.notImplemented('funding module: not implemented yet'));
});

module.exports = router;
