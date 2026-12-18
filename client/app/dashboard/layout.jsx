'use client';

/**
 * Dashboard shell — requires authentication (redirects to /login otherwise)
 * and shows the navbar. Blocked users are sent back to /login too: the API
 * answers 403 for them on every protected call, so there is nothing to show.
 */
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import DashboardNav from '@/components/layout/DashboardNav';
import Spinner from '@/components/ui/Spinner';

export default function DashboardLayout({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2">
        <Spinner label="Checking your session…" block />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardNav />
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-8">{children}</main>
    </div>
  );
}
