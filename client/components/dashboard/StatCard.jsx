'use client';

/**
 * Dashboard statistic card — icon, big value, label and an optional hint
 * (used for the admin/volunteer home).
 *
 * @param {{icon: 'drop'|'funding'|'requests', label: string, value: string|number,
 *          hint?: string, testid?: string}} props
 */

/** Line icons (stroke = currentColor) keyed by the `icon` prop. */
const STAT_ICONS = {
  drop: <path d="M12 3.5s-6.5 7-6.5 10.9a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.5Z" />,
  funding: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6 9.5v.01M18 14.5v.01" />
    </>
  ),
  requests: (
    <>
      <path d="M7 3.5h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z" />
      <path d="M9.5 8.5h5M9.5 12.5h5M9.5 16.5h3" />
    </>
  ),
};

export default function StatCard({ icon, label, value, hint, testid }) {
  return (
    <div
      className="rounded-box border border-base-300 bg-base-100 p-5 shadow-sm"
      data-testid={testid || 'stat-card'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-base-content/60">{label}</div>
          <div className="mt-1 truncate text-3xl font-bold" data-testid={`${testid || 'stat-card'}-value`}>
            {value}
          </div>
          {hint && <div className="mt-1 text-xs text-base-content/50">{hint}</div>}
        </div>
        <span
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {STAT_ICONS[icon] || STAT_ICONS.drop}
          </svg>
        </span>
      </div>
    </div>
  );
}
