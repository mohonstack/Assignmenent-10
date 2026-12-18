const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const authService = require('./auth.service');

/**
 * POST /api/v1/auth/register
 * Creates the account, uploads the avatar, forwards the session cookie and
 * returns the user together with an access token.
 */
const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, res);
  return sendSuccess(res, result, {
    statusCode: 201,
    message: 'Registration successful',
  });
});

/** POST /api/v1/auth/login */
const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, res);
  return sendSuccess(res, result, { message: 'Login successful' });
});

/** POST /api/v1/auth/logout */
const logout = asyncHandler(async (req, res) => {
  const result = await authService.logout(req, res);
  return sendSuccess(res, result, { message: 'Logged out' });
});

/** GET /api/v1/auth/me — identity comes from the verified token, never the client. */
const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user }, { message: 'Profile loaded' });
});

module.exports = { register, login, logout, me };
