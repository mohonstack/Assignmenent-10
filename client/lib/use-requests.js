'use client';

/**
 * Data hooks for donation requests.
 *   useMyRequests({ page, status, search }) → own requests + pagination meta
 *   useRequest(id)                          → single request for the detail page
 *
 * Both follow the use-profile.js pattern: load() is a stable useCallback so
 * the effect refetches exactly when its inputs change, and reload() is
 * exposed so pages can refresh after a mutation.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { REQUESTS_API } from './constants';

/** Page size for "My donation requests" (small so pagination is reachable). */
export const MY_REQUESTS_PAGE_SIZE = 5;

export function useMyRequests({ page = 1, status = '', search = '', limit = MY_REQUESTS_PAGE_SIZE } = {}) {
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      if (status) params.set('donationStatus', status);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`${REQUESTS_API}/mine?${params}`);
      setRequests(res.data.requests);
      setMeta(res.meta);
    } catch (err) {
      setError(err.message || 'Could not load your donation requests');
      setRequests([]);
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [page, status, search, limit]);

  useEffect(() => {
    load();
  }, [load]);

  return { requests, meta, loading, error, reload: load };
}

/** Page size for the staff "all requests" list. */
export const ALL_REQUESTS_PAGE_SIZE = 10;

/**
 * Staff list — GET /api/v1/donations/requests (admin + volunteer only;
 * the server answers 403 for everyone else).
 */
export function useAllRequests({ page = 1, status = '', search = '' } = {}) {
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(ALL_REQUESTS_PAGE_SIZE));
      if (status) params.set('donationStatus', status);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`${REQUESTS_API}?${params}`);
      setRequests(res.data.requests);
      setMeta(res.meta);
    } catch (err) {
      setError(err.message || 'Could not load the donation requests');
      setRequests([]);
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    load();
  }, [load]);

  return { requests, meta, loading, error, reload: load };
}

export function useRequest(id) {
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!id) {
      setRequest(null);
      setError('Missing request id');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`${REQUESTS_API}/${id}`);
      setRequest(res.data.request);
    } catch (err) {
      setRequest(null);
      setError(err.message || 'Could not load the donation request');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return { request, loading, error, reload: load };
}
