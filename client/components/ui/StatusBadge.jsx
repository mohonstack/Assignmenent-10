'use client';

/**
 * Donation status badge with a colour per state.
 *   pending → warning · inprogress → info · done → success · canceled → error
 *
 * @param {{status: string}} props
 */
import { DONATION_STATUS_LABELS } from '@/lib/constants';

const TONES = {
  pending: 'badge-warning',
  inprogress: 'badge-info',
  done: 'badge-success',
  canceled: 'badge-error',
};

export default function StatusBadge({ status }) {
  const label = DONATION_STATUS_LABELS[status] || status || 'Unknown';
  return (
    <span
      className={`badge ${TONES[status] || 'badge-ghost'}`}
      data-testid="status-badge"
      data-status={status || 'unknown'}
    >
      {label}
    </span>
  );
}
