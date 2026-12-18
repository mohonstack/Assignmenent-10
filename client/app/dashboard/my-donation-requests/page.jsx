'use client';

/**
 * /dashboard/my-donation-requests — the caller's own requests with
 * status filtering, free-text search, pagination, confirmation modals for
 * cancel/delete and success/error feedback.
 *
 * Query flags (?created=1) are read from window.location on mount — the
 * same approach the login page uses for ?next (no useSearchParams, so no
 * Suspense boundary is needed at build time).
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { REQUESTS_API } from '@/lib/constants';
import { useMyRequests } from '@/lib/use-requests';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Pagination from '@/components/ui/Pagination';
import Spinner from '@/components/ui/Spinner';
import RequestFilters from '@/components/requests/RequestFilters';
import RequestsTable from '@/components/requests/RequestsTable';

export default function MyDonationRequestsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [flash, setFlash] = useState(null); // success/info messages
  const [actionError, setActionError] = useState(null);
  const [confirming, setConfirming] = useState(null); // { type: 'cancel'|'delete', request }
  const [busyId, setBusyId] = useState(null);

  const { requests, meta, loading, error: loadError, reload } = useMyRequests({ page, status, search });

  // New filter → back to page 1.
  useEffect(() => {
    setPage(1);
  }, [status, search]);

  // One-shot flash messages after redirects (?created=1, ?deleted=1, …).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('created')) {
      setFlash('Donation request created — it is now waiting for a donor.');
    } else if (params.get('deleted')) {
      setFlash('Donation request deleted.');
    }
  }, []);

  const retry = useCallback(() => reload(), [reload]);

  async function runConfirmedAction() {
    if (!confirming) return;
    const { type, request } = confirming;
    setBusyId(request.id);
    setActionError(null);
    try {
      if (type === 'delete') {
        await api.delete(`${REQUESTS_API}/${request.id}`);
        setFlash('Donation request deleted.');
        setConfirming(null);
        // Last row of a later page → step back so the page still has rows.
        if (requests.length === 1 && page > 1) setPage(page - 1);
        else await reload();
      } else {
        await api.post(`${REQUESTS_API}/${request.id}/cancel`);
        setFlash('Donation request canceled.');
        setConfirming(null);
        await reload();
      }
    } catch (err) {
      setActionError(err?.message || 'The action could not be completed');
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My donation requests</h1>
          <p className="text-sm text-base-content/70">
            Requests you created — edit them, or cancel/delete while they are open.
          </p>
        </div>
        <Link href="/dashboard/create-donation-request" className="btn btn-primary btn-sm" data-testid="create-request-link">
          + New request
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
      {loadError && (
        <Alert tone="error" title="Could not load your requests">
          <div className="flex items-center gap-3 mt-1">
            <span>{loadError}</span>
            <Button variant="ghost" size="sm" onClick={retry}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      <RequestFilters
        status={status}
        search={search}
        onStatusChange={setStatus}
        onSearchChange={setSearch}
        onReset={() => {
          setStatus('');
          setSearch('');
        }}
      />

      {loading ? (
        <Spinner label="Loading your requests…" />
      ) : (
        <RequestsTable
          requests={requests}
          user={user}
          onCancelRequest={(request) => setConfirming({ type: 'cancel', request })}
          onDeleteRequest={(request) => setConfirming({ type: 'delete', request })}
          busyId={busyId}
        />
      )}

      {meta && !loading && (
        <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirming?.type === 'delete' ? 'Delete this request?' : 'Cancel this request?'}
        body={
          confirming?.type === 'delete'
            ? `“${confirming?.request?.recipientName}” at ${confirming?.request?.hospitalName} will be permanently removed.`
            : `“${confirming?.request?.recipientName}” at ${confirming?.request?.hospitalName} will be marked as canceled.`
        }
        confirmLabel={confirming?.type === 'delete' ? 'Delete' : 'Cancel request'}
        tone={confirming?.type === 'delete' ? 'error' : 'primary'}
        loading={Boolean(busyId)}
        onConfirm={runConfirmedAction}
        onClose={() => setConfirming(null)}
      />
    </div>
  );
}
