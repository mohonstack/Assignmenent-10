'use client';

/**
 * Dashboard statistic card — icon, big value, label and an optional hint
 * (used for the admin/volunteer home).
 *
 * @param {{icon: string, label: string, value: string|number,
 *          hint?: string, testid?: string}} props
 */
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
        <span className="text-3xl" aria-hidden="true">
          {icon}
        </span>
      </div>
    </div>
  );
}
