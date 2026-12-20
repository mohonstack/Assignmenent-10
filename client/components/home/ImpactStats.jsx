'use client';

/**
 * Impact counters band under the hero — fed by the PUBLIC
 * GET /api/v1/stats/home endpoint. While the request is in flight (or if
 * the API is unreachable) the numbers render as em-dashes so the section
 * never blocks or breaks the landing page.
 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { STATS_API } from '@/lib/constants';

const ITEMS = [
  { key: 'totalDonors', label: 'Registered donors', testid: 'impact-donors' },
  { key: 'totalDonationRequests', label: 'Donation requests', testid: 'impact-requests' },
  { key: 'pendingRequests', label: 'Open right now', testid: 'impact-open' },
];

export default function ImpactStats() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`${STATS_API}/home`)
      .then((res) => {
        if (!cancelled) setStats(res.data);
      })
      .catch(() => {
        /* decorative band — silently show placeholders */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="border-b border-base-300 bg-base-100" aria-label="LifeDrop in numbers">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-3">
        {ITEMS.map((item) => {
          const value = stats && Number.isFinite(stats[item.key]) ? stats[item.key].toLocaleString('en-US') : '—';
          return (
            <div key={item.key} className="text-center sm:text-left">
              <p
                className="text-4xl font-extrabold tracking-tight text-primary sm:text-5xl"
                data-testid={item.testid}
              >
                {value}
              </p>
              <p className="mt-2 text-sm font-medium uppercase tracking-wider text-base-content/60">
                {item.label}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
