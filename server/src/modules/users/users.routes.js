/**
 * Users module — profile and user management.
 *
 *   GET    /api/v1/users/me           auth          own profile
 *   PATCH  /api/v1/users/me           auth          update name/avatar/blood
 *                                                   group/district/upazila
 *                                                   (email is read-only)
 *   GET    /api/v1/users              admin+vol.    list + search/filters/page
 *   GET    /api/v1/users/:id          admin+vol.    user detail
 *   PATCH  /api/v1/users/:id/role     admin         change role
 *   PATCH  /api/v1/users/:id/status   admin         block / unblock
 *
 * Authorization model:
 *   requireAuth  → JWT verified, user re-read from DB, blocked users → 403
 *   requireStaff → admin or volunteer (read-only directory access)
 *   requireAdmin → admin only (role/status changes)
 *   service      → nobody may change their own role or block themselves
 *
 * `/me` is registered before `/:id` so it never matches the id route.
 */
const router = require('express').Router();

const validate = require('../../middleware/validate.middleware');
const requireAuth = require('../../middleware/auth.middleware');
const { requireAdmin, requireStaff } = require('../../middleware/role.middleware');
const controller = require('./users.controller');
const {
  updateProfileSchema,
  listUsersQuerySchema,
  userIdParams,
  changeRoleSchema,
  changeStatusSchema,
} = require('./users.validation');

// ── Own profile (any authenticated, non-blocked user) ───────────────────────
router.get('/me', requireAuth, controller.getMe);
router.patch('/me', requireAuth, validate(updateProfileSchema), controller.updateMe);

// ── Directory (admin / volunteer) ───────────────────────────────────────────
router.get('/', requireAuth, requireStaff, validate(listUsersQuerySchema, 'query'), controller.list);
router.get('/:id', requireAuth, requireStaff, validate(userIdParams, 'params'), controller.getById);

// ── Admin actions ───────────────────────────────────────────────────────────
router.patch(
  '/:id/role',
  requireAuth,
  requireAdmin,
  validate(userIdParams, 'params'),
  validate(changeRoleSchema),
  controller.changeRole
);
router.patch(
  '/:id/status',
  requireAuth,
  requireAdmin,
  validate(userIdParams, 'params'),
  validate(changeStatusSchema),
  controller.changeStatus
);

module.exports = router;
