'use client';

/**
 * Donut chart of donation requests by status — pure SVG (no chart library).
 * Segments come from lib/chart-data.js#toDonutSegments; zero-value statuses
 * are skipped as arcs but stay in the legend.
 *
 * @param {{counts: Record<string, number>}} props
 */
import { toDonutSegments } from '@/lib/chart-data';

const SIZE = 160;
const RADIUS = 60;
const STROKE = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function StatusDonut({ counts = {} }) {
  const segments = toDonutSegments(counts);
  const drawn = segments.filter((s) => s.value > 0);
  const total = drawn.reduce((sum, s) => sum + s.value, 0);

  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between" data-testid="status-donut">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="h-40 w-40 shrink-0"
        role="img"
        aria-label="Requests by status"
      >
        {total === 0 ? (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            className="stroke-base-300"
            strokeWidth={STROKE}
          />
        ) : (
          drawn.map((segment) => {
            const length = (segment.value / total) * CIRCUMFERENCE;
            const dash = `${length} ${CIRCUMFERENCE - length}`;
            const element = (
              <circle
                key={segment.key}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                className={segment.colorClass}
                strokeWidth={STROKE}
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              >
                <title>{`${segment.label}: ${segment.value} (${segment.percent}%)`}</title>
              </circle>
            );
            offset += length;
            return element;
          })
        )}
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-base-content text-2xl font-bold"
        >
          {total}
        </text>
      </svg>

      <ul className="flex w-full flex-col gap-1.5 text-sm sm:w-auto" data-testid="donut-legend">
        {segments.map((segment) => (
          <li key={segment.key} className="flex items-center gap-2">
            <span className={`inline-block h-3 w-3 rounded-full ${segment.colorClass}`} aria-hidden="true" />
            <span className="text-base-content/70">{segment.label}</span>
            <span className="ml-auto font-semibold sm:ml-4">
              {segment.value}
              <span className="ml-1 font-normal text-base-content/50">({segment.percent}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
