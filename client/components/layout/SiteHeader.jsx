'use client';

/**
 * Public website header (responsive).
 *
 * Logged out: logo · Donation requests · Login.
 * Logged in:  logo · Donation requests · Funding · avatar dropdown
 *             (Dashboard · Log out).
 * Below md the links collapse into a hamburger panel. The avatar dropdown
 * closes on outside click, Escape and navigation.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import Avatar from '@/components/ui/Avatar';
import LogoMark from '@/components/layout/LogoMark';
import { SITE_NAME, SITE_TAGLINE } from '@/data/site';

function NavLink({ href, testid, active, children }) {
  return (
    <Link
      href={href}
      data-testid={testid}
      className={`rounded-full px-3 py-2 text-sm font-medium transition ${
        active ? 'bg-primary/10 text-primary' : 'text-base-content/75 hover:bg-base-200 hover:text-base-content'
      }`}
      aria-current={active ? 'page' : undefined}
    >
      {children}
    </Link>
  );
}

function ChevronDown({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function SiteHeader() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [panelOpen, setPanelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Close every menu when the route changes.
  useEffect(() => {
    setPanelOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  // Close the avatar dropdown on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointer = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function handleLogout() {
    setMenuOpen(false);
    setPanelOpen(false);
    await logout();
  }

  const requestsActive = pathname === '/donation-requests' || pathname.startsWith('/donation-requests/');
  const fundingActive = pathname === '/funding';

  return (
    <header className="sticky top-0 z-40 border-b border-base-300/70 bg-base-100/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        {/* Brand */}
        <Link href="/" className="flex shrink-0 items-center gap-2" data-testid="site-logo">
          <LogoMark className="h-9 w-9" />
          <span className="flex flex-col leading-none">
            <span className="text-lg font-extrabold tracking-tight text-primary">{SITE_NAME}</span>
            <span className="hidden text-[10px] font-medium uppercase tracking-widest text-base-content/50 sm:block">
              {SITE_TAGLINE}
            </span>
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          <NavLink href="/donation-requests" testid="site-nav-requests" active={requestsActive}>
            Donation requests
          </NavLink>
          {user && (
            <NavLink href="/funding" testid="site-nav-funding" active={fundingActive}>
              Funding
            </NavLink>
          )}
          {!loading &&
            (user ? (
              <div className="relative ml-2" ref={menuRef}>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full border border-base-300 py-1 pl-1 pr-2 transition hover:border-primary/40 hover:bg-base-200"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  data-testid="site-avatar"
                >
                  <Avatar src={user.image} name={user.name} size="sm" />
                  <span className="hidden max-w-[9rem] truncate text-sm font-medium lg:inline">{user.name}</span>
                  <ChevronDown className={`h-4 w-4 text-base-content/60 transition ${menuOpen ? 'rotate-180' : ''}`} />
                </button>
                {menuOpen && (
                  <div
                    className="absolute right-0 top-full mt-2 w-60 rounded-box border border-base-300 bg-base-100 p-2 shadow-xl"
                    role="menu"
                    data-testid="site-user-menu"
                  >
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="truncate text-xs text-base-content/60">{user.email}</p>
                      <span className="badge badge-primary badge-sm mt-1.5 capitalize">{user.role}</span>
                    </div>
                    <div className="divider my-1" />
                    <Link
                      href="/dashboard"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-btn px-3 py-2 text-sm font-medium hover:bg-base-200"
                      data-testid="site-dashboard-link"
                    >
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-btn px-3 py-2 text-left text-sm font-medium text-error hover:bg-error/10"
                      onClick={handleLogout}
                      data-testid="site-logout"
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm ml-2 rounded-full" data-testid="site-login">
                Login
              </Link>
            ))}
        </nav>

        {/* Mobile toggle */}
        <button
          type="button"
          className="btn btn-ghost btn-sm md:hidden"
          onClick={() => setPanelOpen((open) => !open)}
          aria-expanded={panelOpen}
          aria-label={panelOpen ? 'Close menu' : 'Open menu'}
          data-testid="site-mobile-menu"
        >
          {panelOpen ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile panel */}
      {panelOpen && (
        <div className="border-t border-base-200 bg-base-100 px-4 py-3 md:hidden" data-testid="site-mobile-panel">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            <NavLink href="/donation-requests" testid="site-nav-requests" active={requestsActive}>
              Donation requests
            </NavLink>
            {user && (
              <NavLink href="/funding" testid="site-nav-funding" active={fundingActive}>
                Funding
              </NavLink>
            )}
            <div className="divider my-1" />
            {loading ? null : user ? (
              <>
                <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-base-content/60">
                  <Avatar src={user.image} name={user.name} size="sm" />
                  <span className="truncate">{user.name}</span>
                </div>
                <Link
                  href="/dashboard"
                  className="rounded-btn px-3 py-2 text-sm font-medium hover:bg-base-200"
                  data-testid="site-mobile-dashboard"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  className="rounded-btn px-3 py-2 text-left text-sm font-medium text-error hover:bg-error/10"
                  onClick={handleLogout}
                  data-testid="site-mobile-logout"
                >
                  Log out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="btn btn-primary btn-sm mt-1 rounded-full"
                data-testid="site-mobile-login"
              >
                Login
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
