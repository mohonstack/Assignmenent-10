/**
 * Result card for one donor from the public search — ONLY the fields the
 * endpoint returns (name, avatar, blood group, district, upazila); contact
 * details are never rendered because they are never sent.
 */
import Avatar from '@/components/ui/Avatar';

export default function DonorCard({ donor }) {
  return (
    <article className="card border border-base-300 bg-base-100 shadow-sm transition hover:-translate-y-1 hover:shadow-lg" data-testid="donor-card">
      <div className="card-body flex-row items-center gap-4 p-5">
        <Avatar src={donor.avatar} name={donor.name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-bold">{donor.name}</h3>
          <p className="truncate text-sm text-base-content/60">
            <svg
              viewBox="0 0 24 24"
              className="mr-1 inline-block h-3.5 w-3.5 align-[-3px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Zm0-8.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z" />
            </svg>
            {donor.district || '—'}
            {donor.upazila ? `, ${donor.upazila}` : ''}
          </p>
        </div>
        <span className="badge badge-primary badge-lg">{donor.bloodGroup}</span>
      </div>
    </article>
  );
}
