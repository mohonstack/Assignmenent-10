'use client';

/**
 * Horizontal bar chart of donors by blood group — pure HTML/CSS (no chart
 * library). Rows come from lib/chart-data.js#toBarRows (sorted desc).
 *
 * @param {{counts: Record<string, number>}} props
 */
import { toBarRows } from '@/lib/chart-data';

export default function GroupBars({ counts = {} }) {
  const { rows, max, total } = toBarRows(counts);

  return (
    <div className="flex flex-col gap-3" data-testid="group-bars">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Donors by blood group</h3>
        <span className="text-xs text-base-content/50">{total} donors</span>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-base-content/60" data-testid="group-bars-empty">
          No donor data yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center gap-3" data-testid="group-bar-row">
              <span className="w-10 shrink-0 text-sm font-semibold">{row.label}</span>
              <div className="h-4 flex-1 overflow-hidden rounded-full bg-base-200">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${max ? (row.value / max) * 100 : 0}%` }}
                  data-testid="group-bar-fill"
                />
              </div>
              <span className="w-20 shrink-0 text-right text-xs text-base-content/60">
                {row.value} ({row.percent}%)
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
