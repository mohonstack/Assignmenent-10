/**
 * Donations module routes — bare paths (mounted in app.js).
 *
 * Mounted at BOTH:
 *   /api/v1/donations/requests     (primary)
 *   /api/v1/donation-requests      (alias from DEVELOPMENT_PLAN.md §7.4)
 *
 * Access matrix (assignment rules 3–8):
 *   POST   /                auth (active users — rule 2, blocked → 403)
 *   GET    /                volunteer, admin (rule 5 — view all)
 *   GET    /mine            auth (own requests only)
 *   GET    /public          public (pending only, sanitized fields)
 *   GET    /:id             auth (any authenticated user)
 *   PATCH  /:id             owner or admin (rule 3/4 — volunteers: status only)
 *   DELETE /:id             owner or admin
 *   POST|PATCH /:id/accept  auth — pending → inprogress, atomic (rules 6, 8)
 *   POST|PATCH /:id/done    assigned donor, volunteer, admin (rule 7 + 4/5)
 *   POST|PATCH /:id/cancel  pending: requester/staff · inprogress: assigned/staff
 *   POST|PATCH /:id/status  generic setter — same actors, target from body
 *
 * `/mine` is registered before `/:id` so the literal path wins.
 */
const router = require('express').Router();

const requireAuth = require('../../middleware/auth.middleware');
const { requireStaff } = require('../../middleware/role.middleware');
const validate = require('../../middleware/validate.middleware');
const controller = require('./donations.controller');
const {
  createRequestSchema,
  updateRequestSchema,
  listRequestsQuerySchema,
  publicListQuerySchema,
  requestIdParams,
  changeStatusSchema,
} = require('./donations.validation');

const byId = [requireAuth, validate(requestIdParams, 'params')];

// ── Collection ───────────────────────────────────────────────────────────────
router.post('/', requireAuth, validate(createRequestSchema), controller.create);
router.get('/', requireAuth, requireStaff, validate(listRequestsQuerySchema, 'query'), controller.list);
router.get('/mine', requireAuth, validate(listRequestsQuerySchema, 'query'), controller.mine);
// Anonymous pending list for the public website — NO auth on purpose, and
// registered before /:id so the literal path wins.
router.get('/public', validate(publicListQuerySchema, 'query'), controller.listPublic);

// ── Single request ───────────────────────────────────────────────────────────
router.get('/:id', ...byId, controller.getById);
router.patch('/:id', ...byId, validate(updateRequestSchema), controller.update);
router.delete('/:id', ...byId, controller.remove);

// ── Status transitions (accept both POST and PATCH on each) ──────────────────
router
  .route('/:id/accept')
  .post(...byId, controller.accept)
  .patch(...byId, controller.accept);

router
  .route('/:id/done')
  .post(...byId, controller.done)
  .patch(...byId, controller.done);

router
  .route('/:id/cancel')
  .post(...byId, controller.cancel)
  .patch(...byId, controller.cancel);

router
  .route('/:id/status')
  .post(...byId, validate(changeStatusSchema), controller.setStatus)
  .patch(...byId, validate(changeStatusSchema), controller.setStatus);

module.exports = router;
