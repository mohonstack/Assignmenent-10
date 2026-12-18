'use client';

/**
 * /dashboard/all-blood-donation-request — staff list of every request.
 *   admin + volunteer may open it (server: GET list is requireStaff)
 *   filters (status + search) + pagination over all requests
 *   actions are permission-driven: volunteers get status transitions only
 *   (accept/done/cancel), admins additionally get edit + delete
 * Donors hit AccessDenied — and the API refuses them anyway.
 */
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { REQUESTS_API } from '@/lib/constants';
import { canAccessRoute } from '@/lib/dashboard-nav';
import { useAllRequests } from '@/lib/use-requests';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Pagination from '@/components/ui/Pagination';
import AccessDenied from '@/components/layout/AccessDenied';
import RequestsTable from '@/components/requests/RequestsTable';
import RequestFilters from '@/components/requests/RequestFilters';

const ACTION_FLASH = {
  accept: 'Request accepted — you are now the assigned donor.',
  done: 'Donation marked as done. Thank you!',
  cancel: 'Donation request canceled.',
  delete: 'Donation request deleted.',
};

const CONFIRM_COPY = {
  accept: {
    title: 'Accept this request?',
    body: 'You will become the assigned donor and other donors will no longer be able to accept it.',
    label: 'Accept',
    tone: 'primary',
  },
  done: {
    title: 'Mark this donation as done?',
    body: 'The requester will see the request as completed and it will count towards your donation history.',
    label: 'Mark as done',
    tone: 'primary',
  },
  cancel: {
    title: 'Cancel this request?',
    body: 'The request will be marked as canceled and donors will no longer see it as open.',
    label: 'Cancel request',
    tone: 'error',
  },
  delete: {
    title: 'Delete this request?',
    body: 'This request will be permanently removed. This cannot be undone.',
    label: 'Delete',
    tone: 'error',
  },
};

export default function AllBloodDonationRequestsPage() {
  const { user, loading: authLoading } = useAuth();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const { requests, meta, loading, error, reload } = useAllRequests({ page, status, search });

  const [flash, setFlash] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirming, setConfirming] = useState(null); // { type, request }

  const allowed = canAccessRoute(user?.role, '/dashboard/all-blood-donation-request');

  async function runAction() {
    if (!confirming) return;
    const { type, request } = confirming;
    setBusyId(request.id);
    setActionError(null);
    try {
      if (type === 'delete') {
        await api.delete(`${REQUESTS_API}/${request.id}`);
      } else {
        await api.post(`${REQUESTS_API}/${request.id}/${type}`);
      }
      setFlash(ACTION_FLASH[type]);
      setConfirming(null);
      // Last row of a later page → step back so the page still has rows.
      if (type === 'delete' && requests.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await reload();
      }
    } catch (err) {
      setActionError(err?.message || 'The action could not be completed');
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || !user) return <Spinner label="Checking your session…" block />;

  if (!allowed) {
    return <AccessDenied message="Only admins and volunteers can view all donation requests." />;
  }

  const confirm = confirming ? CONFIRM_COPY[confirming.type] : null;

  return (
    <div className="flex flex-col gap-6" data-testid="all-requests-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">All blood donation requests</h1>
          <p className="text-sm text-base-content/60">
            Every request on the platform — filter, and update donation statuses.
          </p>
        </div>
        <Link href="/dashboard" className="btn btn-ghost btn-sm">
          ← Dashboard
        </Link>
      </header>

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
      {error && (
        <Alert tone="error" title="Could not load requests">
          <div className="mt-1 flex items-center gap-3">
            <span>{error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => reload()}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      <RequestFilters
        status={status}
        search={search}
        onStatusChange={(value) => {
          setPage(1);
          setStatus(value);
        }}
        onSearchChange={(value) => {
          setPage(1);
          setSearch(value);
        }}
        onReset={() => {
          setStatus('');
          setSearch('');
          setPage(1);
        }}
      />

      {loading ? (
        <Spinner label="Loading requests…" block />
      ) : (
        <RequestsTable
          requests={requests}
          user={user}
          showRequester
          onAcceptRequest={(request) => setConfirming({ type: 'accept', request })}
          onDoneRequest={(request) => setConfirming({ type: 'done', request })}
          onCancelRequest={(request) => setConfirming({ type: 'cancel', request })}
          onDeleteRequest={(request) => setConfirming({ type: 'delete', request })}
          busyId={busyId}
          emptyTitle="No requests match your filters"
          emptyBody="Try a different status or search term."
        />
      )}

      {meta && !loading && requests.length > 0 && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          label="requests"
          onPage={setPage}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirm?.title || ''}
        body={confirm?.body || ''}
        confirmLabel={confirm?.label || 'Confirm'}
        tone={confirm?.tone || 'primary'}
        loading={Boolean(busyId)}
        onConfirm={runAction}
        onClose={() => setConfirming(null)}
      />
    </div>
  );
}
