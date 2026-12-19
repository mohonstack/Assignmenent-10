'use client';

/**
 * /search — donor search form + results.
 *
 * Selectors: blood group (required), district (Bangladesh dataset), upazila
 * (dependent — only lists the chosen district's upazilas and resets when the
 * district changes). Before the first search the results area shows an idle
 * panel (never stale results); changing a filter returns to that panel.
 * Results come from the public GET /api/v1/donors endpoint, which returns
 * only {name, avatar, bloodGroup, district, upazila} — so no private data
 * can be rendered here even by accident.
 */
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { BLOOD_GROUPS } from '@/lib/constants';
import { DISTRICTS, upazilasForDistrict } from '@/data/bd-geo';
import { validateDonorSearch } from '@/lib/public-rules';
import DonorCard from '@/components/public/DonorCard';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';
import Pagination from '@/components/ui/Pagination';
import Spinner from '@/components/ui/Spinner';

const PAGE_SIZE = 12;

export default function DonorSearch() {
  const [form, setForm] = useState({ bloodGroup: '', districtId: '', upazila: '' });
  const [errors, setErrors] = useState({});
  const [phase, setPhase] = useState('idle'); // idle | loading | done | error
  const [result, setResult] = useState(null); // {donors, meta}
  const [errorMessage, setErrorMessage] = useState(null);
  const [page, setPage] = useState(1);

  const upazilas = useMemo(() => upazilasForDistrict(form.districtId), [form.districtId]);
  const selectedDistrict = DISTRICTS.find((district) => district.id === form.districtId) || null;

  /** Any filter edit invalidates the current result set. */
  function setField(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'districtId') next.upazila = ''; // dependent dropdown resets
      return next;
    });
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setPhase('idle');
    setResult(null);
    setPage(1);
  }

  async function runSearch(nextPage = 1) {
    const nextErrors = validateDonorSearch({
      bloodGroup: form.bloodGroup,
      district: selectedDistrict ? selectedDistrict.name : '',
      upazila: form.upazila,
    });
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      setPhase('idle');
      setResult(null);
      return;
    }

    setPhase('loading');
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        bloodGroup: form.bloodGroup,
        page: String(nextPage),
        limit: String(PAGE_SIZE),
      });
      if (selectedDistrict) params.set('district', selectedDistrict.name);
      if (form.upazila) params.set('upazila', form.upazila);

      const res = await api.get(`/api/v1/donors?${params.toString()}`);
      setResult({ donors: res.data.donors || [], meta: res.meta || null });
      setPage(nextPage);
      setPhase('done');
    } catch (err) {
      setErrorMessage(err?.message || 'The donor list could not be loaded.');
      setPhase('error');
    }
  }

  function reset() {
    setForm({ bloodGroup: '', districtId: '', upazila: '' });
    setErrors({});
    setResult(null);
    setErrorMessage(null);
    setPage(1);
    setPhase('idle');
  }

  const busy = phase === 'loading';

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[340px_1fr]">
      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          runSearch(1);
        }}
        noValidate
        className="h-fit rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm lg:sticky lg:top-24"
        data-testid="search-form"
      >
        <h2 className="font-bold">Filter donors</h2>
        <p className="mt-1 text-xs text-base-content/60">All fields are optional except the blood group.</p>

        <FormField label="Blood group" htmlFor="search-blood-group" required error={errors.bloodGroup} className="mt-3">
          {(props) => (
            <select
              {...props}
              className="select select-bordered w-full"
              value={form.bloodGroup}
              onChange={(event) => setField('bloodGroup', event.target.value)}
            >
              <option value="">Select blood group</option>
              {BLOOD_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField label="District" htmlFor="search-district" error={errors.district} className="mt-1">
          {(props) => (
            <select
              {...props}
              className="select select-bordered w-full"
              value={form.districtId}
              onChange={(event) => setField('districtId', event.target.value)}
            >
              <option value="">All districts</option>
              {DISTRICTS.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          label="Upazila"
          htmlFor="search-upazila"
          error={errors.upazila}
          hint={form.districtId ? undefined : 'Pick a district first'}
          className="mt-1"
        >
          {(props) => (
            <select
              {...props}
              className="select select-bordered w-full disabled:opacity-60"
              value={form.upazila}
              disabled={!form.districtId}
              onChange={(event) => setField('upazila', event.target.value)}
            >
              <option value="">All upazilas</option>
              {upazilas.map((upazila) => (
                <option key={upazila.id} value={upazila.name}>
                  {upazila.name}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <div className="mt-4 flex gap-2">
          <Button type="submit" loading={busy} className="flex-1" data-testid="search-submit">
            {busy ? 'Searching…' : 'Search donors'}
          </Button>
          {phase !== 'idle' && (
            <Button variant="ghost" onClick={reset} data-testid="search-reset">
              Reset
            </Button>
          )}
        </div>
      </form>

      {/* ── Results ─────────────────────────────────────────────────────── */}
      <div>
        {phase === 'idle' && (
          <div
            className="grid place-items-center rounded-2xl border border-dashed border-base-300 bg-base-200/60 p-10 text-center"
            data-testid="search-idle"
          >
            <svg viewBox="0 0 24 24" className="h-12 w-12 text-base-content/30" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M12 3c0 0-6 7.2-6 11.4a6 6 0 0 0 12 0C18 10.2 12 3 12 3Z" strokeLinejoin="round" />
              <path d="M9.5 14.5h1.7l1-1.8 1.3 3.4.9-1.6h1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2 className="mt-4 text-lg font-bold">Donors appear here after you search</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-base-content/70">
              Pick a blood group — then narrow it down by district and upazila — and press
              <span className="font-semibold"> Search donors</span>.
            </p>
          </div>
        )}

        {phase === 'error' && (
          <div className="rounded-2xl border border-base-300 bg-base-100 p-6">
            <Alert tone="error" title="Search failed">
              {errorMessage}
            </Alert>
            <Button className="btn-outline mt-4" onClick={() => runSearch(page)} data-testid="search-retry">
              Try again
            </Button>
          </div>
        )}

        {phase === 'loading' && (
          <div className="rounded-2xl border border-base-300 bg-base-100 p-6">
            <Spinner label="Searching donors…" block />
          </div>
        )}

        {phase === 'done' && result && (
          <div data-testid="search-results">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-base-content/70" data-testid="search-count">
                <span className="font-bold text-base-content">{result.meta?.total ?? result.donors.length}</span>{' '}
                donor{(result.meta?.total ?? result.donors.length) === 1 ? '' : 's'} found
                {selectedDistrict ? ` in ${selectedDistrict.name}` : ''}
                {form.upazila ? `, ${form.upazila}` : ''}
              </p>
              <p className="text-xs text-base-content/50">Showing active donors only · contact details stay private</p>
            </div>

            {result.donors.length === 0 ? (
              <div
                className="mt-4 rounded-2xl border border-dashed border-base-300 bg-base-200/60 p-10 text-center"
                data-testid="search-empty"
              >
                <h2 className="text-lg font-bold">No donors match those filters</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-base-content/70">
                  Try another blood group, widen the district, or clear the upazila — new donors
                  register every day.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {result.donors.map((donor, index) => (
                    <DonorCard key={`${donor.name}-${index}`} donor={donor} />
                  ))}
                </div>
                {result.meta && (
                  <div className="mt-6">
                    <Pagination
                      page={result.meta.page}
                      totalPages={result.meta.totalPages}
                      total={result.meta.total}
                      onPage={(nextPage) => runSearch(nextPage)}
                      label="donors"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
