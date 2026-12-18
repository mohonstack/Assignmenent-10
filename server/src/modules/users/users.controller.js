const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const usersService = require('./users.service');

/** GET /api/v1/users/me — identity comes from the verified token, never the client. */
const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user }, { message: 'Profile loaded' });
});

/** PATCH /api/v1/users/me — name / avatar / blood group / district / upazila. */
const updateMe = asyncHandler(async (req, res) => {
  const user = await usersService.updateProfile(req.user.id, req.body);
  return sendSuccess(res, { user }, { message: 'Profile updated' });
});

/** GET /api/v1/users — admin/volunteer directory with filters + pagination. */
const list = asyncHandler(async (req, res) => {
  const { users, meta } = await usersService.listUsers(req.query);
  return sendSuccess(res, { users }, { message: 'Users fetched', meta });
});

/** GET /api/v1/users/:id */
const getById = asyncHandler(async (req, res) => {
  const user = await usersService.getUserById(req.params.id);
  return sendSuccess(res, { user }, { message: 'User fetched' });
});

/** PATCH /api/v1/users/:id/role — admin only; self-change refused in the service. */
const changeRole = asyncHandler(async (req, res) => {
  const user = await usersService.changeRole(req.params.id, req.body.role, req.user.id);
  return sendSuccess(res, { user }, { message: 'Role updated' });
});

/** PATCH /api/v1/users/:id/status — admin only; block/unblock, self refused. */
const changeStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const user = await usersService.changeStatus(req.params.id, status, req.user.id);
  const message = status === 'blocked' ? 'User blocked' : 'User unblocked';
  return sendSuccess(res, { user }, { message });
});

module.exports = { getMe, updateMe, list, getById, changeRole, changeStatus };
