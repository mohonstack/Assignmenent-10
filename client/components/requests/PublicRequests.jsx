'use client';

/**
 * /donation-requests list — paginated cards of OPEN (pending) requests from
 * the anonymous GET /api/v1/donations/requests/public endpoint.
 * States: loading spinner · error alert with retry · empty panel · grid.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { REQUESTS_API } from '@/lib/constants';
import RequestCard from '@/components/public/RequestCard';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import Spinner from '@/components/ui/Spinner';

const PAGE_SIZE = 9;

export default function PublicRequests() {
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, requests: [], meta: null, error: null });

  const load = useCallback(async (nextPage) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await api.get(`${REQUESTS_API}/public?page=${nextPage}&limit=${PAGE_SIZE}`);
      setState({
        loading: false,
        requests: res.data.requests || [],
        meta: res.meta || null,
        error: null,
      });
    } catch (err) {
      setState((prev) => ({
        loading: false,
        requests: [],
        meta: prev.meta,
        error: err?.message || 'The requests could not be loaded.',
      }));
    }
  }, []);

  useEffect(() => {
    load(page);
  }, [page, load]);

  if (state.error && !state.loading) {
    return (
      <div className="mt-8 flex flex-col items-center gap-4">
        <Alert tone="error" title="Could not load requests">
          {state.error}
        </Alert>
        <Button className="btn-outline" onClick={() => load(page)} data-testid="public-retry">
          Try again
        </Button>
      </div>
    );
  }

  if (state.loading) {
    return (
      <div className="mt-8">
        <Spinner label="Loading open requests…" block />
      </div>
    );
  }

  if (state.requests.length === 0) {
    return (
      <div
        className="mt-8 rounded-2xl border border-dashed border-base-300 bg-base-200/60 p-12 text-center"
        data-testid="public-requests-empty"
      >
        <span
          className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary"
          aria-hidden="true"
        >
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
        <h2 className="mt-3 text-lg font-bold">No open donation requests right now</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-base-content/70">
          When someone needs blood they post a request here — it disappears the moment a donor
          accepts or it is completed. Check back soon, or find a donor instead.
        </p>
        <Link href="/search" className="btn btn-primary btn-sm mt-5 rounded-full">
          Search for a donor
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {state.requests.map((request) => (
          <RequestCard key={request.id} request={request} />
        ))}
      </div>
      {state.meta && (
        <div className="mt-6">
          <Pagination
            page={state.meta.page}
            totalPages={state.meta.totalPages}
            total={state.meta.total}
            onPage={setPage}
            label="open requests"
          />
        </div>
      )}
    </div>
  );
}
