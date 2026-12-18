/**
 * Chart data helpers for the dashboard statistics — pure functions (no React)
 * so they are unit-testable with plain Node (tests/dashboard-rules.test.mjs).
 *
 * The server sends plain count maps:
 *   requestsByStatus  { pending, inprogress, done, canceled }
 *   donorsByBloodGroup { 'O+': 12, … }
 * These turn them into render-ready segments/rows with percentages.
 */
import { DONATION_STATUS_LABELS } from './constants.js';

/** Tailwind/DaisyUI fill class per donation status (SVG donut segments). */
export const STATUS_COLORS = {
  pending: 'fill-warning',
  inprogress: 'fill-info',
  done: 'fill-success',
  canceled: 'fill-neutral',
};

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Donut segments for the status chart. Every canonical status appears (even
 * with 0) so the legend stays stable; arcs are drawn only for values > 0.
 *
 * @param {Record<string, number>} countsByStatus
 * @returns {Array<{key: string, label: string, value: number,
 *   percent: number, colorClass: string}>}
 */
export function toDonutSegments(countsByStatus) {
  const counts = countsByStatus || {};
  const total = Object.values(counts).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
  return Object.keys(DONATION_STATUS_LABELS).map((key) => {
    const value = Number.isFinite(counts[key]) ? counts[key] : 0;
    return {
      key,
      label: DONATION_STATUS_LABELS[key],
      value,
      percent: total ? round1((value / total) * 100) : 0,
      colorClass: STATUS_COLORS[key] || 'fill-neutral',
    };
  });
}

/**
 * Horizontal bar rows for the donors-by-blood-group chart: sorted by value
 * descending (ties alphabetical), each with its share of the total.
 *
 * @param {Record<string, number>} countsByGroup
 * @returns {{rows: Array<{label: string, value: number, percent: number}>,
 *   max: number, total: number}}
 */
export function toBarRows(countsByGroup) {
  const entries = Object.entries(countsByGroup || {}).filter(
    ([, value]) => Number.isFinite(value) && value > 0
  );
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const rows = entries
    .map(([label, value]) => ({ label, value, percent: total ? round1((value / total) * 100) : 0 }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  return { rows, max: rows.length ? rows[0].value : 0, total };
}

/** Format a funding amount — BDT (SSLCommerz platform), grouped digits. */
export function formatTaka(amount) {
  const n = Number.isFinite(amount) ? amount : 0;
  return `৳${n.toLocaleString('en-US')}`;
}
