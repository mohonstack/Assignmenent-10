'use client';

/**
 * Reusable loading indicator (page / section level).
 *
 * @param {{label?: string, block?: boolean}} props
 */
export default function Spinner({ label = 'Loading…', block = false }) {
  const content = (
    <div className="flex items-center justify-center gap-3 py-6">
      <span className="loading loading-spinner loading-md text-primary" aria-hidden="true" />
      <span className="text-sm text-base-content/70">{label}</span>
    </div>
  );
  return block ? <div className="flex justify-center py-16">{content}</div> : content;
}
