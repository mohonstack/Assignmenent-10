'use client';

/**
 * /dashboard/edit-donation-request/[id] — load the request, then reuse the
 * shared RequestForm to save changes (PATCH). Shows loading / error states
 * and a success alert after a save; status and ownership fields are not
 * editable here (the server ignores them anyway — rule 10 + dedicated
 * status endpoints).
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { REQUESTS_API } from '@/lib/constants';
import { useAuth } from '@/lib/auth';
import { isStaff } from '@/lib/request-permissions';
import { useRequest } from '@/lib/use-requests';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import RequestForm from '@/components/requests/RequestForm';
import StatusBadge from '@/components/ui/StatusBadge';

export default function EditDonationRequestPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { request, loading, error, reload } = useRequest(id);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // Staff edit from the all-requests list, donors from their own list.
  const back = isStaff(user)
    ? { href: '/dashboard/all-blood-donation-request', label: '← All requests' }
    : { href: '/dashboard/my-donation-requests', label: '← My requests' };

  async function handleSave(values) {
    setSaved(false);
    setSaveError(null);
    try {
      await api.patch(`${REQUESTS_API}/${id}`, values);
      setSaved(true);
      await reload();
    } catch (err) {
      setSaveError(err?.message || 'Could not save the changes');
      throw err; // let the form map field-level errors
    }
  }

  if (loading) {
    return <Spinner label="Loading the request…" block />;
  }

  if (error || !request) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error" title="Could not open this request">
          {error || 'The donation request could not be found.'}
        </Alert>
        <div>
          <Link href="/dashboard/my-donation-requests" className="btn btn-ghost btn-sm">
            ← Back to my requests
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">Edit donation request</h1>
          <StatusBadge status={request.donationStatus} />
        </div>
        <Link href={back.href} className="btn btn-ghost btn-sm" data-testid="back-to-my-requests">
          {back.label}
        </Link>
      </header>

      {saved && (
        <Alert tone="success" onDismiss={() => setSaved(false)}>
          Donation request updated.
        </Alert>
      )}
      {saveError && (
        <Alert tone="error" onDismiss={() => setSaveError(null)}>
          {saveError}
        </Alert>
      )}

      <div className="rounded-box border border-base-300 bg-base-100 p-4 md:p-6">
        <RequestForm
          mode="edit"
          initial={request}
          onSubmit={handleSave}
          onCancel={() => router.push(back.href)}
        />
      </div>

      <p className="text-xs text-base-content/60">
        Status changes happen from the request page (accept / done / cancel) — the status field is not editable here.
      </p>
    </div>
  );
}
