'use client';

/**
 * /donation-requests/[id] — public-path detail page for a donation request.
 *
 * The API requires authentication, so signed-out visitors get a sign-in CTA
 * that returns here (?next=…). Signed-in users see the full request plus
 * their permission-driven actions:
 *   Accept (pending, not the requester) · Done / Cancel (rule 7 matrix)
 *   Edit / Delete (owner or admin — volunteers only ever get status actions)
 * All state-changing actions go through a confirmation modal and show
 * success/error feedback.
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DONATION_STATUS_LABELS, REQUESTS_API } from '@/lib/constants';
import { useRequest } from '@/lib/use-requests';
import {
  canAcceptRequest,
  canCancelRequest,
  canManageRequest,
  canMarkDone,
} from '@/lib/request-permissions';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Spinner from '@/components/ui/Spinner';
import StatusBadge from '@/components/ui/StatusBadge';

function DetailItem({ label, children, wide = false }) {
  return (
    <div className={wide ? 'md:col-span-2' : ''}>
      <dt className="text-xs uppercase tracking-wide text-base-content/60">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

export default function DonationRequestDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { request, loading, error, reload } = useRequest(id);

  const [flash, setFlash] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'accept' | 'done' | 'cancel' | 'delete'
  const [busy, setBusy] = useState(false);

  async function runAction() {
    if (!confirm) return;
    setBusy(true);
    setActionError(null);
    try {
      if (confirm === 'accept') {
        await api.post(`${REQUESTS_API}/${id}/accept`);
        setFlash('Request accepted — you are now the assigned donor.');
      } else if (confirm === 'done') {
        await api.post(`${REQUESTS_API}/${id}/done`);
        setFlash('Donation marked as done. Thank you!');
      } else if (confirm === 'cancel') {
        await api.post(`${REQUESTS_API}/${id}/cancel`);
        setFlash('Donation request canceled.');
      } else if (confirm === 'delete') {
        await api.delete(`${REQUESTS_API}/${id}`);
        router.push('/dashboard/my-donation-requests?deleted=1');
        return;
      }
      setConfirm(null);
      await reload();
    } catch (err) {
      setActionError(err?.message || 'The action could not be completed');
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  // ── Standalone header (this page lives outside /dashboard) ─────────────────
  const header = (
    <div className="navbar bg-base-100 shadow-sm border-b border-base-300">
      <div className="flex-1 px-2 gap-2">
        <Link href="/" className="btn btn-ghost text-primary font-bold text-lg normal-case px-2 sm:px-3">
          <span className="hidden sm:inline">❤️ Blood Donation</span>
          <span className="sm:hidden">❤️</span>
        </Link>
      </div>
      <div className="flex-none gap-2">
        {user ? (
          <Link href="/dashboard/my-donation-requests" className="btn btn-outline btn-sm" data-testid="nav-dashboard">
            My requests
          </Link>
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(`/donation-requests/${id}`)}`}
            className="btn btn-primary btn-sm"
            data-testid="sign-in-cta"
          >
            Sign in
          </Link>
        )}
      </div>
    </div>
  );

  // ── Signed out → CTA (the API would answer 401 anyway) ─────────────────────
  if (!authLoading && !user) {
    return (
      <div className="min-h-screen flex flex-col">
        {header}
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="card bg-base-100 shadow-xl w-full max-w-md">
            <div className="card-body items-center text-center gap-3">
              <h1 className="text-xl font-bold">Sign in to view this request</h1>
              <p className="text-sm text-base-content/70">
                Donation requests are visible to signed-in members only.
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(`/donation-requests/${id}`)}`}
                className="btn btn-primary"
                data-testid="login-button"
              >
                Sign in
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {header}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8">
        {authLoading || loading ? (
          <Spinner label="Loading the request…" block />
        ) : error || !request ? (
          <div className="flex flex-col gap-4">
            <Alert tone="error" title="Request unavailable">
              {error || 'The donation request could not be found.'}
            </Alert>
            <Link href="/" className="btn btn-ghost btn-sm w-fit">
              ← Back to home
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {flash && (
              <Alert tone="success" onDismiss={() => setFlash(null)}>
                {flash}
              </Alert>
            )}
            {actionError && (
              <Alert tone="error" onDismiss={() => setActionError(null)}>
                {actionError}
              </Alert>
            )}

            <section className="rounded-box border border-base-300 bg-base-100 p-4 md:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold">{request.recipientName}</h1>
                  <p className="text-sm text-base-content/70">
                    {request.recipientDistrict}, {request.recipientUpazila}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge badge-outline badge-lg">{request.bloodGroup}</span>
                  <StatusBadge status={request.donationStatus} />
                </div>
              </div>

              {request.donationStatus === 'inprogress' && request.acceptedByName && (
                <p className="text-sm bg-info/10 border border-info/30 rounded-lg px-3 py-2" data-testid="assigned-donor">
                  Assigned to <span className="font-semibold">{request.acceptedByName}</span> — waiting for the
                  donation to be marked done.
                </p>
              )}
              {request.donationStatus === 'done' && (
                <p className="text-sm bg-success/10 border border-success/30 rounded-lg px-3 py-2">
                  This donation was completed. Thank you!
                </p>
              )}
              {request.donationStatus === 'canceled' && (
                <p className="text-sm bg-error/10 border border-error/30 rounded-lg px-3 py-2">
                  This request was canceled.
                </p>
              )}

              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <DetailItem label="Requester">
                  {request.requesterName} · {request.requesterEmail}
                </DetailItem>
                <DetailItem label="Hospital">{request.hospitalName}</DetailItem>
                <DetailItem label="Donation date">
                  {request.donationDate} at {request.donationTime}
                </DetailItem>
                <DetailItem label="Requested on">
                  {request.createdAt ? new Date(request.createdAt).toLocaleDateString() : '—'}
                </DetailItem>
                <DetailItem label="Address" wide>
                  {request.fullAddress}
                </DetailItem>
                {request.requestMessage && (
                  <DetailItem label="Message" wide>
                    {request.requestMessage}
                  </DetailItem>
                )}
              </dl>
            </section>

            <section className="flex flex-wrap gap-3" data-testid="request-actions">
              {canAcceptRequest(user, request) && (
                <Button onClick={() => setConfirm('accept')} data-testid="accept-request">
                  Accept this request
                </Button>
              )}
              {canMarkDone(user, request) && (
                <Button onClick={() => setConfirm('done')} data-testid="mark-done">
                  Mark as done
                </Button>
              )}
              {canCancelRequest(user, request) && (
                <Button variant="error" onClick={() => setConfirm('cancel')} data-testid="cancel-request">
                  Cancel request
                </Button>
              )}
              {canManageRequest(user, request) && (
                <>
                  <Link
                    href={`/dashboard/edit-donation-request/${request.id}`}
                    className="btn btn-outline"
                    data-testid="edit-request"
                  >
                    Edit
                  </Link>
                  <Button variant="error" onClick={() => setConfirm('delete')} data-testid="delete-request">
                    Delete
                  </Button>
                </>
              )}
              <Link href="/" className="btn btn-ghost">
                ← Home
              </Link>
            </section>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm === 'accept'
            ? 'Accept this donation request?'
            : confirm === 'done'
              ? 'Mark this donation as done?'
              : confirm === 'delete'
                ? 'Delete this request?'
                : 'Cancel this donation request?'
        }
        body={
          confirm === 'accept'
            ? 'You will become the assigned donor and other donors will no longer be able to accept it.'
            : confirm === 'done'
              ? 'This records the donation as completed and updates the donor’s statistics.'
              : confirm === 'delete'
                ? 'This request will be permanently removed. This cannot be undone.'
                : 'The request will be marked as canceled and donors will no longer see it as open.'
        }
        confirmLabel={
          confirm === 'accept'
            ? 'Accept request'
            : confirm === 'done'
              ? 'Mark as done'
              : confirm === 'delete'
                ? 'Delete'
                : 'Cancel request'
        }
        tone={confirm === 'accept' || confirm === 'done' ? 'primary' : 'error'}
        loading={busy}
        onConfirm={runAction}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
