/**
 * End-to-end test for the SSLCommerz funding flow — drives a real headless
 * Edge through the Chrome DevTools Protocol using only Node's built-in
 * fetch + WebSocket (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                      (API on :5000)
 *   client:  cd client && npm run build && npm start -- -p 3001
 *
 * Run:  cd client && APP_URL=http://localhost:3001 node tests/e2e-funding.mjs
 *
 * What it verifies:
 *   1.  anonymous /funding — seeded verified records in the table (donor
 *       name, formatted amount, date, Verified badge), total = baseline +
 *       seeds, Give Fund → /login?next=/funding
 *   2.  signed-in Give Fund modal — donor identity read-only, amount
 *       validation (required / below ৳10 / above ৳500,000), then a STUBBED
 *       /payments/initiate → the browser follows redirectUrl exactly like it
 *       would to the SSLCommerz hosted checkout, and the API's verified
 *       ?payment=success result banner appears
 *   3.  direct ?payment=failed / canceled / invalid result banners
 *   4.  admin + volunteer dashboards show the total verified funding amount
 *   5.  seeded records are removed again (transactionId prefix E2EFUND), at
 *       the start and the end, so other suites keep seeing a clean total
 *
 * The /payments/initiate call is stubbed in-page (window.fetch) so the run
 * never contacts the real gateway; the REAL server-side verification of
 * success/fail/cancel/IPN is covered by server/tests/payments.integration.mjs.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url); // anchored here → client/lib
const { formatTaka } = require('../lib/chart-data.js');

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9338;
const EDGE =
  process.env.EDGE_PATH ||
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..', '..', 'server');

const stamp = Date.now();
const DONOR_EMAIL = `fund-don-${stamp}@test.dev`;
const ADMIN_EMAIL = `fund-adm-${stamp}@test.dev`;
const VOL_EMAIL = `fund-vol-${stamp}@test.dev`;
const DONOR_NAME = 'Fund Donor';

/** Seeded verified payments → 500 + 250 + 100 = ৳850. */
const SEEDS = [
  { name: 'Ayesha Rahman', amount: 500 },
  { name: 'Karim Uddin', amount: 250 },
  { name: 'Sumaiya Akter', amount: 100 },
];
const SEEDED_TOTAL = SEEDS.reduce((sum, s) => sum + s.amount, 0);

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

async function valueOf(cdp, selector) {
  return cdp.eval(`(document.querySelector(${q(selector)})?.value ?? '')`);
}

async function pathOf(cdp) {
  return cdp.eval('location.pathname');
}

async function searchOf(cdp) {
  return cdp.eval('location.search');
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

async function exists(cdp, selector) {
  return cdp.eval(`Boolean(document.querySelector(${q(selector)}))`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-fund-'));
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

async function registerViaApi(email, name) {
  const reg = await apiCall('/api/v1/auth/register', {
    method: 'POST',
    body: { name, email, password: 'password123', bloodGroup: 'O+', district: 'Dhaka', upazila: 'Mirpur' },
  });
  if (reg.status !== 201) throw new Error(`API register failed for ${email}: ${reg.status}`);
  return { id: reg.json.data.user.id };
}

// ── DB helpers (server's mongoose — no role backdoor API) ───────────────────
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

async function promoteTo(userId, role) {
  await withDb(async (mongoose) => {
    const result = await mongoose.connection.db
      .collection('user')
      .updateOne({ _id: new mongoose.Types.ObjectId(userId) }, { $set: { role } });
    if (result.modifiedCount !== 1) throw new Error(`promote ${userId} → ${role} modified nothing`);
  });
}

/** Insert the verified funding rows the table/dashboard assertions rely on. */
async function seedFunding(donorId) {
  await withDb(async (mongoose) => {
    const now = new Date();
    const docs = SEEDS.map((seed, i) => ({
      transactionId: `E2EFUND-${stamp}-${i}`,
      userId: new mongoose.Types.ObjectId(donorId),
      name: seed.name,
      amount: seed.amount,
      currency: 'BDT',
      status: 'verified',
      date: now,
      createdAt: now,
    }));
    await mongoose.connection.db.collection('funding').insertMany(docs);
  });
}

/** Remove every E2EFUND seed (start = crashed-run insurance, end = hygiene). */
async function cleanupSeeds() {
  await withDb(async (mongoose) => {
    await mongoose.connection.db
      .collection('funding')
      .deleteMany({ transactionId: { $regex: '^E2EFUND' } });
  });
}

// ── UI session helpers ───────────────────────────────────────────────────────
async function loginVia(cdp, email, nextPath = '/dashboard') {
  await goto(cdp, `/login?next=${encodeURIComponent(nextPath)}`);
  await waitForHydration(cdp, '#login-email', 15000, 'login form');
  await typeInto(cdp, '#login-email', email);
  await typeInto(cdp, '#login-password', 'password123');
  await click(cdp, `button[type="submit"]`);
  await waitFor(cdp, `location.pathname === ${JSON.stringify(nextPath)}`, 25000, `login ${email} → ${nextPath}`);
}

async function logoutVia(cdp) {
  await goto(cdp, '/dashboard/profile');
  await waitFor(cdp, `document.querySelector('[data-testid="logout-button"]')`, 15000, 'logout button');
  await click(cdp, `[data-testid="logout-button"]`);
  await waitFor(cdp, `location.pathname === '/login'`, 15000, 'logout → /login');
}

// ── Preconditions ────────────────────────────────────────────────────────────
async function assertServersUp() {
  const api = await fetch(`${API}/api/health`).then((r) => r.ok).catch(() => false);
  const web = await fetch(APP).then((r) => r.ok).catch(() => false);
  if (!api) throw new Error(`API not reachable at ${API} — start it with: cd server && npm start`);
  if (!web) throw new Error(`Next app not reachable at ${APP} — build + start it first`);
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  await assertServersUp();

  // ── Setup (Node side) ──────────────────────────────────────────────────────
  console.log('── Setup ──');
  await cleanupSeeds();
  const baselineRow = await apiCall('/api/v1/funding');
  const baseline = baselineRow.json?.meta?.totalAmount ?? 0;
  console.log(`baseline verified total: ${formatTaka(baseline)}`);

  const donor = await registerViaApi(DONOR_EMAIL, DONOR_NAME);
  const admin = await registerViaApi(ADMIN_EMAIL, 'Fund Admin');
  const volunteer = await registerViaApi(VOL_EMAIL, 'Fund Volunteer');
  await promoteTo(admin.id, 'admin');
  await promoteTo(volunteer.id, 'volunteer');
  await seedFunding(donor.id);
  const expectedTotal = baseline + SEEDED_TOTAL;
  console.log(`seeded ${SEEDS.length} verified records (${formatTaka(SEEDED_TOTAL)}) → expected total ${formatTaka(expectedTotal)}`);

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');

  try {
    // 1. Anonymous /funding ───────────────────────────────────────────────────
    console.log('\n── Anonymous /funding ──');
    await goto(cdp, '/funding');
    await waitFor(cdp, `document.querySelector('[data-testid="funding-table"]')`, 25000, 'funding table');
    const rowCount = await cdp.eval(`document.querySelectorAll('[data-testid="funding-row"]').length`);
    check('table lists the seeded verified records', rowCount >= SEEDS.length, `got ${rowCount} rows`);
    check('empty state hidden while records exist', !(await exists(cdp, '[data-testid="funding-empty"]')));
    check('row shows the donor name', await bodyIncludes(cdp, 'Ayesha Rahman'));
    check('row shows the formatted amount (৳500)', await bodyIncludes(cdp, '৳500'));
    check('row shows a formatted date (e.g. 20 Dec 2026)',
      await cdp.eval(`/\\d{1,2} [A-Z][a-z]{2} \\d{4}/.test(document.body.textContent)`));
    check('row shows the Verified badge', await exists(cdp, '[data-testid="funding-status"]'));
    const totalText = await textOf(cdp, '[data-testid="funding-total"]');
    check('total shows baseline + seeds',
      totalText === formatTaka(expectedTotal),
      `got "${totalText}" expected "${formatTaka(expectedTotal)}"`);
    check('count line mentions verified payments',
      (await textOf(cdp, '[data-testid="funding-count"]')).includes('verified payment'));

    await waitForHydration(cdp, '[data-testid="give-fund"]', 15000, 'give-fund hydrated');
    await waitFor(cdp, `!document.querySelector('[data-testid="give-fund"]').disabled`, 15000, 'give-fund enabled');
    await click(cdp, '[data-testid="give-fund"]');
    await waitFor(cdp, `location.pathname === '/login'`, 15000, 'Give Fund while logged out → login');
    check('anonymous Give Fund → /login (with next=/funding)',
      (await pathOf(cdp)) === '/login' && (await searchOf(cdp)).includes('funding'),
      `${await pathOf(cdp)}${await searchOf(cdp)}`);

    // 2. Signed-in Give Fund modal ───────────────────────────────────────────
    console.log('\n── Give Fund (signed in) ──');
    await loginVia(cdp, DONOR_EMAIL, '/funding');
    await waitFor(cdp, `document.querySelector('[data-testid="funding-table"]')`, 20000, 'funding table after login');
    await waitForHydration(cdp, '[data-testid="give-fund"]', 15000, 'give-fund hydrated (in)');
    await waitFor(cdp, `!document.querySelector('[data-testid="give-fund"]').disabled`, 15000, 'give-fund enabled (in)');
    await click(cdp, '[data-testid="give-fund"]');
    await waitFor(cdp, `document.querySelector('[data-testid="fund-amount"]')`, 15000, 'payment form opens');
    check('Give Fund opens the payment amount form', true);
    check('donor name shown read-only in the form',
      (await cdp.eval(`document.querySelector('[data-testid="fund-identity-name"]')?.readOnly`)) === true &&
      (await valueOf(cdp, '[data-testid="fund-identity-name"]')) === DONOR_NAME,
      await valueOf(cdp, '[data-testid="fund-identity-name"]'));
    check('donor email shown read-only in the form',
      (await cdp.eval(`document.querySelector('[data-testid="fund-identity-email"]')?.readOnly`)) === true &&
      (await valueOf(cdp, '[data-testid="fund-identity-email"]')) === DONOR_EMAIL);

    // Amount validation matrix (client rules; the server re-validates).
    await click(cdp, '[data-testid="fund-submit"]');
    await waitFor(cdp, `document.querySelector('[data-testid="fund-amount-error"]')`, 10000, 'required error');
    check('empty amount → "Amount is required"',
      (await textOf(cdp, '[data-testid="fund-amount-error"]')) === 'Amount is required');

    await typeInto(cdp, '[data-testid="fund-amount"]', '5');
    await waitFor(cdp, `document.querySelector('[data-testid="fund-amount-error"]')?.textContent.includes('Minimum')`,
      10000, 'minimum error');
    check('amount 5 → minimum ৳10 error',
      (await textOf(cdp, '[data-testid="fund-amount-error"]')) === 'Minimum amount is ৳10',
      await textOf(cdp, '[data-testid="fund-amount-error"]'));

    await typeInto(cdp, '[data-testid="fund-amount"]', '999999');
    await waitFor(cdp, `document.querySelector('[data-testid="fund-amount-error"]')?.textContent.includes('Maximum')`,
      10000, 'maximum error');
    check('amount 999999 → maximum ৳500,000 error',
      (await textOf(cdp, '[data-testid="fund-amount-error"]')) === 'Maximum amount is ৳500,000',
      await textOf(cdp, '[data-testid="fund-amount-error"]'));

    // 3. Valid amount → initiate → redirect (stubbed gateway session) ────────
    console.log('\n── Redirect to checkout + verified result ──');
    await typeInto(cdp, '[data-testid="fund-amount"]', '50');
    await waitFor(cdp, `!document.querySelector('[data-testid="fund-amount-error"]')`, 10000, 'error cleared');
    // Stub ONLY the session call — everything else keeps hitting the real API.
    await cdp.eval(`(() => {
      if (window.__initStubbed) return 'already';
      const real = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.includes('/api/v1/funding/payments/initiate')) {
          return Promise.resolve(new Response(
            JSON.stringify({
              success: true,
              message: 'Payment session created',
              data: {
                tranId: 'E2ESTUB',
                redirectUrl: ${JSON.stringify(`${APP}/funding?payment=success&tran_id=E2ESTUB`)},
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } }
          ));
        }
        return real(input, init);
      };
      window.__initStubbed = true;
      return true;
    })()`);
    check('initiate call stubbed in-page (no real gateway)', true);

    await click(cdp, '[data-testid="fund-submit"]');
    await waitFor(cdp, `location.pathname === '/funding' && location.search.includes('payment=success')`,
      20000, 'browser follows redirectUrl');
    check('browser followed redirectUrl to the verified result URL', true, `${await pathOf(cdp)}${await searchOf(cdp)}`);

    await waitFor(cdp, `document.querySelector('[data-testid="payment-success"]')`, 15000, 'success banner');
    check('payment success feedback shown', await bodyIncludes(cdp, 'Payment successful'));
    check('banner carries the transaction id', await bodyIncludes(cdp, 'E2ESTUB'));
    // The banner paints before the records fetch resolves — wait for the table.
    await waitFor(cdp, `document.querySelector('[data-testid="funding-table"]')`, 20000, 'table after redirect');
    check('funding table still renders after the redirect', await exists(cdp, '[data-testid="funding-table"]'));

    // 4. Failure / cancellation / invalid feedback ───────────────────────────
    console.log('\n── Failure / cancellation / invalid feedback ──');
    for (const [status, testid, title] of [
      ['failed', 'payment-failed', 'Payment failed'],
      ['canceled', 'payment-canceled', 'Payment canceled'],
      ['invalid', 'payment-invalid', 'Payment not verified'],
    ]) {
      await goto(cdp, `/funding?payment=${status}`);
      await waitFor(cdp, `document.querySelector('[data-testid="${testid}"]')`, 20000, `${status} banner`);
      check(`?payment=${status} → "${title}" feedback`, await bodyIncludes(cdp, title));
      await waitFor(cdp, `document.querySelector('[data-testid="funding-table"]')`, 20000, `table with ${status} banner`);
      check(`${status} banner keeps the records table`, await exists(cdp, '[data-testid="funding-table"]'));
    }

    // 5. Admin + volunteer dashboards show the verified total ────────────────
    console.log('\n── Staff dashboards ──');
    await logoutVia(cdp);
    await loginVia(cdp, ADMIN_EMAIL, '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="stat-funding-value"]')`, 20000, 'admin stats');
    const adminTotal = await textOf(cdp, '[data-testid="stat-funding-value"]');
    check('admin dashboard shows the total verified funding',
      adminTotal === formatTaka(expectedTotal), `got "${adminTotal}" expected "${formatTaka(expectedTotal)}"`);

    await logoutVia(cdp);
    await loginVia(cdp, VOL_EMAIL, '/dashboard');
    await waitFor(cdp, `document.querySelector('[data-testid="stat-funding-value"]')`, 20000, 'volunteer stats');
    const volTotal = await textOf(cdp, '[data-testid="stat-funding-value"]');
    check('volunteer dashboard shows the same verified total',
      volTotal === formatTaka(expectedTotal), `got "${volTotal}" expected "${formatTaka(expectedTotal)}"`);
  } finally {
    try {
      cdp.ws.close();
    } catch {
      /* ignore */
    }
    proc.kill();
    await cleanupSeeds().catch(() => {});
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${'='.repeat(60)}`);
  console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
  if (failed.length) {
    console.log('\nFailed:');
    failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
    process.exit(1);
  }
  console.log('All funding E2E tests passed.');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nE2E run failed:', err.message);
  process.exit(1);
});
