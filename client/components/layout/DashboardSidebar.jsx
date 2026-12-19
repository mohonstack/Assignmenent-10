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
        className="btn btn-ghost mb-2 justify-start gap-2 px-2 text-primary font-bold normal-case text-lg"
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
            className={`btn justify-start gap-2 px-3 normal-case ${
              isActivePath(pathname, item.href) ? 'btn-active' : 'btn-ghost'
            }`}
            aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
          >
            <span aria-hidden="true">{item.icon}</span>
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
          className="btn btn-outline btn-sm"
          onClick={handleLogout}
          data-testid="logout-button"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
