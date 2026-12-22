/**
 * End-to-end test for the profile page — drives a real headless Edge through
 * the Chrome DevTools Protocol using only Node's built-in fetch + WebSocket
 * (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start          (API on :5000)
 *   client:  cd client && npm run build && npm start   (web on :3000)
 *
 * Run:  cd client && node tests/e2e.mjs
 *
 * What it verifies:
 *   1.  register through the UI → redirected to /dashboard/profile
 *   2.  profile form is DISABLED by default (view mode), email disabled
 *   3.  Edit enables fields; email stays disabled in edit mode
 *   4.  Save → success alert, value persisted after reload
 *   5.  Cancel reverts unsaved edits
 *   6.  loading state while the profile request is in flight (slow network)
 *   7.  error state: avatar upload without an ImageBB key → error alert,
 *       input preserved (edit mode kept)
 *   8.  logout → /login → login again → profile loads
 *   9.  unauthenticated visit to /dashboard → redirected to /login
 */
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9333;
const EDGE =
  process.env.EDGE_PATH ||
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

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
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
}

async function selectOption(cdp, selector, value) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function setFile(cdp, selector, base64, filename, mime) {
  return cdp.eval(`(() => {
    const input = document.querySelector(${q(selector)});
    if (!input) return false;
    const bytes = Uint8Array.from(atob(${JSON.stringify(base64)}), (c) => c.charCodeAt(0));
    const file = new File([bytes], ${JSON.stringify(filename)}, { type: ${JSON.stringify(mime)} });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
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

async function valueOf(cdp, selector) {
  return cdp.eval(`document.querySelector(${q(selector)})?.value ?? null`);
}

async function isDisabled(cdp, selector) {
  // :disabled matches the input's own disabled attribute AND inheritance
  // from a disabled <fieldset> — the true interactive state.
  return cdp.eval(`document.querySelector(${q(selector)})?.matches(':disabled') ?? null`);
}

async function textOf(cdp, selector) {
  return cdp.eval(`(document.querySelector(${q(selector)})?.textContent ?? '').trim()`);
}

async function pathOf(cdp) {
  return cdp.eval('location.pathname');
}

async function setLatency(cdp, ms) {
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: ms,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-'));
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

  // Wait for the DevTools endpoint.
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

// ── Preconditions ────────────────────────────────────────────────────────────
async function assertServersUp() {
  const api = await fetch(`${API}/api/health`).then((r) => r.ok).catch(() => false);
  const web = await fetch(APP).then((r) => r.ok).catch(() => false);
  if (!api || !web) {
    console.error(`Servers not reachable (api=${api}, web=${web}).`);
    console.error('Start them first:  cd server && npm start   /   cd client && npm start');
    process.exit(2);
  }
}

// ── Test ─────────────────────────────────────────────────────────────────────
async function main() {
  await assertServersUp();

  const stamp = Date.now();
  const EMAIL = `e2e-${stamp}@test.dev`;
  const PASSWORD = 'password123';
  const NEW_NAME = `E2E Donor ${stamp}`;

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  try {
    // 1. Register through the UI ─────────────────────────────────────────────
    console.log('\n── Register through the UI ──');
    await goto(cdp, '/register');
    await waitFor(cdp, `document.querySelector('#reg-name')`, 20000, 'register form');
    await waitForHydration(cdp, '#reg-name', 20000, 'register form hydrated');
    check('register page renders its form', true);

    await typeInto(cdp, '#reg-name', 'E2E Test Donor');
    await typeInto(cdp, '#reg-email', EMAIL);
    await typeInto(cdp, '#reg-password', PASSWORD);
    await selectOption(cdp, '#reg-blood-group', 'O+');
    await typeInto(cdp, '#reg-district', 'Dhaka');
    await typeInto(cdp, '#reg-upazila', 'Mirpur');
    await click(cdp, `button[type="submit"]`);

    await waitFor(cdp, `location.pathname === '/dashboard/profile'`, 25000, 'redirect to profile');
    check('register redirects to /dashboard/profile', (await pathOf(cdp)) === '/dashboard/profile');

    // 2. Default state: everything disabled, email disabled ─────────────────
    console.log('\n── Profile: disabled by default ──');
    await waitFor(cdp, `document.querySelector('[data-testid="profile-page"]')`, 20000, 'profile page');
    await waitFor(cdp, `document.querySelector('#profile-name')`, 20000, 'profile form');

    check('name field disabled in view mode', (await isDisabled(cdp, '#profile-name')) === true);
    check('blood group disabled in view mode', (await isDisabled(cdp, '#profile-blood-group')) === true);
    check('district disabled in view mode', (await isDisabled(cdp, '#profile-district')) === true);
    check('upazila disabled in view mode', (await isDisabled(cdp, '#profile-upazila')) === true);
    check('email disabled in view mode', (await isDisabled(cdp, '#profile-email')) === true);
    check('email shows the registered address', (await valueOf(cdp, '#profile-email')) === EMAIL);
    check('header shows the registered name', (await textOf(cdp, '[data-testid="profile-name"]')) === 'E2E Test Donor');
    check('avatar file input disabled in view mode', (await isDisabled(cdp, 'input[type="file"]')) === true);
    check('Edit button present, click enters edit mode', await click(cdp, `[data-testid="edit-button"]`));

    // 3. Edit mode: fields enabled, email STILL disabled ────────────────────
    console.log('\n── Edit mode ──');
    await waitFor(cdp, `document.querySelector('[data-testid="save-button"]')`, 10000, 'save button');
    check('name enabled in edit mode', (await isDisabled(cdp, '#profile-name')) === false);
    check('blood group enabled in edit mode', (await isDisabled(cdp, '#profile-blood-group')) === false);
    check('district enabled in edit mode', (await isDisabled(cdp, '#profile-district')) === false);
    check('upazila enabled in edit mode', (await isDisabled(cdp, '#profile-upazila')) === false);
    check('avatar file input enabled in edit mode', (await isDisabled(cdp, 'input[type="file"]')) === false);
    check('email STILL disabled in edit mode (read-only)', (await isDisabled(cdp, '#profile-email')) === true);
    check('Save button present',
      Boolean(await cdp.eval(`Boolean(document.querySelector('[data-testid="save-button"]'))`)));

    // 4. Save → success alert + persistence ─────────────────────────────────
    console.log('\n── Save & persist ──');
    await typeInto(cdp, '#profile-name', NEW_NAME);
    await selectOption(cdp, '#profile-blood-group', 'A-');
    await typeInto(cdp, '#profile-district', 'Chattogram');
    await typeInto(cdp, '#profile-upazila', 'Pahartali');
    await click(cdp, `[data-testid="save-button"]`);

    await waitFor(cdp, `document.querySelector('.alert-success')`, 20000, 'success alert');
    const successText = await textOf(cdp, '.alert-success');
    check('success alert shown after save', /Profile updated/.test(successText), successText.slice(0, 60));
    check('returned to view mode (Edit button back)',
      Boolean(await cdp.eval(`Boolean(document.querySelector('[data-testid="edit-button"]'))`)));

    await goto(cdp, '/dashboard/profile');
    await waitFor(cdp, `document.querySelector('#profile-name')`, 20000, 'profile form after reload');
    await waitFor(cdp, `document.querySelector('#profile-name')?.value?.length > 0`, 20000, 'form hydrated');
    check('name persisted after reload', (await valueOf(cdp, '#profile-name')) === NEW_NAME);
    check('blood group persisted after reload', (await valueOf(cdp, '#profile-blood-group')) === 'A-');
    check('district persisted after reload', (await valueOf(cdp, '#profile-district')) === 'Chattogram');
    check('upazila persisted after reload', (await valueOf(cdp, '#profile-upazila')) === 'Pahartali');
    check('email still read-only after reload', (await valueOf(cdp, '#profile-email')) === EMAIL);

    // 5. Cancel reverts unsaved edits ───────────────────────────────────────
    console.log('\n── Cancel reverts edits ──');
    await click(cdp, `[data-testid="edit-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="save-button"]')`, 10000, 'save button');
    await typeInto(cdp, '#profile-name', 'THIS SHOULD BE DISCARDED');
    await click(cdp, `[data-testid="cancel-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="edit-button"]')`, 10000, 'edit button');
    check('cancel restores the saved name', (await valueOf(cdp, '#profile-name')) === NEW_NAME);

    // 6. Loading state (slow network while the profile request runs) ────────
    console.log('\n── Loading state ──');
    await setLatency(cdp, 1200);
    await goto(cdp, '/dashboard/profile');
    // The indicator shows while auth + profile requests are in flight; poll
    // for it (it stays up for at least the emulated 1200ms latency).
    let sawLoading = false;
    try {
      await waitFor(cdp, `document.querySelector('[data-testid="profile-loading"]')`, 8000, 'loading indicator');
      sawLoading = true;
    } catch {
      sawLoading = false;
    }
    check('loading indicator shown while fetching', sawLoading);
    await waitFor(cdp, `document.querySelector('#profile-name')?.value?.length > 0`, 30000, 'profile loaded');
    check('profile resolves after loading', (await valueOf(cdp, '#profile-name')) === NEW_NAME);
    await setLatency(cdp, 0);

    // 7. Error state: avatar upload without an ImageBB key ──────────────────
    console.log('\n── Error state (avatar upload) ──');
    await click(cdp, `[data-testid="edit-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="save-button"]')`, 10000, 'save button');
    // 1×1 transparent PNG
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await setFile(cdp, 'input[type="file"]', png, 'avatar.png', 'image/png');
    await typeInto(cdp, '#profile-name', `${NEW_NAME} Edited`);
    await click(cdp, `[data-testid="save-button"]`);

    await waitFor(cdp, `document.querySelector('.alert-error')`, 25000, 'error alert');
    const errorText = await textOf(cdp, '.alert-error');
    check('error alert shown when save fails', /not configured|failed|upload/i.test(errorText),
      errorText.slice(0, 80));
    check('failed save keeps edit mode (input not lost)',
      Boolean(await cdp.eval(`Boolean(document.querySelector('[data-testid="save-button"]'))`)));
    check('failed save keeps the typed name',
      (await valueOf(cdp, '#profile-name')) === `${NEW_NAME} Edited`);
    const apiKeyLeaked = await cdp.eval(
      `document.body.innerText.includes(${JSON.stringify(process.env.IMAGEBB_API_KEY || '__none__')})`
    );
    check('no API key leaked into the page', !apiKeyLeaked);

    // Recover: cancel the failed edit.
    await click(cdp, `[data-testid="cancel-button"]`);
    await waitFor(cdp, `document.querySelector('[data-testid="edit-button"]')`, 10000, 'edit button');
    check('cancel after failure restores saved name', (await valueOf(cdp, '#profile-name')) === NEW_NAME);

    // 8. Logout → login again ───────────────────────────────────────────────
    console.log('\n── Logout / login ──');
    await click(cdp, `[data-testid="logout-button"]`);
    await waitFor(cdp, `location.pathname === '/login'`, 15000, 'redirect to login');
    check('logout redirects to /login', (await pathOf(cdp)) === '/login');

    await waitFor(cdp, `document.querySelector('#login-email')`, 15000, 'login form');
    await typeInto(cdp, '#login-email', EMAIL);
    await typeInto(cdp, '#login-password', PASSWORD);
    await click(cdp, `button[type="submit"]`);
    await waitFor(cdp, `location.pathname === '/'`, 25000, 'redirect after login');
    check('login returns to the home page', (await pathOf(cdp)) === '/');
    await goto(cdp, '/dashboard/profile');
    await waitFor(cdp, `document.querySelector('#profile-name')?.value?.length > 0`, 20000, 'profile after login');
    check('profile loads after re-login', (await valueOf(cdp, '#profile-name')) === NEW_NAME);

    // 9. Unauthenticated visit to the dashboard → /login ────────────────────
    console.log('\n── Route guard ──');
    await cdp.eval(`localStorage.clear()`);
    await goto(cdp, '/dashboard/profile');
    await waitFor(cdp, `location.pathname === '/login'`, 15000, 'guard redirect');
    check('unauthenticated /dashboard/profile redirects to /login',
      (await pathOf(cdp)) === '/login');
  } finally {
    try {
      cdp.ws.close();
    } catch {
      /* ignore */
    }
    proc.kill();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${'='.repeat(60)}`);
  console.log(`TOTAL: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`);
  if (failed.length) {
    console.log('\nFailed:');
    failed.forEach((f) => console.log(`  ✗ ${f.name} ${f.detail}`));
    process.exit(1);
  }
  console.log('All profile E2E tests passed.');
}

main().catch((err) => {
  console.error('\nE2E crashed:', err.message);
  process.exit(1);
});
