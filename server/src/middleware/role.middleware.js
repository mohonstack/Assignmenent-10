/**
 * Role-based authorization middleware (requirement 9).
 *
 * Always run AFTER requireAuth — `req.user` is populated there from the
 * database, never from anything the client sent.
 *
 * Usage:
 *   router.get('/admin-only', requireAuth, requireRole('admin'), handler)
 *   router.post('/staff', requireAuth, requireRole('admin', 'volunteer'), handler)
 */
const ApiError = require('../utils/ApiError');

const ROLES = ['donor', 'volunteer', 'admin'];

/**
 * @param {...('donor'|'volunteer'|'admin')} roles roles allowed through
 * @returns {import('express').RequestHandler}
 */
function requireRole(...roles) {
  const allowed = roles.flat();

  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }
    if (!allowed.includes(req.user.role)) {
      return next(ApiError.forbidden('You do not have permission to perform this action'));
    }
    return next();
  };
}

// Convenience presets for the three application roles.
const requireDonor = requireRole('donor');
const requireVolunteer = requireRole('volunteer');
const requireAdmin = requireRole('admin');
// Admin or volunteer — the usual "staff" gate.
const requireStaff = requireRole('admin', 'volunteer');

module.exports = {
  requireRole,
  requireDonor,
  requireVolunteer,
  requireAdmin,
  requireStaff,
  ROLES,
};
