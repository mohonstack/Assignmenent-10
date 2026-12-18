'use client';

/**
 * Loads the authenticated user's profile (GET /api/v1/users/me) and saves
 * edits (PATCH /api/v1/users/me). Keeps the auth context in sync after a
 * save so the navbar reflects the new name/avatar immediately.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useAuth } from './auth';

export function useProfile() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/v1/users/me');
      setProfile(res.data.user);
      updateUser(res.data.user);
      return res.data.user;
    } catch (err) {
      setError(err.message || 'Could not load your profile');
      return null;
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    load();
    // `load` is stable (useCallback with stable deps) — run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Persist edits. Resolves with the updated user, throws ApiError on failure. */
  const save = useCallback(
    async (payload) => {
      const res = await api.patch('/api/v1/users/me', payload);
      const updated = res.data.user;
      setProfile(updated);
      updateUser(updated);
      return updated;
    },
    [updateUser]
  );

  return { profile, loading, error, reload: load, save };
}
