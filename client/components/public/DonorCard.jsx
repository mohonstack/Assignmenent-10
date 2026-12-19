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
            📍 {donor.district || '—'}
            {donor.upazila ? `, ${donor.upazila}` : ''}
          </p>
        </div>
        <span className="badge badge-primary badge-lg">{donor.bloodGroup}</span>
      </div>
    </article>
  );
}
