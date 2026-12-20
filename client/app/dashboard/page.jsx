'use client';

/**
 * /dashboard — role-aware home.
 *   donor     → welcome + the 3 most recent personal requests (+ View all);
 *               the recent section is hidden entirely when there are none
 *   admin / volunteer → statistics cards + charts (same data for both)
 * Loading, error and empty states everywhere; the server decides what each
 * role may fetch (stats are staff-only, /mine is always own data).
 */
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useDashboardStats } from '@/lib/use-stats';
import { useMyRequests } from '@/lib/use-requests';
import { formatTaka } from '@/lib/chart-data';
import { isStaff } from '@/lib/request-permissions';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import RequestsTable from '@/components/requests/RequestsTable';
import StatCard from '@/components/dashboard/StatCard';
import StatusDonut from '@/components/dashboard/StatusDonut';
import GroupBars from '@/components/dashboard/GroupBars';

export default function DashboardPage() {
  const { user, loading } = useAuth();

  if (loading || !user) {
    return <Spinner label="Loading your dashboard…" block />;
  }

  return isStaff(user) ? <StaffHome /> : <DonorHome user={user} />;
}

/** Admin + volunteer: statistics cards and charts. */
function StaffHome() {
  const { stats, loading, error, reload } = useDashboardStats();

  if (loading) return <Spinner label="Loading statistics…" block />;

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error" title="Could not load statistics">
          <div className="mt-1 flex items-center gap-3">
            <span>{error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>
              Retry
            </button>
          </div>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="staff-home">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-base-content/60">Platform overview — statistics for admins and volunteers.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/all-blood-donation-request" className="btn btn-primary btn-sm rounded-full" data-testid="quick-all-requests">
            All donation requests
          </Link>
          <Link href="/dashboard/all-users" className="btn btn-outline btn-sm rounded-full" data-testid="quick-all-users">
            Manage users
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard icon="drop" label="Total donors" value={stats.totalDonors} testid="stat-donors" />
        <StatCard icon="funding" label="Total funding" value={formatTaka(stats.totalFunding)} hint="Verified payments only" testid="stat-funding" />
        <StatCard icon="requests" label="Total donation requests" value={stats.totalDonationRequests} testid="stat-requests" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-box border border-base-300 bg-base-100 p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-base-content/50">
            Requests by status
          </h2>
          <StatusDonut counts={stats.requestsByStatus} />
        </section>
        <section className="rounded-box border border-base-300 bg-base-100 p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-base-content/50">
            Donor pool
          </h2>
          <GroupBars counts={stats.donorsByBloodGroup} />
        </section>
      </div>
    </div>
  );
}

/** Donor: welcome + up to 3 recent personal requests. */
function DonorHome({ user }) {
  const { requests, loading, error, reload } = useMyRequests({ page: 1, limit: 3 });

  return (
    <div className="flex flex-col gap-6" data-testid="donor-home">
      <header className="rounded-box border border-base-300 bg-base-100 p-6 shadow-sm">
        <h1 className="text-2xl font-bold" data-testid="welcome-message">
          Welcome back, {user.name}
        </h1>
        <p className="mt-1 text-sm text-base-content/60">
          Thank you for being part of the blood donation community.
        </p>
      </header>

      {loading && <Spinner label="Loading your recent requests…" block />}

      {!loading && error && (
        <Alert tone="error" title="Could not load your requests">
          <div className="mt-1 flex items-center gap-3">
            <span>{error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      {!loading && !error && requests.length === 0 && (
        <div
          className="flex flex-col items-center gap-3 rounded-box border border-dashed border-base-300 bg-base-100 p-8 text-center"
          data-testid="dashboard-empty"
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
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
          <p className="font-semibold">No donation requests yet</p>
          <p className="text-sm text-base-content/70">
            Create your first request and donors can accept it.
          </p>
          <Link href="/dashboard/create-donation-request" className="btn btn-primary btn-sm rounded-full">
            Create a request
          </Link>
        </div>
      )}

      {!loading && !error && requests.length > 0 && (
        <section className="flex flex-col gap-4" data-testid="recent-requests">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Your recent requests</h2>
            <Link href="/dashboard/my-donation-requests" className="btn btn-outline btn-sm" data-testid="view-all-requests">
              View all requests
            </Link>
          </div>
          <RequestsTable requests={requests} user={user} />
          <p className="text-xs text-base-content/50">Showing the {requests.length} most recent.</p>
        </section>
      )}
    </div>
  );
}
