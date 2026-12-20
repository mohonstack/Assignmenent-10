'use client';

/**
 * /dashboard/all-users — admin user management.
 *   view + filter (search / status / role) with pagination
 *   block ↔ unblock, promote to volunteer/admin (confirm dialogs)
 * Self-rows have no actions (the server refuses self-changes too). The
 * mutations are admin-only on the server — a volunteer/donor who reaches
 * this page is shown AccessDenied instead.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { USERS_API, ROLES } from '@/lib/constants';
import { canAccessRoute } from '@/lib/dashboard-nav';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Pagination from '@/components/ui/Pagination';
import AccessDenied from '@/components/layout/AccessDenied';
import Avatar from '@/components/ui/Avatar';

const PAGE_SIZE = 10;
const ROLE_LABELS = { donor: 'Donor', volunteer: 'Volunteer', admin: 'Admin' };
const ROLE_BADGES = { donor: 'badge-ghost', volunteer: 'badge-info', admin: 'badge-primary' };

export default function AllUsersPage() {
  const { user, loading: authLoading } = useAuth();

  // Filters + pagination (server-driven).
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [flash, setFlash] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  // confirming: { type: 'block'|'unblock'|'role', target, nextRole? }
  const [confirming, setConfirming] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const allowed = canAccessRoute(user?.role, '/dashboard/all-users');

  useEffect(() => {
    if (!allowed) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', String(PAGE_SIZE));
        if (search.trim()) params.set('search', search.trim());
        if (status) params.set('status', status);
        if (role) params.set('role', role);
        const res = await api.get(`${USERS_API}?${params}`);
        if (!cancelled) {
          setUsers(res.data.users);
          setMeta(res.meta);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Could not load users');
          setUsers([]);
          setMeta(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allowed, search, status, role, page, reloadKey]);

  function resetFilters() {
    setDraft('');
    setSearch('');
    setStatus('');
    setRole('');
    setPage(1);
  }

  async function runAction() {
    if (!confirming) return;
    const { type, target, nextRole } = confirming;
    setBusyId(target.id);
    setActionError(null);
    try {
      if (type === 'role') {
        await api.patch(`${USERS_API}/${target.id}/role`, { role: nextRole });
        setFlash(`${target.name} is now a ${ROLE_LABELS[nextRole].toLowerCase()}.`);
      } else if (type === 'block') {
        await api.patch(`${USERS_API}/${target.id}/status`, { status: 'blocked' });
        setFlash(`${target.name} has been blocked.`);
      } else {
        await api.patch(`${USERS_API}/${target.id}/status`, { status: 'active' });
        setFlash(`${target.name} has been unblocked.`);
      }
      setConfirming(null);
      // Refresh the list (the changed row may no longer match the filter).
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(err?.message || 'The action could not be completed');
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || !user) return <Spinner label="Checking your session…" block />;

  if (!allowed) {
    return (
      <AccessDenied message="Only administrators can manage users." />
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="all-users-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">All users</h1>
          <p className="text-sm text-base-content/60">
            View, filter, block and promote the people on the platform.
          </p>
        </div>
        <Link href="/dashboard" className="btn btn-ghost btn-sm">
          ← Dashboard
        </Link>
      </header>

      {flash && (
        <Alert tone="success" onDismiss={() => setFlash(null)}>
          {flash}
        </Alert>
      )}
      {actionError && (
        <Alert tone="error" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error && (
        <Alert tone="error" title="Could not load users">
          <div className="mt-1 flex items-center gap-3">
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Retry
            </button>
          </div>
        </Alert>
      )}

      {/* Filters */}
      <form
        className="flex flex-col gap-3 md:flex-row md:items-end"
        data-testid="user-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(draft.trim());
        }}
      >
        <div className="flex-1">
          <label htmlFor="user-search" className="label pb-1 pt-0">
            <span className="label-text text-sm">Search</span>
          </label>
          <div className="join w-full">
            <input
              id="user-search"
              type="search"
              className="input input-bordered join-item w-full"
              placeholder="Name or email…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              data-testid="user-search"
            />
            <button type="submit" className="btn btn-primary join-item" data-testid="user-search-apply">
              Filter
            </button>
          </div>
        </div>

        <div className="md:w-44">
          <label htmlFor="user-status" className="label pb-1 pt-0">
            <span className="label-text text-sm">Status</span>
          </label>
          <select
            id="user-status"
            className="select select-bordered w-full"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
            data-testid="user-status-filter"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        <div className="md:w-44">
          <label htmlFor="user-role" className="label pb-1 pt-0">
            <span className="label-text text-sm">Role</span>
          </label>
          <select
            id="user-role"
            className="select select-bordered w-full"
            value={role}
            onChange={(event) => {
              setPage(1);
              setRole(event.target.value);
            }}
            data-testid="user-role-filter"
          >
            <option value="">All roles</option>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="btn btn-ghost" onClick={resetFilters} data-testid="user-filters-reset">
          Reset
        </button>
      </form>

      {loading ? (
        <Spinner label="Loading users…" block />
      ) : users.length === 0 ? (
        <div
          className="rounded-box border border-dashed border-base-300 bg-base-100 p-8 text-center"
          data-testid="users-empty"
        >
          <p className="font-semibold">No users match your filters</p>
          <p className="mt-1 text-sm text-base-content/70">Try a different search or reset the filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-box border border-base-300 bg-base-100" data-testid="users-table">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>User</th>
                <th>Blood</th>
                <th>District</th>
                <th>Role</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === user.id;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} data-testid="user-row" data-id={u.id} data-role={u.role} data-status={u.status}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar src={u.image} name={u.name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {u.name}
                            {isSelf && <span className="ml-1 text-xs text-base-content/50">(you)</span>}
                          </div>
                          <div className="truncate text-xs text-base-content/60">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {u.bloodGroup ? (
                        <span className="badge badge-outline">{u.bloodGroup}</span>
                      ) : (
                        <span className="text-xs text-base-content/40">—</span>
                      )}
                    </td>
                    <td className="text-sm">{u.district || '—'}</td>
                    <td>
                      <span className={`badge ${ROLE_BADGES[u.role] || 'badge-ghost'} capitalize`} data-testid="user-role-badge">
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${u.status === 'blocked' ? 'badge-error' : 'badge-success'} capitalize`}
                        data-testid="user-status-badge"
                      >
                        {u.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <select
                          className="select select-bordered select-sm"
                          value={u.role}
                          disabled={isSelf || busy}
                          aria-label={`Change role for ${u.name}`}
                          data-testid="user-role-select"
                          onChange={(event) => {
                            const nextRole = event.target.value;
                            event.target.value = u.role; // reset; the dialog confirms
                            if (nextRole !== u.role) {
                              setConfirming({ type: 'role', target: u, nextRole });
                            }
                          }}
                        >
                          {ROLES.map((value) => (
                            <option key={value} value={value}>
                              {ROLE_LABELS[value]}
                            </option>
                          ))}
                        </select>
                        {u.status === 'active' ? (
                          <Button
                            variant="error"
                            size="sm"
                            className="btn-outline"
                            disabled={isSelf}
                            loading={busy}
                            onClick={() => setConfirming({ type: 'block', target: u })}
                            data-testid="block-user"
                          >
                            Block
                          </Button>
                        ) : (
                          <Button
                            variant="neutral"
                            size="sm"
                            className="btn-outline"
                            disabled={isSelf}
                            loading={busy}
                            onClick={() => setConfirming({ type: 'unblock', target: u })}
                            data-testid="unblock-user"
                          >
                            Unblock
                          </Button>
                        )}
                      </div>
                      {isSelf && (
                        <div className="mt-1 text-right text-[10px] text-base-content/40">
                          You cannot change your own account
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {meta && !loading && users.length > 0 && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          label="users"
          onPage={setPage}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title={
          confirming?.type === 'role'
            ? `Change ${confirming.target.name}'s role?`
            : confirming?.type === 'block'
              ? `Block ${confirming.target.name}?`
              : `Unblock ${confirming?.target?.name}?`
        }
        body={
          confirming?.type === 'role'
            ? `${confirming.target.name} will become a ${ROLE_LABELS[confirming.nextRole].toLowerCase()} with the matching permissions.`
            : confirming?.type === 'block'
              ? `${confirming.target.name} will no longer be able to sign in or use the API until unblocked.`
              : `${confirming?.target?.name} will be able to sign in and use the API again.`
        }
        confirmLabel={
          confirming?.type === 'role'
            ? `Make ${ROLE_LABELS[confirming.nextRole]?.toLowerCase()}`
            : confirming?.type === 'block'
              ? 'Block'
              : 'Unblock'
        }
        tone={confirming?.type === 'block' ? 'error' : 'primary'}
        loading={Boolean(busyId)}
        onConfirm={runAction}
        onClose={() => setConfirming(null)}
      />
    </div>
  );
}
