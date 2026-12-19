/**
 * /search — donor search (server component for metadata + the client
 * search widget with its Bangladesh district/upazila selectors).
 */
import DonorSearch from '@/components/search/DonorSearch';

export const metadata = {
  title: 'Find a donor — LifeDrop',
  description:
    'Search active blood donors by blood group, district and upazila across Bangladesh. Donor contact details stay private — only name, blood group and location are shown.',
};

export default function SearchPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="max-w-2xl">
        <span className="text-sm font-semibold uppercase tracking-widest text-primary">
          Donor search
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Find a donor</h1>
        <p className="mt-3 text-base-content/70">
          Pick a blood group to see active donors — optionally narrow the results by district and
          upazila. We show name, blood group and location only; contact details are never exposed.
        </p>
      </header>

      <DonorSearch />
    </div>
  );
}
