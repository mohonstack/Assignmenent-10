'use client';

/**
 * Responsive donation request table (horizontal scroll on small screens).
 * Row actions are permission-driven (lib/request-permissions.js):
 *   View — everyone · Edit/Delete — owner or admin · Cancel — per rule 7
 * so volunteers only ever see status actions, never field edits or deletes.
 *
 * @param {{requests: Array, user: object|null,
 *          onCancelRequest?: (r) => void, onDeleteRequest?: (r) => void,
 *          busyId?: string|null}} props
 */
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import { canCancelRequest, canManageRequest } from '@/lib/request-permissions';

export default function RequestsTable({ requests, user, onCancelRequest, onDeleteRequest, busyId = null }) {
  if (!requests.length) {
    return (
      <div className="rounded-box border border-base-300 bg-base-100 p-8 text-center" data-testid="requests-empty">
        <p className="font-semibold">No donation requests yet</p>
        <p className="text-sm text-base-content/70 mt-1">
          Create your first request and donors can accept it.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-box border border-base-300" data-testid="requests-table">
      <table className="table table-zebra">
        <thead>
          <tr>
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
            const cancelable = canCancelRequest(user, request);
            const busy = busyId === request.id;
            return (
              <tr key={request.id} data-testid="request-row" data-id={request.id} data-status={request.donationStatus}>
                <td>
                  <div className="font-medium">{request.recipientName}</div>
                  <div className="text-xs text-base-content/60">
                    {request.recipientDistrict}, {request.recipientUpazila}
                  </div>
                </td>
                <td>
                  <div>{request.hospitalName}</div>
                  <div className="text-xs text-base-content/60 max-w-[16rem] truncate" title={request.fullAddress}>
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
