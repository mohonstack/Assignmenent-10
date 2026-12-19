/**
 * Permission helpers for donation requests — the client-side mirror of the
 * server rules (server/src/modules/donations/donations.service.js).
 *
 * Pure functions (no React) so the matrix is unit-testable with plain Node
 * (tests/request-rules.test.mjs). The server re-checks every action; these
 * only decide which buttons to render.
 *
 * Matrix:
 *   manage (edit/delete)  owner or admin
 *   accept                any signed-in user viewing a PENDING request
 *                         (except its own requester — never accept your own)
 *   done / cancel         inprogress: the ASSIGNED donor ONLY (requirement 6 —
 *                         Done and Cancel are shown only to the assigned
 *                         donor while the request is inprogress)
 *                         pending: cancel by requester/staff
 *                         done / canceled: nobody (terminal)
 *
 * Staff (volunteer/admin) still hold status-transition rights on the SERVER
 * (requirements 9–10 — see donations.service.js); this matrix only decides
 * which buttons the UI renders for the signed-in viewer.
 */

/** Signed-in user owns the request (id comparison is string-based). */
export function isOwner(user, request) {
  return Boolean(user && request && request.requesterId && user.id === request.requesterId);
}

/** Volunteer or admin — may view all requests and update status. */
export function isStaff(user) {
  return Boolean(user && (user.role === 'admin' || user.role === 'volunteer'));
}

/** Edit / delete rights: rule 3 (owner) or rule 4 (admin). Volunteers: no. */
export function canManageRequest(user, request) {
  return Boolean(user && (user.role === 'admin' || isOwner(user, request)));
}

/** Accept (pending → inprogress): rule 6 — any signed-in non-requester. */
export function canAcceptRequest(user, request) {
  return Boolean(
    user && request && request.donationStatus === 'pending' && !isOwner(user, request)
  );
}

/**
 * Mark done (inprogress → done): requirement 6 — the ASSIGNED donor only.
 * (Staff keep the transition server-side — requirement 10 — but the buttons
 * belong to the donor doing the donation.)
 */
export function canMarkDone(user, request) {
  if (!user || !request || request.donationStatus !== 'inprogress') return false;
  return Boolean(request.acceptedBy && user.id === request.acceptedBy);
}

/**
 * Cancel: pending → requester/staff · inprogress → the ASSIGNED donor only
 * (requirement 6) · done/canceled → nobody (terminal, requirement 7).
 */
export function canCancelRequest(user, request) {
  if (!user || !request) return false;
  if (request.donationStatus === 'pending') {
    return isStaff(user) || isOwner(user, request);
  }
  if (request.donationStatus === 'inprogress') {
    return Boolean(request.acceptedBy && user.id === request.acceptedBy);
  }
  return false; // done / canceled are terminal
}
