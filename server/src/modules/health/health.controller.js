const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const healthService = require('./health.service');

/**
 * GET /api/health
 * Public endpoint used for uptime checks and to verify the MongoDB connection.
 */
const getHealth = asyncHandler(async (req, res) => {
  const report = healthService.getReport();
  return sendSuccess(res, report, { message: 'Service is healthy' });
});

module.exports = { getHealth };
