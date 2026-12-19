/**
 * Donors controller — thin HTTP layer over donors.service.
 * The route is public (no auth middleware) and validation runs in the route.
 */
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const service = require('./donors.service');

/** GET /api/v1/donors — paginated active-donor search. */
const search = asyncHandler(async (req, res) => {
  const { donors, meta } = await service.searchDonors(req.query);
  return sendSuccess(res, { donors }, { message: 'Donors fetched', meta });
});

module.exports = { search };
