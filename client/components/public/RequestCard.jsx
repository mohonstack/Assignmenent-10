/**
 * Shared card for one open (pending) donation request — used on the home
 * page preview and the /donation-requests list. Pure presentational.
 */
import Link from 'next/link';
import { formatDonationDate, formatDonationTime } from '@/lib/public-rules';

export default function RequestCard({ request }) {
  const dateLabel = formatDonationDate(request.donationDate);
  const timeLabel = formatDonationTime(request.donationTime);
  const when = [dateLabel, timeLabel].filter(Boolean).join(' · ');

  return (
    <article
      className="card border border-base-300 bg-base-100 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
      data-testid="public-request-card"
      data-id={request.id}
    >
      <div className="card-body gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-lg font-bold text-primary">
            {request.bloodGroup}
          </span>
          <span className="badge badge-success badge-outline">Open</span>
        </div>

        <div>
          <h3 className="card-title text-base">{request.recipientName}</h3>
          <p className="text-sm text-base-content/60">{request.hospitalName}</p>
        </div>

        <p className="flex items-start gap-1.5 text-sm text-base-content/70">
          <svg
            viewBox="0 0 24 24"
            className="mt-0.5 h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Zm0-8.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z" />
          </svg>
          <span>
            {request.recipientDistrict}
            {request.recipientUpazila ? `, ${request.recipientUpazila}` : ''}
          </span>
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-base-200 pt-3">
          <span className="text-sm text-base-content/70">{when || 'Date to be confirmed'}</span>
          <Link
            href={`/donation-requests/${request.id}`}
            className="btn btn-primary btn-xs rounded-full"
            data-testid="view-details"
          >
            View details
          </Link>
        </div>
      </div>
    </article>
  );
}
