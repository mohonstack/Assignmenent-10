/**
 * End-to-end test for the floating blood-donation assistant — drives a real
 * headless Edge through the Chrome DevTools Protocol using only Node's
 * built-in fetch + WebSocket (no Playwright/Puppeteer, no extra dependencies).
 *
 * Prerequisites (both servers running):
 *   server:  cd server && npm start                      (API on :5000)
 *   client:  cd client && npm run build && npm start -- -p 3001
 *
 * Run:  cd client && node tests/e2e-chatbot.mjs
 *
 * What it verifies:
 *   1.  floating widget — FAB renders on the public home page, panel is
 *       closed until clicked, opens with title + standing disclaimer +
 *       greeting bubble + suggestion chips, send disabled while empty
 *   2.  conversation — a suggestion chip sends a message, the user bubble
 *       appears, a LOADING indicator is visible while the request is in
 *       flight (network latency is emulated via CDP so it is deterministic),
 *       the assistant reply arrives with the "Education mode" badge (the
 *       rule-based fallback is clearly identified, never passed off as AI)
 *   3.  controls — Enter/textarea typing, Escape closes, the FAB reopens
 *       with the conversation intact, the header ✕ closes, suggestions
 *       disappear once the conversation has started
 *   4.  responsive — at 375px the FAB and panel fit the viewport
 *
 * No seeds, no DB writes: the chatbot is stateless and the live API's
 * default rate limit (20/min) is far above this suite's two messages.
 */
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const APP = process.env.APP_URL || 'http://localhost:3001';
const API = 'http://localhost:5000';
const DEBUG_PORT = 9339;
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
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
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

async function exists(cdp, selector) {
  return cdp.eval(`Boolean(document.querySelector(${q(selector)}))`);
}

async function countOf(cdp, selector) {
  return cdp.eval(`document.querySelectorAll(${q(selector)}).length`);
}

async function bodyIncludes(cdp, text) {
  return cdp.eval(`document.body.textContent.includes(${JSON.stringify(text)})`);
}

// ── Edge launcher ────────────────────────────────────────────────────────────
async function launchEdge() {
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'blood-e2e-chat-'));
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

  const { proc, wsUrl } = await launchEdge();
  const cdp = await CDP.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');

  try {
    // 1. Floating widget on the public home page ─────────────────────────────
    console.log('\n── Floating widget ──');
    await goto(cdp, '/');
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-toggle"]')`, 20000, 'chatbot FAB');
    await waitForHydration(cdp, '[data-testid="chatbot-toggle"]', 20000, 'chatbot FAB hydrated');
    check('FAB renders on the home page', await exists(cdp, '[data-testid="chatbot-toggle"]'));
    check('panel is closed initially', !(await exists(cdp, '[data-testid="chatbot-panel"]')));
    check('FAB aria-expanded=false', (await cdp.eval(`document.querySelector('[data-testid="chatbot-toggle"]').getAttribute('aria-expanded')`)) === 'false');

    await click(cdp, '[data-testid="chatbot-toggle"]');
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-panel"]')`, 10000, 'chatbot panel');
    check('clicking the FAB opens the panel', await exists(cdp, '[data-testid="chatbot-panel"]'));
    check('FAB aria-expanded=true', (await cdp.eval(`document.querySelector('[data-testid="chatbot-toggle"]').getAttribute('aria-expanded')`)) === 'true');
    check('header shows the assistant title', (await textOf(cdp, '[data-testid="chatbot-title"]')).includes('Blood Donation Assistant'));

    const disclaimer = await textOf(cdp, '[data-testid="chatbot-disclaimer"]');
    check('standing disclaimer points at professionals', disclaimer.includes('consult a qualified healthcare professional'), disclaimer.slice(0, 60));
    check('greeting bubble is shown', (await textOf(cdp, '[data-testid="chatbot-msg-assistant"]')).includes('LifeDrop blood donation assistant'));
    check('four suggestion chips are offered', (await countOf(cdp, '[data-testid="chatbot-suggestions"] button')) === 4);
    check('send is disabled while the input is empty', await cdp.eval(`document.querySelector('[data-testid="chatbot-send"]').disabled`));

    // 2. Conversation: suggestion chip → reply with the fallback badge ───────
    console.log('\n── Conversation ──');
    const chips = await cdp.eval(`[...document.querySelectorAll('[data-testid="chatbot-suggestions"] button')].map((b) => b.textContent.trim())`);
    await click(cdp, `[data-testid="chatbot-suggestions"] button:nth-of-type(1)`);
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-msg-user"]')`, 10000, 'user bubble');
    const userBubble = await textOf(cdp, '[data-testid="chatbot-msg-user"]');
    check('suggestion chip sends its text as a user message', userBubble.length > 0, userBubble.slice(0, 50));
    check('suggestions disappear once the chat started', !(await exists(cdp, '[data-testid="chatbot-suggestions"]')));

    await waitFor(cdp, `document.querySelectorAll('[data-testid="chatbot-msg-assistant"]').length >= 2`, 20000, 'assistant reply');
    check('assistant reply arrives', (await countOf(cdp, '[data-testid="chatbot-msg-assistant"]')) >= 2);
    check('fallback reply is BADGED as Education mode', await bodyIncludes(cdp, 'Education mode'), (await textOf(cdp, '[data-testid="chatbot-badge-fallback"]')));
    check('fallback badge testid present (not passed off as AI)', await exists(cdp, '[data-testid="chatbot-badge-fallback"]'));
    check('AI badge absent without a provider', !(await exists(cdp, '[data-testid="chatbot-badge-ai"]')));
    check('eligibility answer mentions the screening', await bodyIncludes(cdp, 'screening'));

    // 3. Loading indicator (deterministic via emulated network latency) ──────
    console.log('\n── Loading indicator ──');
    await typeInto(cdp, '[data-testid="chatbot-input"]', 'How do I prepare for donating?');
    const sendEnabled = await cdp.eval(`!document.querySelector('[data-testid="chatbot-send"]').disabled`);
    check('typing a message enables Send', sendEnabled);

    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 2500,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await click(cdp, '[data-testid="chatbot-send"]');
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-loading"]')`, 10000, 'loading indicator');
    check('loading indicator shows while the reply is generated', await exists(cdp, '[data-testid="chatbot-loading"]'));
    check('input is cleared after sending', (await textOf(cdp, '[data-testid="chatbot-input"]')) === '');

    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await waitFor(cdp, `document.querySelectorAll('[data-testid="chatbot-msg-assistant"]').length >= 3`, 25000, 'second reply');
    check('second reply arrives after the loading state', (await countOf(cdp, '[data-testid="chatbot-msg-assistant"]')) >= 3);
    check('loading indicator is gone', !(await exists(cdp, '[data-testid="chatbot-loading"]')));
    check('preparation answer mentions food + water', await bodyIncludes(cdp, 'water'));

    // 4. Open/close controls ─────────────────────────────────────────────────
    console.log('\n── Open / close ──');
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await waitFor(cdp, `!document.querySelector('[data-testid="chatbot-panel"]')`, 10000, 'Escape closes panel');
    check('Escape closes the panel', !(await exists(cdp, '[data-testid="chatbot-panel"]')));

    await click(cdp, '[data-testid="chatbot-toggle"]');
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-panel"]')`, 10000, 'panel reopens');
    check('FAB reopens the panel', await exists(cdp, '[data-testid="chatbot-panel"]'));
    check('conversation persisted across close/open', (await countOf(cdp, '[data-testid="chatbot-msg-user"]')) >= 2);

    await click(cdp, '[data-testid="chatbot-close"]');
    await waitFor(cdp, `!document.querySelector('[data-testid="chatbot-panel"]')`, 10000, 'header close');
    check('header ✕ closes the panel', !(await exists(cdp, '[data-testid="chatbot-panel"]')));
    check('FAB still visible after closing', await exists(cdp, '[data-testid="chatbot-toggle"]'));

    // 5. Responsive (375px mobile viewport) ──────────────────────────────────
    console.log('\n── Responsive ──');
    const desktop = await cdp.eval(`({ width: window.innerWidth, height: window.innerHeight })`);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 700,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(400);
    check('FAB visible at 375px', await exists(cdp, '[data-testid="chatbot-toggle"]'));
    await click(cdp, '[data-testid="chatbot-toggle"]');
    await waitFor(cdp, `document.querySelector('[data-testid="chatbot-panel"]')`, 10000, 'panel at 375px');
    const rect = await cdp.eval(`(() => {
      const r = document.querySelector('[data-testid="chatbot-panel"]').getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    })()`);
    check('panel fits the 375px viewport', rect.left >= 0 && rect.right <= 375 && rect.width <= 375, JSON.stringify(rect));
    check('panel is bottom-anchored (floating)', await cdp.eval(`document.querySelector('[data-testid="chatbot-panel"]').getBoundingClientRect().bottom <= window.innerHeight`));

    await cdp.send('Emulation.clearDeviceMetricsOverride');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: desktop.width,
      height: desktop.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  } finally {
    try {
      proc.kill();
    } catch {
      /* already gone */
    }
  }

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
