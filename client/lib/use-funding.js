'use client';

/**
 * Funding records hook — GET /api/v1/funding (public, verified payments
 * only). Same shape as the other lib hooks: stable load(), reload() after a
 * payment completes.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { FUNDING_API } from './constants';

export function useFunding({ limit = 50 } = {}) {
  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`${FUNDING_API}?limit=${limit}`);
      setRecords(res.data.funding || []);
      setMeta(res.meta || null);
    } catch (err) {
      setRecords([]);
      setMeta(null);
      setError(err.message || 'Could not load funding records');
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    load();
  }, [load]);

  return { records, meta, loading, error, reload: load };
}
