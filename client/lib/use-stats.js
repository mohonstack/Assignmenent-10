'use client';

/**
 * Dashboard statistics hook — GET /api/v1/stats/dashboard (admin + volunteer).
 * Same shape as the other lib hooks: stable load(), reload() after a change.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { STATS_API } from './constants';

export function useDashboardStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`${STATS_API}/dashboard`);
      setStats(res.data);
    } catch (err) {
      setStats(null);
      setError(err.message || 'Could not load the dashboard statistics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { stats, loading, error, reload: load };
}
