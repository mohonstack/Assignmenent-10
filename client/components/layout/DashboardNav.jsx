'use client';

/**
 * Mobile dashboard topbar — hamburger (opens the drawer) + brand.
 * Only shown below the md breakpoint; desktop uses the sidebar.
 */
import Link from 'next/link';
import LogoMark from '@/components/layout/LogoMark';

export default function DashboardNav({ onOpenMenu }) {
  return (
    <div className="navbar gap-1 border-b border-base-300 bg-base-100 px-3 shadow-sm">
      <button
        type="button"
        className="btn btn-ghost btn-sm px-2"
        onClick={onOpenMenu}
        aria-label="Open menu"
        data-testid="mobile-menu-button"
      >
        ☰
      </button>
      <Link href="/" className="btn btn-ghost px-2 text-primary font-bold normal-case text-lg gap-2">
        <LogoMark className="h-7 w-7" />
        LifeDrop
      </Link>
    </div>
  );
}
