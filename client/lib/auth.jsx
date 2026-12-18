'use client';

/**
 * Authentication context — the client side of the EXISTING server auth
 * (POST /api/v1/auth/register | login | logout + GET /api/v1/auth/me).
 *
 * The JWT lives in localStorage and is attached by lib/api.js; the Better
 * Auth session cookie (set by the same responses) is used only to refresh an
 * expired JWT, so the user stays logged in across reloads and tab sessions.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearSession, getStoredUser, getToken, patchStoredUser, setSession } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Hydrate from localStorage, then verify against the server so a stale
  // cached user (changed role, blocked, deleted) cannot be trusted.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const stored = getStoredUser();
      if (!getToken()) {
        if (!cancelled) setLoading(false);
        return;
      }
      // Paint immediately from the cache, then correct with the server truth.
      if (stored && !cancelled) setUser(stored);
      try {
        const res = await api.get('/api/v1/auth/me');
        if (cancelled) return;
        patchStoredUser(res.data.user);
        setUser(res.data.user);
      } catch {
        if (!cancelled) {
          clearSession();
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/api/v1/auth/login', { email, password });
    setSession(res.data.token, res.data.user);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.post('/api/v1/auth/register', payload);
    setSession(res.data.token, res.data.user);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/v1/auth/logout', {});
    } catch {
      /* server unreachable — still clear the local session */
    }
    clearSession();
    setUser(null);
  }, []);

  /** Replace the cached user after a profile update (keeps nav in sync). */
  const updateUser = useCallback((next) => {
    patchStoredUser(next);
    setUser(next);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateUser }),
    [user, loading, login, register, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
