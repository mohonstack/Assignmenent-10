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
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
        </svg>
      </button>
      <Link
        href="/"
        className="mb-1 flex items-center gap-2 px-2 py-1 text-lg font-extrabold tracking-tight text-primary"
      >
        <LogoMark className="h-7 w-7" />
        LifeDrop
      </Link>
    </div>
  );
}
