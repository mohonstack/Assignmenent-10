'use client';

/**
 * Responsive donation request table (horizontal scroll on small screens).
 * Row actions are permission-driven (lib/request-permissions.js):
 *   View — everyone · Edit/Delete — owner or admin · Cancel — per rule 7
 *   Accept — pending, non-requester (rule 6) · Done — assigned/staff (rule 7)
 * so volunteers only ever see status actions, never field edits or deletes.
 *
 * Optional props keep the table reusable:
 *   showRequester            — extra "Requester" column (staff lists)
 *   onAccept/onDone          — wire them and the buttons appear when allowed
 *   emptyTitle/emptyBody     — empty-state wording (defaults suit "my requests")
 *
 * @param {{requests: Array, user: object|null, showRequester?: boolean,
 *          onAcceptRequest?: (r) => void, onDoneRequest?: (r) => void,
 *          onCancelRequest?: (r) => void, onDeleteRequest?: (r) => void,
 *          busyId?: string|null, emptyTitle?: string, emptyBody?: string}} props
 */
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import {
  canAcceptRequest,
  canCancelRequest,
  canManageRequest,
  canMarkDone,
} from '@/lib/request-permissions';

export default function RequestsTable({
  requests,
  user,
  showRequester = false,
  onAcceptRequest,
  onDoneRequest,
  onCancelRequest,
  onDeleteRequest,
  busyId = null,
  emptyTitle = 'No donation requests yet',
  emptyBody = 'Create your first request and donors can accept it.',
}) {
  if (!requests.length) {
    return (
      <div
        className="rounded-box border border-dashed border-base-300 bg-base-100 p-8 text-center"
        data-testid="requests-empty"
      >
        <span
          className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3.5s-6.5 7-6.5 10.9a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.5Z" />
            <path d="M9.2 14.6h1.6l.9-1.6 1.3 3.1.9-1.5h1.3" />
          </svg>
        </span>
        <p className="mt-3 font-semibold">{emptyTitle}</p>
        <p className="mt-1 text-sm text-base-content/70">{emptyBody}</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-box border border-base-300" data-testid="requests-table">
      <table className="table table-zebra">
        <thead>
          <tr>
            {showRequester && <th>Requester</th>}
            <th>Recipient</th>
            <th>Hospital</th>
            <th>Blood</th>
            <th>Donation</th>
            <th>Status</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => {
            const manage = canManageRequest(user, request);
            const cancelable = Boolean(onCancelRequest) && canCancelRequest(user, request);
            const acceptable = Boolean(onAcceptRequest) && canAcceptRequest(user, request);
            const donable = Boolean(onDoneRequest) && canMarkDone(user, request);
            const busy = busyId === request.id;
            return (
              <tr key={request.id} data-testid="request-row" data-id={request.id} data-status={request.donationStatus}>
                {showRequester && (
                  <td>
                    <div className="font-medium">{request.requesterName}</div>
                    <div className="max-w-[12rem] truncate text-xs text-base-content/60" title={request.requesterEmail}>
                      {request.requesterEmail}
                    </div>
                  </td>
                )}
                <td>
                  <div className="font-medium">{request.recipientName}</div>
                  <div className="text-xs text-base-content/60">
                    {request.recipientDistrict}, {request.recipientUpazila}
                  </div>
                </td>
                <td>
                  <div>{request.hospitalName}</div>
                  <div className="max-w-[16rem] truncate text-xs text-base-content/60" title={request.fullAddress}>
                    {request.fullAddress}
                  </div>
                </td>
                <td>
                  <span className="badge badge-outline">{request.bloodGroup}</span>
                </td>
                <td>
                  <div className="text-sm">{request.donationDate}</div>
                  <div className="text-xs text-base-content/60">{request.donationTime}</div>
                </td>
                <td>
                  <StatusBadge status={request.donationStatus} />
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Link
                      href={`/donation-requests/${request.id}`}
                      className="btn btn-ghost btn-xs"
                      data-testid="view-request"
                    >
                      View
                    </Link>
                    {acceptable && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-primary"
                        onClick={() => onAcceptRequest(request)}
                        disabled={busy}
                        data-testid="accept-request"
                      >
                        Accept
                      </button>
                    )}
                    {donable && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-success"
                        onClick={() => onDoneRequest(request)}
                        disabled={busy}
                        data-testid="mark-done"
                      >
                        Mark done
                      </button>
                    )}
                    {manage && (
                      <Link
                        href={`/dashboard/edit-donation-request/${request.id}`}
                        className="btn btn-ghost btn-xs"
                        data-testid="edit-request"
                      >
                        Edit
                      </Link>
                    )}
                    {cancelable && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-warning"
                        onClick={() => onCancelRequest(request)}
                        disabled={busy}
                        data-testid="cancel-request"
                      >
                        Cancel
                      </button>
                    )}
                    {manage && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-error"
                        onClick={() => onDeleteRequest(request)}
                        disabled={busy}
                        data-testid="delete-request"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
