/**
 * Donations controller — thin HTTP layer over donations.service.
 *
 * Auth (requireAuth/requireStaff), params validation and body validation are
 * all handled in the routes; handlers here only shape the envelope.
 */
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const service = require('./donations.service');
const { normalizeStatus } = require('./donations.validation');

/** POST /requests — create (201). */
const create = asyncHandler(async (req, res) => {
  const request = await service.createRequest(req.user, req.body);
  return sendSuccess(res, { request }, { message: 'Donation request created', statusCode: 201 });
});

/** GET /requests — all requests, paginated (staff). */
const list = asyncHandler(async (req, res) => {
  const { requests, meta } = await service.listRequests(req.query);
  return sendSuccess(res, { requests }, { message: 'Donation requests fetched', meta });
});

/** GET /requests/mine — own requests only. */
const mine = asyncHandler(async (req, res) => {
  const { requests, meta } = await service.listMine(req.user.id, req.query);
  return sendSuccess(res, { requests }, { message: 'Your donation requests fetched', meta });
});

/** GET /requests/public — anonymous pending list for the website. */
const listPublic = asyncHandler(async (req, res) => {
  const { requests, meta } = await service.listPublic(req.query);
  return sendSuccess(res, { requests }, { message: 'Open donation requests fetched', meta });
});

/** GET /requests/:id — single request. */
const getById = asyncHandler(async (req, res) => {
  const request = await service.getRequest(req.params.id);
  return sendSuccess(res, { request }, { message: 'Donation request fetched' });
});

/** PATCH /requests/:id — update content fields (owner or admin). */
const update = asyncHandler(async (req, res) => {
  const request = await service.updateRequest(req.params.id, req.user, req.body);
  return sendSuccess(res, { request }, { message: 'Donation request updated' });
});

/** DELETE /requests/:id — owner or admin. */
const remove = asyncHandler(async (req, res) => {
  await service.deleteRequest(req.params.id, req.user);
  return sendSuccess(res, { deleted: true }, { message: 'Donation request deleted' });
});

// ── Status actions (accept / done / cancel share setStatus) ──────────────────

const STATUS_MESSAGES = {
  inprogress: 'Donation request accepted',
  done: 'Donation request marked as done',
  canceled: 'Donation request canceled',
};

/** POST|PATCH /requests/:id/accept — pending → inprogress (atomic). */
const accept = asyncHandler(async (req, res) => {
  const request = await service.setStatus(req.params.id, req.user, 'inprogress');
  return sendSuccess(res, { request }, { message: STATUS_MESSAGES.inprogress });
});

/** POST|PATCH /requests/:id/done — inprogress → done. */
const done = asyncHandler(async (req, res) => {
  const request = await service.setStatus(req.params.id, req.user, 'done');
  return sendSuccess(res, { request }, { message: STATUS_MESSAGES.done });
});

/** POST|PATCH /requests/:id/cancel — → canceled. */
const cancel = asyncHandler(async (req, res) => {
  const request = await service.setStatus(req.params.id, req.user, 'canceled');
  return sendSuccess(res, { request }, { message: STATUS_MESSAGES.canceled });
});

/** POST|PATCH /requests/:id/status — generic setter, body { donationStatus }. */
const setStatus = asyncHandler(async (req, res) => {
  const target = normalizeStatus(req.body.donationStatus);
  const request = await service.setStatus(req.params.id, req.user, target);
  return sendSuccess(res, { request }, { message: STATUS_MESSAGES[target] });
});

module.exports = {
  create,
  list,
  mine,
  listPublic,
  getById,
  update,
  remove,
  accept,
  done,
  cancel,
  setStatus,
};
