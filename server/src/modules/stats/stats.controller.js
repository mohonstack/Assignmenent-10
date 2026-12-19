const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const statsService = require('./stats.service');

/**
 * GET /api/v1/stats/dashboard — totals + chart distributions (staff only).
 */
const dashboard = asyncHandler(async (req, res) => {
  const stats = await statsService.dashboard();
  return sendSuccess(res, stats, { message: 'Dashboard statistics' });
});

/**
 * GET /api/v1/stats/home — public landing-page counters (no auth).
 */
const home = asyncHandler(async (req, res) => {
  const stats = await statsService.home();
  return sendSuccess(res, stats, { message: 'Home statistics' });
});

module.exports = { dashboard, home };
