'use client';

/**
 * Dashboard shell — requires authentication (redirects to /login otherwise)
 * and renders the responsive sidebar layout:
 *   ≥ md  : fixed left sidebar (role-based nav)
 *   < md  : topbar with a hamburger that opens a drawer over an overlay
 * Blocked users are sent back to /login too: the API answers 403 for them
 * on every protected call, so there is nothing to show.
 */
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import DashboardNav from '@/components/layout/DashboardNav';
import DashboardSidebar from '@/components/layout/DashboardSidebar';
import Spinner from '@/components/ui/Spinner';

export default function DashboardLayout({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2">
        <Spinner label="Checking your session…" block />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-200/40">
      {/* Mobile topbar */}
      <div className="sticky top-0 z-30 md:hidden">
        <DashboardNav onOpenMenu={() => setMenuOpen(true)} />
      </div>

      <div className="flex min-h-screen">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-base-300 bg-base-100 md:block">
          <DashboardSidebar />
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</div>
        </main>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" data-testid="mobile-drawer">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMenuOpen(false)}
            data-testid="drawer-overlay"
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-base-100 shadow-xl">
            <DashboardSidebar onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
