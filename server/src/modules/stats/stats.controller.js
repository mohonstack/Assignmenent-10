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

module.exports = { dashboard };
