'use client';

/**
 * Dashboard sidebar — brand, role-based nav (lib/dashboard-nav.js), the
 * signed-in user's identity and logout. Rendered in the desktop aside and
 * inside the mobile drawer, so `onNavigate` closes the drawer after a click.
 *
 * Test ids (nav-*) drive the E2E suites and must stay stable.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { isActivePath, navItemsFor } from '@/lib/dashboard-nav';
import Avatar from '@/components/ui/Avatar';
import LogoMark from '@/components/layout/LogoMark';

/** Line icons for the nav keys in lib/dashboard-nav.js (stroke = currentColor). */
const NAV_ICONS = {
  home: <path d="M3.5 10.8 12 3.5l8.5 7.3M5.5 9.6V20a.5.5 0 0 0 .5.5h12a.5.5 0 0 0 .5-.5V9.6" />,
  'my-requests': (
    <>
      <path d="M7 3.5h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z" />
      <path d="M9.5 8.5h5M9.5 12.5h5M9.5 16.5h3" />
    </>
  ),
  create: <path d="M12 5.5v13M5.5 12h13" />,
  profile: (
    <>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.2 20c1.3-3.3 3.8-5 6.8-5s5.5 1.7 6.8 5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.2" r="3.2" />
      <path d="M3.2 19.2c1.2-3 3.4-4.6 5.8-4.6s4.6 1.6 5.8 4.6" />
      <circle cx="16.8" cy="9.6" r="2.5" />
      <path d="M16.8 14c2.2.2 3.9 1.6 4.7 3.8" />
    </>
  ),
  'all-requests': (
    <>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h3.2l2 2.5h7.8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
      <path d="M7 12.5h10M7 15.5h6" />
    </>
  ),
};

export default function DashboardSidebar({ onNavigate }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const items = navItemsFor(user?.role);

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  return (
    <div className="flex h-full flex-col gap-1 p-4" data-testid="dashboard-sidebar">
      <Link
        href="/"
        className="mb-2 flex items-center gap-2 px-2 py-1 text-lg font-extrabold tracking-tight text-primary"
      >
        <LogoMark className="h-7 w-7" />
        LifeDrop
      </Link>

      <nav className="flex flex-col gap-1" aria-label="Dashboard" data-testid="sidebar-nav">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            data-testid={item.testid}
            className={`btn btn-ghost justify-start gap-2 rounded-full px-3 normal-case ${
              isActivePath(pathname, item.href) ? 'bg-primary/10 text-primary hover:bg-primary/15' : ''
            }`}
            aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {NAV_ICONS[item.icon] || NAV_ICONS.home}
            </svg>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-base-300 pt-3">
        {user && (
          <div className="flex items-center gap-2 px-2" data-testid="sidebar-user">
            <Avatar src={user.image} name={user.name} size="sm" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold">{user.name}</div>
              <div className="truncate text-xs capitalize text-base-content/60">{user.role}</div>
            </div>
          </div>
        )}
        <button
          type="button"
          className="btn btn-outline btn-sm rounded-full"
          onClick={handleLogout}
          data-testid="logout-button"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
