'use client';

/**
 * Dashboard navbar — brand, current section and the signed-in user's
 * identity + logout. Shown on every /dashboard/* page.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import Avatar from '@/components/ui/Avatar';

export default function DashboardNav() {
  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  return (
    <div className="navbar bg-base-100 shadow-sm border-b border-base-300">
      <div className="flex-1 px-2 gap-2">
        <Link href="/" className="btn btn-ghost text-primary font-bold text-lg normal-case">
          ❤️ Blood Donation
        </Link>
        <Link href="/dashboard/profile" className="btn btn-ghost btn-sm">
          Profile
        </Link>
      </div>
      <div className="flex-none gap-2">
        {user && (
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-sm font-semibold">{user.name}</span>
              <span className="text-xs text-base-content/60 capitalize">{user.role}</span>
            </div>
            <Avatar src={user.image} name={user.name} size="sm" />
          </div>
        )}
        <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout} data-testid="logout-button">
          Logout
        </button>
      </div>
    </div>
  );
}
