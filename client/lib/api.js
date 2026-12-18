/**
 * Single fetch instance for the whole app.
 *
 * - Attaches `Authorization: Bearer <JWT>` to every request.
 * - Sends `credentials: 'include'` so the Better Auth session cookie rides
 *   along (used to refresh an expired JWT without logging the user out).
 * - On 401 it tries GET /api/auth/token once (session cookie → fresh JWT),
 *   retries the original request, and only then gives up and clears the
 *   session.
 * - Every failure becomes an ApiError with a human-readable `message` and an
 *   optional `errors` array (the server's field-level validation messages).
 */
import { API_URL, TOKEN_KEY, USER_KEY } from './constants';

export class ApiError extends Error {
  constructor(status, message, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = Array.isArray(errors) ? errors : [];
  }
}

// ── Session storage (guarded for SSR) ────────────────────────────────────────

export function getToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(token, user) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function patchStoredUser(user) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

// ── JWT refresh via the Better Auth session cookie ───────────────────────────

/**
 * Exchange the session cookie for a fresh JWT (Better Auth's /api/auth/token).
 * @returns {Promise<string|null>} new JWT, or null when there is no session
 */
async function refreshJwt() {
  try {
    const res = await fetch(`${API_URL}/api/auth/token`, { credentials: 'include' });
    if (!res.ok) return null;
    const body = await res.json();
    if (body && typeof body.token === 'string') {
      window.localStorage.setItem(TOKEN_KEY, body.token);
      return body.token;
    }
  } catch {
    /* no session / server down → caller handles the original 401 */
  }
  return null;
}

// ── Request ──────────────────────────────────────────────────────────────────

async function request(path, { method = 'GET', body, token, allowRetry = true } = {}) {
  const authToken = token === undefined ? getToken() : token;

  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check that the API is running.');
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON response */
  }

  // Expired/invalid JWT → refresh once from the session cookie and retry.
  if (res.status === 401 && allowRetry && authToken) {
    const fresh = await refreshJwt();
    if (fresh) return request(path, { method, body, token: fresh, allowRetry: false });
    clearSession();
  }

  if (!res.ok) {
    throw new ApiError(res.status, json?.message || `Request failed (${res.status})`, json?.errors);
  }

  return json;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  delete: (path) => request(path, { method: 'DELETE' }),
};
