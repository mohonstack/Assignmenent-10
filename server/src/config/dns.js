/**
 * Node DNS resilience.
 *
 * The MongoDB driver resolves `mongodb+srv://` through Node's DNS module
 * (c-ares). Some machines — typically after a proxy/VPN tool that ran its own
 * resolver on 127.0.0.1:53 is closed — leave c-ares pointing at a server that
 * no longer listens, so EVERY dns.resolve* call fails with ECONNREFUSED while
 * the OS resolver (nslookup, dns.lookup) still works. That surfaces as
 * `querySrv ECONNREFUSED _mongodb._tcp.…` and MongoDB never connects.
 *
 * ensureResolvableDns() only kicks in when the configured resolver fails a
 * probe, and only after a candidate answers that same probe — a healthy setup
 * is never touched and a blocked network is never "fixed" into a worse state.
 *
 * Used by config/db.js (server) and by the integration suites, which call
 * mongoose.connect() themselves.
 */
const dns = require('dns');

const logger = require('../utils/logger');

const FALLBACK_DNS_SERVERS = ['8.8.8.8', '1.1.1.1', '9.9.9.9'];
const DNS_PROBE_HOSTS = ['example.com', 'cloudflare.com'];

/** 'unknown' → not checked yet · 'ok' · 'fixed' · 'broken' (retried later) */
let dnsState = 'unknown';
let dnsWarned = false;

/** @returns {Promise<boolean>} true when an A-record lookup succeeds */
async function probeDns() {
  for (const host of DNS_PROBE_HOSTS) {
    try {
      await dns.promises.resolve4(host);
      return true;
    } catch {
      // try the next host
    }
  }
  return false;
}

/**
 * Verify Node's DNS resolver can answer; switch to a public resolver when it
 * cannot. Runs at most once per process (re-probed only while still broken).
 */
async function ensureResolvableDns() {
  if (dnsState === 'ok' || dnsState === 'fixed') return;

  const original = dns.getServers();
  if (await probeDns()) {
    dnsState = 'ok';
    return;
  }

  for (const server of FALLBACK_DNS_SERVERS) {
    dns.setServers([server]);
    if (await probeDns()) {
      dnsState = 'fixed';
      logger.warn(
        `DNS resolver ${original.join(', ') || '(none)'} is not answering — switched Node's DNS to ${server} so MongoDB SRV lookups work.`
      );
      return;
    }
  }

  dns.setServers(original);
  dnsState = 'broken';
  if (!dnsWarned) {
    dnsWarned = true;
    logger.warn(
      'No DNS resolver answered (tried the configured servers and public fallbacks) — MongoDB SRV lookups will fail until DNS works.'
    );
  }
}

module.exports = { ensureResolvableDns };
