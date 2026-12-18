'use client';

/**
 * /dashboard/create-donation-request — form to create a donation request.
 *
 * The requester name/email are prefilled from the account; email is
 * read-only (server-owned). On success the user lands on
 * "My donation requests" with a confirmation flash (?created=1).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { REQUESTS_API } from '@/lib/constants';
import RequestForm from '@/components/requests/RequestForm';

export default function CreateDonationRequestPage() {
  const router = useRouter();
  const { user } = useAuth();

  async function handleSubmit(values) {
    await api.post(REQUESTS_API, values);
    router.push('/dashboard/my-donation-requests?created=1');
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Create donation request</h1>
          <p className="text-sm text-base-content/70">
            Tell donors who needs blood, where and when.
          </p>
        </div>
        <Link href="/dashboard/my-donation-requests" className="btn btn-ghost btn-sm" data-testid="back-to-my-requests">
          ← My requests
        </Link>
      </header>

      <div className="rounded-box border border-base-300 bg-base-100 p-4 md:p-6">
        <RequestForm
          mode="create"
          user={user}
          onSubmit={handleSubmit}
          onCancel={() => router.push('/dashboard/my-donation-requests')}
        />
      </div>
    </div>
  );
}
