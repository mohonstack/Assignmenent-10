'use client';

/**
 * Shown when a role opens a page it may not use (e.g. a volunteer visiting
 * /dashboard/all-users). The server refuses the underlying APIs anyway —
 * this is the UI half of the permission.
 */
import Link from 'next/link';

export default function AccessDenied({
  message = 'Your role does not have permission to open this page.',
  href = '/dashboard',
  backLabel = 'Back to dashboard',
}) {
  return (
    <div
      className="flex flex-col items-center gap-4 rounded-box border border-base-300 bg-base-100 p-10 text-center"
      data-testid="access-denied"
    >
      <span className="text-5xl" aria-hidden="true">
        🚫
      </span>
      <h1 className="text-xl font-bold">Access denied</h1>
      <p className="max-w-md text-sm text-base-content/70">{message}</p>
      <Link href={href} className="btn btn-primary btn-sm" data-testid="denied-back">
        {backLabel}
      </Link>
    </div>
  );
}
