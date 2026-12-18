/**
 * Unit tests for the dashboard pure modules:
 *   lib/dashboard-nav.js  — role → sidebar items, route access (deny-by-default)
 *   lib/chart-data.js     — donut segments, bar rows, funding formatting
 * No framework — plain Node assertions. Run: cd client && npm test
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url); // anchored here → client/lib
const { navItemsFor, canAccessRoute, isActivePath } = require('../lib/dashboard-nav.js');
const { toDonutSegments, toBarRows, formatTaka, STATUS_COLORS } = require('../lib/chart-data.js');
const { DONATION_STATUS_LABELS } = require('../lib/constants.js');

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ── navItemsFor ──────────────────────────────────────────────────────────────
console.log('── navItemsFor ──');
const donor = navItemsFor('donor');
const admin = navItemsFor('admin');
const volunteer = navItemsFor('volunteer');

check('donor gets 4 items', donor.length === 4, `got ${donor.length}`);
check('donor has Dashboard / My Requests / Create / Profile',
  JSON.stringify(donor.map((i) => i.href)) === JSON.stringify([
    '/dashboard',
    '/dashboard/my-donation-requests',
    '/dashboard/create-donation-request',
    '/dashboard/profile',
  ]), JSON.stringify(donor.map((i) => i.href)));
check('donor sees no management pages',
  !donor.some((i) => i.href.includes('all-users') || i.href.includes('all-blood')));

check('admin gets 4 items', admin.length === 4, `got ${admin.length}`);
check('admin has All Users + All Requests',
  admin.some((i) => i.href === '/dashboard/all-users') &&
  admin.some((i) => i.href === '/dashboard/all-blood-donation-request'));
check('admin sees no personal request pages',
  !admin.some((i) => i.href.includes('my-donation') || i.href.includes('create-donation')));

check('volunteer gets 3 items', volunteer.length === 3, `got ${volunteer.length}`);
check('volunteer has All Requests but NO All Users',
  volunteer.some((i) => i.href === '/dashboard/all-blood-donation-request') &&
  !volunteer.some((i) => i.href === '/dashboard/all-users'));
check('volunteer sees no personal request pages',
  !volunteer.some((i) => i.href.includes('my-donation') || i.href.includes('create-donation')));

for (const [role, items] of [['donor', donor], ['admin', admin], ['volunteer', volunteer]]) {
  check(`${role}: every item has href/label/icon/testid`,
    items.every((i) => i.href && i.label && i.icon && i.testid));
  const hrefs = items.map((i) => i.href);
  check(`${role}: no duplicate hrefs`, new Set(hrefs).size === hrefs.length);
}

check('unknown role falls back to donor items',
  JSON.stringify(navItemsFor('root').map((i) => i.href)) === JSON.stringify(donor.map((i) => i.href)));
check('missing role falls back to donor items',
  JSON.stringify(navItemsFor(undefined).map((i) => i.href)) === JSON.stringify(donor.map((i) => i.href)));
check('all roles include Profile',
  [donor, admin, volunteer].every((items) => items.some((i) => i.href === '/dashboard/profile')));
check('nav testids are unique per role',
  [donor, admin, volunteer].every((items) => new Set(items.map((i) => i.testid)).size === items.length));

// ── canAccessRoute ───────────────────────────────────────────────────────────
console.log('\n── canAccessRoute ──');
check('all-users: admin allowed', canAccessRoute('admin', '/dashboard/all-users') === true);
check('all-users: volunteer denied', canAccessRoute('volunteer', '/dashboard/all-users') === false);
check('all-users: donor denied', canAccessRoute('donor', '/dashboard/all-users') === false);
check('all-users: unknown role denied (deny by default)',
  canAccessRoute('root', '/dashboard/all-users') === false);
check('all-users child path: admin allowed, volunteer denied',
  canAccessRoute('admin', '/dashboard/all-users/anything') === true &&
  canAccessRoute('volunteer', '/dashboard/all-users/anything') === false);

check('all-requests: admin + volunteer allowed',
  canAccessRoute('admin', '/dashboard/all-blood-donation-request') === true &&
  canAccessRoute('volunteer', '/dashboard/all-blood-donation-request') === true);
check('all-requests: donor + unknown denied',
  canAccessRoute('donor', '/dashboard/all-blood-donation-request') === false &&
  canAccessRoute(undefined, '/dashboard/all-blood-donation-request') === false);

for (const role of ['donor', 'volunteer', 'admin', undefined]) {
  check(`${role || 'missing'}: home allowed`,
    canAccessRoute(role, '/dashboard') === true);
  check(`${role || 'missing'}: profile allowed`,
    canAccessRoute(role, '/dashboard/profile') === true);
  check(`${role || 'missing'}: my-requests allowed (personal page)`,
    canAccessRoute(role, '/dashboard/my-donation-requests') === true);
}
check('missing pathname with admin role → allowed (no rule matches)',
  canAccessRoute('admin', '') === true);

// ── isActivePath ─────────────────────────────────────────────────────────────
console.log('\n── isActivePath ──');
check('home active only on /dashboard exactly',
  isActivePath('/dashboard', '/dashboard') === true &&
  isActivePath('/dashboard/profile', '/dashboard') === false);
check('profile active on itself and children',
  isActivePath('/dashboard/profile', '/dashboard/profile') === true &&
  isActivePath('/dashboard/profile/edit', '/dashboard/profile') === true);
check('prefix without boundary does not match',
  isActivePath('/dashboard/all-users', '/dashboard/all') === false);
check('falsy inputs → false',
  isActivePath(null, '/dashboard') === false &&
  isActivePath('/dashboard', '') === false);

// ── toDonutSegments ──────────────────────────────────────────────────────────
console.log('\n── toDonutSegments ──');
const segments = toDonutSegments({ pending: 1, done: 3 });
check('returns all 4 canonical statuses in order',
  JSON.stringify(segments.map((s) => s.key)) ===
  JSON.stringify(['pending', 'inprogress', 'done', 'canceled']));
check('labels come from DONATION_STATUS_LABELS',
  segments.every((s) => s.label === DONATION_STATUS_LABELS[s.key]));
check('percentages: 1/4 → 25%, 3/4 → 75%, zeros stay 0',
  segments.find((s) => s.key === 'pending').percent === 25 &&
  segments.find((s) => s.key === 'done').percent === 75 &&
  segments.find((s) => s.key === 'canceled').percent === 0);
check('zero totals → all percentages 0',
  toDonutSegments({ pending: 0, inprogress: 0, done: 0, canceled: 0 })
    .every((s) => s.percent === 0));
check('missing/invalid counts fall back to 0',
  toDonutSegments(null).every((s) => s.value === 0 && s.percent === 0) &&
  toDonutSegments({ pending: 'x', done: NaN }).every((s) => s.value === 0));
check('color classes match the status palette',
  segments.every((s) => s.colorClass === STATUS_COLORS[s.key]) &&
  STATUS_COLORS.pending === 'fill-warning' &&
  STATUS_COLORS.inprogress === 'fill-info' &&
  STATUS_COLORS.done === 'fill-success' &&
  STATUS_COLORS.canceled === 'fill-neutral');
check('percentages sum to ~100 when data exists',
  Math.abs(segments.reduce((sum, s) => sum + s.percent, 0) - 100) < 0.05);

// ── toBarRows ────────────────────────────────────────────────────────────────
console.log('\n── toBarRows ──');
const { rows, max, total } = toBarRows({ 'O+': 38, 'A+': 10, 'B+': 10, 'O-': 0 });
check('rows sorted by value desc', rows.map((r) => r.label).join(',') === 'O+,A+,B+');
check('tie broken alphabetically', rows[1].label === 'A+' && rows[2].label === 'B+');
check('zero values filtered out', !rows.some((r) => r.label === 'O-'));
check('max and total computed', max === 38 && total === 58, `max=${max} total=${total}`);
check('share percentages computed', rows[0].percent === 65.5 && rows[1].percent === 17.2,
  `O+ ${rows[0].percent}%, A+ ${rows[1].percent}%`);
check('empty counts → empty rows',
  (() => { const r = toBarRows({}); return r.rows.length === 0 && r.max === 0 && r.total === 0; })());
check('null counts → empty rows', toBarRows(null).rows.length === 0);

// ── formatTaka ───────────────────────────────────────────────────────────────
console.log('\n── formatTaka ──');
check('0 → ৳0', formatTaka(0) === '৳0', formatTaka(0));
check('groups thousands', formatTaka(1234567) === '৳1,234,567', formatTaka(1234567));
check('invalid input → ৳0', formatTaka(NaN) === '৳0' && formatTaka(undefined) === '৳0');

// ── Summary ──────────────────────────────────────────────────────────────────
console.log('\n============================================================');
console.log(`TOTAL: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);
process.exit(failed ? 1 : 0);
