'use client';

/**
 * Home "featured" section — the three most recent OPEN requests from the
 * anonymous GET /api/v1/donations/requests/public endpoint, with a link to
 * the full list. Loading shows a spinner; empty/error hides the section so
 * the landing page never looks broken when the API is quiet or down.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { REQUESTS_API } from '@/lib/constants';
import RequestCard from '@/components/public/RequestCard';
import Spinner from '@/components/ui/Spinner';

export default function RecentRequests() {
  const [state, setState] = useState({ loading: true, requests: [], failed: false });

  useEffect(() => {
    let cancelled = false;
    api
      .get(`${REQUESTS_API}/public?page=1&limit=3`)
      .then((res) => {
        if (!cancelled) setState({ loading: false, requests: res.data.requests || [], failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, requests: [], failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.failed) return null; // decorative — hide instead of erroring the home page

  return (
    <section className="bg-base-100 py-14 md:py-20" aria-labelledby="open-heading" data-testid="home-open-requests">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="text-sm font-semibold uppercase tracking-widest text-primary">Featured</span>
            <h2 id="open-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Open blood requests
            </h2>
            <p className="mt-3 text-base-content/70">
              Fresh requests from people who need blood right now — every card is a chance to
              help.
            </p>
          </div>
          <Link
            href="/donation-requests"
            className="btn btn-outline btn-primary rounded-full"
            data-testid="home-view-all"
          >
            View all requests →
          </Link>
        </div>

        {state.loading ? (
          <Spinner label="Loading open requests…" />
        ) : state.requests.length === 0 ? (
          <p
            className="mt-8 rounded-2xl border border-dashed border-base-300 bg-base-200/60 p-8 text-center text-base-content/70"
            data-testid="home-open-empty"
          >
            No open requests right now — check back soon, or{' '}
            <Link href="/register" className="link link-primary font-medium">
              become the first donor
            </Link>
            .
          </p>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {state.requests.map((request) => (
              <RequestCard key={request.id} request={request} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
