'use client';

/**
 * Filter bar for donation request lists: status select (applies
 * immediately) + free-text search (applies on submit) + reset.
 *
 * @param {{status: string, search: string,
 *          onStatusChange: (v: string) => void,
 *          onSearchChange: (v: string) => void,
 *          onReset: () => void}} props
 */
import { useEffect, useState } from 'react';
import { DONATION_STATUSES, DONATION_STATUS_LABELS } from '@/lib/constants';

export default function RequestFilters({ status, search, onStatusChange, onSearchChange, onReset }) {
  const [draft, setDraft] = useState(search);

  // Keep the input in sync when the parent resets (or URL state changes).
  useEffect(() => {
    setDraft(search);
  }, [search]);

  return (
    <form
      data-testid="request-filters"
      onSubmit={(event) => {
        event.preventDefault();
        onSearchChange(draft.trim());
      }}
      className="flex flex-col md:flex-row gap-3 md:items-end"
    >
      <div className="md:w-52">
        <label htmlFor="filter-status" className="label pb-1 pt-0">
          <span className="label-text text-sm">Status</span>
        </label>
        <select
          id="filter-status"
          className="select select-bordered w-full"
          value={status}
          onChange={(event) => onStatusChange(event.target.value)}
          data-testid="filter-status"
        >
          <option value="">All statuses</option>
          {DONATION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {DONATION_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1">
        <label htmlFor="filter-search" className="label pb-1 pt-0">
          <span className="label-text text-sm">Search</span>
        </label>
        <div className="join w-full">
          <input
            id="filter-search"
            type="search"
            className="input input-bordered join-item w-full"
            placeholder="Recipient or hospital…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            data-testid="filter-search"
          />
          <button type="submit" className="btn btn-primary join-item" data-testid="filter-apply">
            Filter
          </button>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          setDraft('');
          onReset();
        }}
        data-testid="filter-reset"
      >
        Reset
      </button>
    </form>
  );
}
