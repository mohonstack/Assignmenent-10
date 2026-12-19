/**
 * End-to-end test for the public website — drives a real headless Edge
 * through the Chrome DevTools Protocol using only Node's built-in
 * fetch + WebSocket (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                      (API on :5000)
 *   client:  cd client && npm run build && npm start -- -p 3001
 *
 * Run:  cd client && APP_URL=http://localhost:3001 node tests/e2e-public.mjs
 *
 * What it verifies:
 *   1.  home (logged out) — navbar (logo · donation requests · login, no
 *       funding/avatar yet), hero + both CTAs, awareness cards, how-it-works,
 *       live impact counters, featured open requests, contact form validation
 *       + success state, footer content
 *   2.  /donation-requests — pending only (canceled never shown), card fields
 *       (recipient, location, blood group, formatted date & time), pagination
 *       re-fetch, View details → signed-out detail shows the auth CTA and
 *       leaks none of the request body
 *   3.  /search — idle panel BEFORE any search, blood-group required error,
 *       upazila dependent on district (disabled → options), results with only
 *       public card fields (no email), changing a filter resets to idle
 *   4.  logged-in navbar — funding link + avatar dropdown (dashboard, log
 *       out), logout restores the logged-out nav without leaving the page
 *   5.  mobile (375px) — hamburger panel below md, panel navigation works
 *   6.  /funding — records table + Give Fund button (logged out) + navbar
 *       requests link still reachable
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9336;
const EDGE =
  process.env.EDGE_PATH ||
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..', '..', 'server');

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: !!condition, detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── CDP client ───────────────────────────────────────────────────────────────
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data || ''}`));
        else resolve(msg.result);
      }
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
    }
    return r.result?.value;
  }
}

async function waitFor(cdp, expression, timeout = 20000, label = expression) {
  const start = Date.now();
  for (;;) {
    try {
      if (await cdp.eval(`Boolean(${expression})`)) return;
    } catch {
      /* page may be mid-navigation */
    }
    if (Date.now() - start > timeout) throw new Error(`Timeout waiting for: ${label}`);
    await sleep(150);
  }
}

async function goto(cdp, pathname) {
  await cdp.send('Page.navigate', { url: APP + pathname });
  await waitFor(cdp, `document.readyState === 'complete'`, 20000, 'document ready');
}

/** Wait until React has hydrated a control (SSR HTML precedes the handlers). */
async function waitForHydration(cdp, selector, timeout = 20000, label = `${selector} hydrated`) {
  const sel = JSON.stringify(selector);
  await waitFor(
    cdp,
    `(() => { const el = document.querySelector(${sel}); return Boolean(el) && Object.keys(el).some((k) => k.startsWith('__reactProps')); })()`,
    timeout,
    label
  );
}

const q = (selector) => JSON.stringify(selector);

async function typeInto(cdp, selector, value) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.focus();
    const proto = el instanceof window.HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof window.HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
}

/** Choose a <select> option by its visible text (values are dataset ids). */
async function selectByText(cdp, selector, label) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    const opt = [...el.options].find((o) => o.textContent.trim() === ${JSON.stringify(label)});
    if (!opt) return false;
    el.value = opt.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function click(cdp, selector) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
}

async function textOf(cdp, selector) {
  return cdp.eval(`(document.querySelector(${q(selector)})?.textContent ?? '').trim()`);
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

async function exists(cdp, selector) {
  return cdp.eval(`Boolean(document.querySelector(${q(selector)}))`);
}

async function countOf(cdp, selector) {
  return cdp.eval(`document.querySelectorAll(${q(selector)}).length`);
}

/** Element is visible (has a box in the layout). */
async function visible(cdp, selector) {
  return cdp.eval(`(() => { const el = document.querySelector(${q(selector)}); return Boolean(el) && el.offsetParent !== null; })()`);
}

/** Click "View details" inside the card for a given request id. */
async function clickViewDetails(cdp, requestId) {
  return cdp.eval(`(() => {
    const card = [...document.querySelectorAll('[data-testid="public-request-card"]')]
      .find((c) => c.dataset.id === ${JSON.stringify(requestId)});
    const el = card && card.querySelector('[data-testid="view-details"]');
    if (!el) return false;
    el.click();
    return true;
  })()`);
}

/** Text of the card for a given request id. */
async function cardText(cdp, requestId) {
  return cdp.eval(`(() => {
    const card = [...document.querySelectorAll('[data-testid="public-request-card"]')]
      .find((c) => c.dataset.id === ${JSON.stringify(requestId)});
    return card ? card.textContent : null;
  })()`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-pub-'));
  const proc = spawn(
    EDGE,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const start = Date.now();
  for (;;) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return { proc, wsUrl: page.webSocketDebuggerUrl };
    } catch {
      /* not up yet */
    }
    if (Date.now() - start > 20000) throw new Error('Edge DevTools endpoint did not start');
    await sleep(300);
  }
}

// ── Plain API helpers (Node side — no CORS involved) ─────────────────────────
async function apiCall(pathname, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + pathname, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

/** Register + login; profile fields are configurable for search fixtures. */
async function registerUser(email, name, profile = {}) {
  const reg = await apiCall('/api/v1/auth/register', {
    method: 'POST',
    body: {
      name,
      email,
      password: 'password123',
      bloodGroup: 'O+',
      district: 'Dhaka',
      upazila: 'Mirpur',
      ...profile,
    },
  });
  if (reg.status !== 201) throw new Error(`API register failed for ${email}: ${reg.status}`);
  const login = await apiCall('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password: 'password123' },
  });
  if (login.status !== 200) throw new Error(`API login failed for ${email}: ${login.status}`);
  return { id: login.json.data.user.id, token: login.json.data.token };
}

function requestPayload(recipientName, overrides = {}) {
  return {
    requesterName: 'Public E2E',
    recipientName,
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'Public E2E Hospital',
    fullAddress: 'House 3, Public Road, Dhaka',
    bloodGroup: 'O+',
    // Dates from 1999 sort FIRST on the public list (soonest-needed order),
    // so the seeded rows are always on page 1 of the shared test database.
    donationDate: '1999-01-01',
    donationTime: '10:00',
    requestMessage: 'Seeded by the public E2E suite',
    ...overrides,
  };
}

async function seedRequest(token, recipientName, overrides = {}) {
  const res = await apiCall('/api/v1/donations/requests', {
    method: 'POST',
    token,
    body: requestPayload(recipientName, overrides),
  });
  if (res.status !== 201) throw new Error(`seed failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json.data.request.id;
}

// ── DB hygiene (server's mongoose — seeds must not crowd other suites) ──────
async function withDb(fn) {
  const serverRequire = createRequire(path.join(serverDir, 'package.json'));
  const mongoose = serverRequire('mongoose');
  const envText = await readFile(path.join(serverDir, '.env'), 'utf8');
  const dbUri = envText.match(/^DATABASE_URI\s*=\s*(.+)$/m)?.[1]?.trim();
  if (!dbUri) throw new Error('DATABASE_URI not found in server/.env');
  await mongoose.connect(dbUri);
  try {
    return await fn(mongoose);
  } finally {
    await mongoose.disconnect();
  }
}

/**
 * Remove this suite's seeded requests. They are dated 1999 so they always
 * sort first on the public list — left behind, they would eventually crowd
 * the server public suite's fixtures off page 1 (start = crashed-run
 * insurance, end = hygiene).
 */
async function cleanupSeeds() {
  await withDb(async (mongoose) => {
    await mongoose.connection.db
      .collection('donation_requests')
      .deleteMany({ recipientName: { $regex: '^E2E (Open|Canceled)' } });
  });
}

// ── UI session helpers ───────────────────────────────────────────────────────
async function loginVia(cdp, email) {
  await goto(cdp, `/login?next=${encodeURIComponent('/dashboard')}`);
  await waitForHydration(cdp, '#login-email', 15000, 'login form');
  await typeInto(cdp, '#login-email', email);
  await typeInto(cdp, '#login-password', 'password123');
  await click(cdp, `button[type="submit"]`);
  await waitFor(cdp, `location.pathname === '/dashboard'`, 25000, `login ${email} → /dashboard`);
}

// ── Preconditions ────────────────────────────────────────────────────────────
async function assertServersUp() {
  const api = await fetch(`${API}/api/health`)
    .then((r) => r.ok)
    .catch(() => false);
  const web = await fetch(APP)
    .then((r) => r.ok)
    .catch(() => false);
  if (!api || !web) {
    console.error(`Servers not reachable (api=${api}, web=${web}).`);
    console.error('Start them first:  cd server && npm start   /   cd client && npm run build && npm start -- -p 3001');
    process.exit(2);
  }
}

// ── Test ─────────────────────────────────────────────────────────────────────
async function main() {
  await assertServersUp();
  await cleanupSeeds(); // crashed-run insurance before we seed our own

  const stamp = Date.now();
  const EMAIL_R = `e2e-pub-r-${stamp}@test.dev`; // requester (creates the seeds)
  const EMAIL_D = `e2e-pub-d-${stamp}@test.dev`; // donor used for the login/nav flow
  const EMAIL_S = `e2e-pub-s-${stamp}@test.dev`; // searchable donor (AB- / Khulna)
  const SEARCH_NAME = `E2E Search Donor ${stamp}`;
  const OPEN_NAME = `E2E Open Recipient ${stamp}`;
  const CANCELED_NAME = `E2E Canceled Recipient ${stamp}`;

  const requester = await registerUser(EMAIL_R, 'Public E2E Requester');
  await registerUser(EMAIL_D, 'Public E2E Member');
  await registerUser(EMAIL_S, SEARCH_NAME, {
    bloodGroup: 'AB-',
    district: 'Khulna',
    upazila: 'Dumuria',
  });

  const openId = await seedRequest(requester.token, OPEN_NAME);
  await seedRequest(requester.token, `E2E Open Two ${stamp}`, {
    bloodGroup: 'B-',
    donationDate: '1999-01-02',
  });
  const canceledId = await seedRequest(requester.token, CANCELED_NAME, {
    donationDate: '1999-01-03',
  });
  const cancelRes = await apiCall(`/api/v1/donations/requests/${canceledId}/cancel`, {
    method: 'POST',
    token: requester.token,
  });
  if (cancelRes.status !== 200) throw new Error(`cancel seed failed: ${cancelRes.status}`);

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const desktop = { width: 800, height: 600, deviceScaleFactor: 1, mobile: false };
  await cdp.send('Emulation.setDeviceMetricsOverride', desktop);

  try {
    // 1. Home (logged out) ────────────────────────────────────────────────────
    console.log('\n── Home page (logged out, desktop) ──');
    await goto(cdp, '/');
    await waitFor(cdp, `document.querySelector('[data-testid="site-login"]')`, 20000, 'nav login');
    check('navbar: logo present', await exists(cdp, '[data-testid="site-logo"]'));
    check('navbar: donation requests link', await exists(cdp, '[data-testid="site-nav-requests"]'));
    check('navbar: login button', await exists(cdp, '[data-testid="site-login"]'));
    check('navbar: no funding link while logged out', !(await exists(cdp, '[data-testid="site-nav-funding"]')));
    check('navbar: no avatar menu while logged out', !(await exists(cdp, '[data-testid="site-avatar"]')));

    check('hero headline present', await bodyIncludes(cdp, "rewrite someone's tomorrow"));
    check('hero: Join as a donor → /register',
      (await cdp.eval(`document.querySelector('[data-testid="hero-join"]')?.getAttribute('href')`)) === '/register');
    check('hero: Search donors → /search',
      (await cdp.eval(`document.querySelector('[data-testid="hero-search"]')?.getAttribute('href')`)) === '/search');

    check('awareness section has 4 fact cards', (await countOf(cdp, '[data-testid="awareness-card"]')) === 4);
    check('awareness: join CTA present', await exists(cdp, '[data-testid="awareness-join"]'));
    check('how-it-works has 3 steps', (await countOf(cdp, '[data-testid="how-step"]')) === 3);

    await waitFor(cdp, `document.querySelector('[data-testid="impact-donors"]')?.textContent.trim() !== '—'`, 15000, 'impact counters');
    const donorsCount = Number((await textOf(cdp, '[data-testid="impact-donors"]')).replace(/,/g, ''));
    const requestsCount = Number((await textOf(cdp, '[data-testid="impact-requests"]')).replace(/,/g, ''));
    const openCount = Number((await textOf(cdp, '[data-testid="impact-open"]')).replace(/,/g, ''));
    check('impact: registered donors ≥ 1', Number.isFinite(donorsCount) && donorsCount >= 1, `got ${donorsCount}`);
    check('impact: donation requests ≥ 1', Number.isFinite(requestsCount) && requestsCount >= 1, `got ${requestsCount}`);
    check('impact: open requests ≥ 0', Number.isFinite(openCount) && openCount >= 0, `got ${openCount}`);

    await waitFor(cdp, `document.querySelectorAll('[data-testid="public-request-card"]').length > 0`, 15000, 'featured requests');
    check('featured: open-request cards rendered', (await countOf(cdp, '[data-testid="public-request-card"]')) > 0);
    check('featured: our seeded recipient shown', await bodyIncludes(cdp, OPEN_NAME));
    check('featured: canceled request never shown', !(await bodyIncludes(cdp, CANCELED_NAME)));
    check('featured: View all → /donation-requests',
      (await cdp.eval(`document.querySelector('[data-testid="home-view-all"]')?.getAttribute('href')`)) === '/donation-requests');

    // Contact form — validation then success
    await waitForHydration(cdp, '[data-testid="contact-form"]', 15000, 'contact form');
    await click(cdp, '[data-testid="contact-submit"]');
    await waitFor(cdp, `document.querySelector('#contact-name-error')`, 10000, 'contact name error');
    check('contact: empty submit shows field errors',
      (await exists(cdp, '#contact-email-error')) && (await exists(cdp, '#contact-message-error')));
    await typeInto(cdp, '#contact-name', 'Public Visitor');
    await typeInto(cdp, '#contact-email', 'visitor@example.com');
    await typeInto(cdp, '#contact-message', 'I would like to host a blood donation camp.');
    await click(cdp, '[data-testid="contact-submit"]');
    await waitFor(cdp, `document.querySelector('[data-testid="contact-success"]')`, 10000, 'contact success');
    check('contact: valid submit shows success state', await exists(cdp, '[data-testid="contact-success"]'));
    check('contact: form resets after success',
      (await cdp.eval(`document.querySelector('#contact-name')?.value ?? 'x'`)) === '');

    check('footer: brand present', await bodyIncludes(cdp, 'LifeDrop'));
    check('footer: contact email present', await bodyIncludes(cdp, 'hello@lifedrop.org.bd'));
    check('footer: geodata credit present', await bodyIncludes(cdp, 'bangladesh-geocode'));

    // 2. Public request list + auth-gated detail ─────────────────────────────
    console.log('\n── /donation-requests ──');
    await goto(cdp, '/donation-requests');
    await waitFor(cdp, `document.querySelectorAll('[data-testid="public-request-card"]').length > 0`, 20000, 'request cards');
    check('page heading present', await bodyIncludes(cdp, 'Open blood donation requests'));
    check('our pending request listed', await bodyIncludes(cdp, OPEN_NAME));
    check('canceled request never listed', !(await bodyIncludes(cdp, CANCELED_NAME)));

    const openText = await cardText(cdp, openId);
    check('card shows the blood group', Boolean(openText) && openText.includes('O+'));
    check('card shows recipient + location',
      Boolean(openText) && openText.includes(OPEN_NAME) && openText.includes('Dhaka'));
    check('card shows formatted date (1 Jan 1999)', Boolean(openText) && openText.includes('1 Jan 1999'));
    check('card shows formatted time (10:00 AM)', Boolean(openText) && openText.includes('10:00 AM'));

    check('pagination info visible', await exists(cdp, '[data-testid="pagination-info"]'));
    const pageInfo = await textOf(cdp, '[data-testid="pagination-info"]');
    check('starts on page 1 of several', /^Page 1 of \d+/.test(pageInfo), pageInfo);

    // View details while signed out → auth CTA, no data leak
    check('click View details', await clickViewDetails(cdp, openId));
    await waitFor(cdp, `location.pathname === '/donation-requests/${openId}'`, 15000, 'detail navigation');
    await waitFor(cdp, `document.querySelector('[data-testid="login-button"]')`, 15000, 'sign-in CTA');
    check('signed-out detail shows the sign-in CTA', await exists(cdp, '[data-testid="login-button"]'));
    check('signed-out detail leaks no request data', !(await bodyIncludes(cdp, OPEN_NAME)));
    check('site header still present on the detail page', await exists(cdp, '[data-testid="site-logo"]'));

    // Pagination re-fetch (page 2 must not contain page-1 rows)
    await goto(cdp, '/donation-requests');
    await waitFor(cdp, `document.querySelector('[data-testid="pagination-info"]')`, 20000, 'pagination');
    await click(cdp, `[data-testid="pagination"] button[aria-label="Next page"]`);
    await waitFor(cdp, `(document.querySelector('[data-testid="pagination-info"]')?.textContent ?? '').includes('Page 2')`, 15000, 'page 2');
    check('pagination moves to page 2', (await textOf(cdp, '[data-testid="pagination-info"]')).startsWith('Page 2'));
    check('page 2 no longer shows the page-1 request', !(await bodyIncludes(cdp, OPEN_NAME)));

    // 3. Donor search ─────────────────────────────────────────────────────────
    console.log('\n── /search ──');
    await goto(cdp, '/search');
    await waitFor(cdp, `document.querySelector('[data-testid="search-idle"]')`, 20000, 'idle panel');
    check('idle panel before any search', await exists(cdp, '[data-testid="search-idle"]'));
    check('no donor results before search', (await countOf(cdp, '[data-testid="donor-card"]')) === 0);
    check('upazila disabled until a district is chosen',
      (await cdp.eval(`document.querySelector('#search-upazila')?.disabled ?? null`)) === true);

    await waitForHydration(cdp, '[data-testid="search-submit"]', 15000, 'search form');
    await click(cdp, '[data-testid="search-submit"]');
    await waitFor(cdp, `document.querySelector('#search-blood-group-error')`, 10000, 'blood group error');
    check('empty search → blood group required error', await exists(cdp, '#search-blood-group-error'));
    check('validation keeps the idle panel (no spurious results)',
      (await countOf(cdp, '[data-testid="donor-card"]')) === 0);

    // Dependent upazila: pick a district → options appear
    check('choose the Khulna district', await selectByText(cdp, '#search-district', 'Khulna'));
    await waitFor(cdp, `document.querySelector('#search-upazila')?.disabled === false`, 10000, 'upazila enabled');
    check('upazila enabled after choosing a district',
      (await cdp.eval(`document.querySelector('#search-upazila')?.disabled ?? null`)) === false);
    check('upazila options come from the chosen district',
      (await cdp.eval(`[...document.querySelectorAll('#search-upazila option')].some((o) => o.textContent.trim() === 'Dumuria')`)));

    check('choose blood group AB-', await selectByText(cdp, '#search-blood-group', 'AB-'));
    check('choose the Dumuria upazila', await selectByText(cdp, '#search-upazila', 'Dumuria'));
    await click(cdp, '[data-testid="search-submit"]');
    await waitFor(cdp, `document.querySelector('[data-testid="search-results"]')`, 20000, 'search results');
    check('results rendered after search', await exists(cdp, '[data-testid="search-results"]'));
    check('at least one donor card', (await countOf(cdp, '[data-testid="donor-card"]')) >= 1);
    check('our seeded donor found', await bodyIncludes(cdp, SEARCH_NAME));
    check('count line present', /donors? found/.test(await textOf(cdp, '[data-testid="search-count"]')),
      await textOf(cdp, '[data-testid="search-count"]'));
    check('results never expose an email address', !(await bodyIncludes(cdp, '@test.dev')));
    check('results never expose role/status fields', !(await bodyIncludes(cdp, '"role"')));

    // Changing a filter invalidates the result set (back to idle)
    check('change the district', await selectByText(cdp, '#search-district', 'Dhaka'));
    await waitFor(cdp, `document.querySelector('[data-testid="search-idle"]')`, 10000, 'reset to idle');
    check('filter change resets to the idle panel', await exists(cdp, '[data-testid="search-idle"]'));
    check('stale results are cleared', (await countOf(cdp, '[data-testid="donor-card"]')) === 0);

    // 4. Logged-in navbar ─────────────────────────────────────────────────────
    console.log('\n── Navbar (logged in) ──');
    await loginVia(cdp, EMAIL_D);
    await goto(cdp, '/');
    await waitFor(cdp, `document.querySelector('[data-testid="site-avatar"]')`, 20000, 'avatar button');
    check('logged in: funding link appears', await exists(cdp, '[data-testid="site-nav-funding"]'));
    check('logged in: avatar menu button appears', await exists(cdp, '[data-testid="site-avatar"]'));
    check('logged in: plain login button is gone', !(await exists(cdp, '[data-testid="site-login"]')));

    await click(cdp, '[data-testid="site-avatar"]');
    await waitFor(cdp, `document.querySelector('[data-testid="site-user-menu"]')`, 10000, 'user menu');
    check('dropdown: Dashboard item', await exists(cdp, '[data-testid="site-dashboard-link"]'));
    check('dropdown: Log out item', await exists(cdp, '[data-testid="site-logout"]'));

    await click(cdp, '[data-testid="site-dashboard-link"]');
    await waitFor(cdp, `location.pathname === '/dashboard'`, 15000, 'dropdown dashboard');
    check('dropdown Dashboard → /dashboard', (await cdp.eval('location.pathname')) === '/dashboard');

    await goto(cdp, '/');
    await waitFor(cdp, `document.querySelector('[data-testid="site-avatar"]')`, 20000, 'avatar button');
    await click(cdp, '[data-testid="site-avatar"]');
    await waitFor(cdp, `document.querySelector('[data-testid="site-logout"]')`, 10000, 'logout item');
    await click(cdp, '[data-testid="site-logout"]');
    await waitFor(cdp, `document.querySelector('[data-testid="site-login"]')`, 15000, 'login returns');
    check('logout: logged-out nav restored on /',
      (await cdp.eval('location.pathname')) === '/' && !(await exists(cdp, '[data-testid="site-avatar"]')));

    // 5. Mobile navbar (375px) ────────────────────────────────────────────────
    console.log('\n── Mobile navbar (375px) ──');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 667,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await goto(cdp, '/'); // fresh load after the media-query change
    await waitFor(cdp, `document.querySelector('[data-testid="site-mobile-menu"]')`, 20000, 'hamburger');
    check('hamburger visible below md', await visible(cdp, '[data-testid="site-mobile-menu"]'));
    check('desktop nav hidden below md',
      (await cdp.eval(`document.querySelector('[data-testid="site-nav-requests"]')?.offsetParent === null`)));

    await click(cdp, '[data-testid="site-mobile-menu"]');
    await waitFor(cdp, `document.querySelector('[data-testid="site-mobile-panel"]')`, 10000, 'mobile panel');
    check('mobile panel opens', await visible(cdp, '[data-testid="site-mobile-panel"]'));
    check('panel: login button while logged out', await exists(cdp, '[data-testid="site-mobile-login"]'));
    check('panel: requests link present',
      await exists(cdp, `[data-testid="site-mobile-panel"] [data-testid="site-nav-requests"]`));
    await click(cdp, `[data-testid="site-mobile-panel"] [data-testid="site-nav-requests"]`);
    await waitFor(cdp, `location.pathname === '/donation-requests'`, 15000, 'mobile nav');
    check('panel navigation → /donation-requests', (await cdp.eval('location.pathname')) === '/donation-requests');

    // Restore desktop metrics for any follow-up run
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    await cdp.send('Emulation.setDeviceMetricsOverride', desktop);

    // 6. Funding page ─────────────────────────────────────────────────────────
    console.log('\n── /funding ──');
    await goto(cdp, '/funding');
    await waitFor(cdp, `document.querySelector('[data-testid="funding-table"]')`, 20000, 'funding page');
    check('funding page renders the records table', await exists(cdp, '[data-testid="funding-table"]'));
    check('funding: heading present', await bodyIncludes(cdp, 'Funding & campaigns'));
    check('funding: Give Fund button shown while logged out', await exists(cdp, '[data-testid="give-fund"]'));
    check('funding: navbar requests link still reachable', await exists(cdp, '[data-testid="site-nav-requests"]'));
  } finally {
    try {
      proc.kill();
    } catch {
      /* already gone */
    }
  }
  await cleanupSeeds().catch(() => {});

  // ── Summary ────────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log('\n============================================================');
  console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
  if (failed.length) {
    console.log('Failed:');
    for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('E2E run aborted:', err);
  process.exit(1);
});
