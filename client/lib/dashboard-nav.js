/**
 * Role-based dashboard navigation — pure module (no React) so the mapping is
 * unit-testable with plain Node (tests/dashboard-rules.test.mjs).
 *
 * The sidebar renders exactly the items for the signed-in role:
 *   donor     → own request pages
 *   volunteer → dashboard + all requests (no user management)
 *   admin     → dashboard + all users + all requests
 * Profile is available to every role.
 */

/** Route → roles allowed to open it (anything not listed is personal/open). */
const ROUTE_ACCESS = [
  { match: '/dashboard/all-users', roles: ['admin'] },
  { match: '/dashboard/all-blood-donation-request', roles: ['admin', 'volunteer'] },
];

/** Sidebar items per role (order = display order).
 *  `icon` is a key resolved to an SVG in components/layout/DashboardSidebar.jsx. */
const NAV_ITEMS = {
  donor: [
    { href: '/dashboard', label: 'Dashboard', icon: 'home', testid: 'nav-home' },
    { href: '/dashboard/my-donation-requests', label: 'My Requests', icon: 'my-requests', testid: 'nav-my-requests' },
    { href: '/dashboard/create-donation-request', label: 'Create Request', icon: 'create', testid: 'nav-create-request' },
    { href: '/dashboard/profile', label: 'Profile', icon: 'profile', testid: 'nav-profile' },
  ],
  volunteer: [
    { href: '/dashboard', label: 'Dashboard', icon: 'home', testid: 'nav-home' },
    { href: '/dashboard/all-blood-donation-request', label: 'All Requests', icon: 'all-requests', testid: 'nav-all-requests' },
    { href: '/dashboard/profile', label: 'Profile', icon: 'profile', testid: 'nav-profile' },
  ],
  admin: [
    { href: '/dashboard', label: 'Dashboard', icon: 'home', testid: 'nav-home' },
    { href: '/dashboard/all-users', label: 'All Users', icon: 'users', testid: 'nav-all-users' },
    { href: '/dashboard/all-blood-donation-request', label: 'All Requests', icon: 'all-requests', testid: 'nav-all-requests' },
    { href: '/dashboard/profile', label: 'Profile', icon: 'profile', testid: 'nav-profile' },
  ],
};

/**
 * Sidebar items for a role — unknown/missing roles fall back to the donor
 * list (the safest default: no management pages).
 * @param {string|undefined|null} role
 * @returns {Array<{href: string, label: string, icon: string, testid: string}>}
 */
export function navItemsFor(role) {
  return NAV_ITEMS[role] || NAV_ITEMS.donor;
}

/**
 * May this role open this pathname? Restricted pages are deny-by-default
 * (unknown roles included); personal pages (home, profile, own requests)
 * are open to every signed-in role — the server re-checks everything.
 * @param {string|undefined|null} role
 * @param {string} pathname
 * @returns {boolean}
 */
export function canAccessRoute(role, pathname) {
  const path = typeof pathname === 'string' ? pathname : '';
  const rule = ROUTE_ACCESS.find(
    (r) => path === r.match || path.startsWith(`${r.match}/`)
  );
  if (!rule) return true;
  return rule.roles.includes(role);
}

/** True when the pathname is exactly the given href (or a child of it). */
export function isActivePath(pathname, href) {
  if (!pathname || !href) return false;
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}
