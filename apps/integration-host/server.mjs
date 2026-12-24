// Plain Node HTTP host (no framework, no dependency). [PROPOSED, Q-01] Runs on the AWS Ubuntu instance the client supplied.
// Mode comes from the Stripe key (mode.mjs): test by default; a live key starts only with STRIPE_LIVE_APPROVED=1 and a complete live config. No e-mail is ever sent by this host.
// Routes: GET /api/health, POST /api/stripe/webhook, POST /api/bridge/request, GET|POST /join, GET /join/done (join only when JOIN_PUBLIC=1).
// my-invoices stays 501 (members read AvenueInvoices in SharePoint instead). Never logs bodies, headers or secrets; secrets come from the environment.
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { health } from './handlers.mjs';
import { processEvent } from './events.mjs';
import { bridgeRequest, bridgeFromEnv } from './bridge.mjs';
import { joinForm, joinPost, donePage, rateLimiter } from './join.mjs';
import { stripeMode, stripeFromEnv, withTimeout, modeLine, redact } from './mode.mjs';
import { createTableStore } from './store.mjs';
import { createSqliteTable } from './sqliteTable.mjs';
import { createSwiftClient } from './swiftClient.mjs';
import { createSensorJob } from './sensorJob.mjs';
import { createPlanSource } from './plans.mjs';
import { createSwitchSource, getSwitches, switchesLine } from './switches.mjs';
import { resolveAccount } from './facility.mjs';

const MAX_BODY = 256 * 1024;
const send = (res, status, body) => { const s = JSON.stringify(body); res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), 'cache-control': 'no-store' }); res.end(s); };
const html = (res, status, s) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com" }); res.end(s); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { parts.length = 0; reject(Object.assign(new Error('too large'), { status: 413 })); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

/** Facility Stripe account status for health: booleans and where the account came from; no id. */
async function accountHealth(d) {
  const f = await resolveAccount(d).catch(() => ({ source: null }));
  return { stripeAccountSource: f.source, chargesEnabled: f.rec ? f.rec.chargesEnabled : (d.state.chargesEnabled ?? null), payoutsEnabled: f.rec ? f.rec.payoutsEnabled : null,
    detailsSubmitted: f.rec ? f.rec.detailsSubmitted : null, stripeStatusAt: f.rec?.updatedAt ?? null };
}

/** Builds the request listener. `deps`: store, webhookSecret(), nowSec(), allowedAccounts, version, secretConfigured(), and optionally
 *  bridge, stripe, account, bridgeKey, portalUrl, publicBaseUrl, joinPublic, applicationDays, state {chargesEnabled}. */
export function createApp(deps, log = () => {}) {
  let lastWebhookAt = null, webhookErrors = 0;
  const d = { ...deps, log, state: deps.state || {}, allow: deps.allow || rateLimiter(), lastWebhookAt: () => lastWebhookAt, live: !!deps.live };
  return async (req, res) => {
    let path; try { path = new URL(req.url, 'http://x').pathname; } catch { log('bad request path 400'); return send(res, 400, { error: 'bad request' }); }   // "//" is not a URL: outside this try it stopped the whole host
    let status = 500;
    const only = (m) => { if (req.method === m) return true; status = 405; send(res, 405, { error: 'method' }); return false; };
    try {
      if (path === '/api/health') {
        if (only('GET')) {
          const r = await health(d); status = r.status;
          const sw = await getSwitches(d).catch(() => ({ ok: false, source: 'list', readAt: null }));   // cached <= 60 s; booleans only (null = unreadable)
          const v = (k) => (sw.ok ? !!sw[k] : null);
          send(res, status, { ...r.body, webhookSecretConfigured: !!deps.secretConfigured?.(), stripeKeyConfigured: !!deps.stripe, bridgeConfigured: (deps.bridgeComplete ?? !!deps.bridge) && !!deps.bridgeKey, joinPublic: !!deps.joinPublic,
            paymentsRequired: v('paymentsRequired'), stripeBillingOn: v('stripeBillingOn'), stripeEmailsOn: v('stripeEmailsOn'), discountCouponOn: v('discountCouponOn'), overageBillingOn: v('overageBillingOn'), sensorsOn: v('sensorsOn'),
            switchesSource: sw.ok ? sw.source : 'unreadable', switchesReadAt: sw.readAt ?? null, switchesMissing: sw.ok ? (sw.missing || []) : null,
            ...await accountHealth(d),
            stripeMode: deps.mode || 'off', ...(deps.stripe?.couponStatus?.() ?? { couponConfigured: false, couponPercentOff: null }), customerEmailsEnabled: v('stripeEmailsOn'), webhookErrors,
            sensorsConfigured: !!deps.sensors, sensorsReporting: deps.sensors?.status().reporting ?? 0, sensorsNotFound: deps.sensors?.status().unmatched ?? [], callsThisMonth: deps.sensors?.status().callsThisMonth ?? null,
            sensorsOffline: deps.sensors?.status().offline ?? 0, sensorsStale: deps.sensors?.status().stale ?? 0, sensorsNewestReadingAt: deps.sensors?.status().newestReadingAt ?? null, sensorsLastError: deps.sensors?.status().lastError ?? null });
        }
      } else if (path === '/api/stripe/webhook') {
        if (only('POST')) {
          const r = await processEvent({ rawBody: await readBody(req), headers: req.headers }, d);
          if (r.status === 200 && r.body.status === 'processed') lastWebhookAt = new Date(d.nowSec() * 1000).toISOString();
          if (r.status >= 500) webhookErrors++;
          status = r.status; send(res, status, r.body);
        }
      } else if (path === '/api/bridge/request') {
        if (only('POST')) { const r = await bridgeRequest({ headers: req.headers, rawBody: await readBody(req) }, d); status = r.status; send(res, status, r.body); }
      } else if ((path === '/join' || path === '/join/done') && deps.joinPublic) {
        if (path === '/join/done') { if (only('GET')) html(res, status = 200, donePage()); }
        else if (req.method === 'GET') html(res, status = 200, joinForm({}, [], d.plans ? await d.plans() : undefined, d.live));
        else if (only('POST')) {
          const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
          const r = await joinPost(await readBody(req), ip, d); status = r.status;
          if (r.location) { res.writeHead(303, { location: r.location, 'cache-control': 'no-store' }); res.end(); } else html(res, status, r.html);
        }
      } else if (path === '/api/billing/my-invoices') { status = 501; send(res, 501, { error: 'not available: members read AvenueInvoices in SharePoint' }); }
      else { status = 404; send(res, 404, { error: 'not found' }); }
    } catch (e) {
      status = e.status === 413 ? 413 : 500; log(`error ${path}: ${e.message}`);
      if (status === 413) res.setHeader('connection', 'close');   // the rest of the body is dropped, the caller still gets the answer
      if (!res.headersSent) send(res, status, { error: status === 413 ? 'too large' : 'server error' });
    }
    log(`${req.method} ${path} ${status}`);
  };
}

/** Builds deps from the environment (systemd EnvironmentFile, mode 600). Missing Stripe key or bridge = those features answer "not configured". */
export function depsFromEnv(env, { fetchImpl: rawFetch = fetch } = {}) {
  const m = stripeMode(env);   // throws (host refuses to start) for a live key without STRIPE_LIVE_APPROVED=1 and a complete live configuration
  const fetchImpl = withTimeout(rawFetch), out = line => console.log(redact(line));
  const table = createSqliteTable(env.DB_PATH || './avenue-host.db');
  const bridgeEnv = bridgeFromEnv(env, fetchImpl);
  const allowedAccounts = (env.ALLOWED_ACCOUNTS || '').split(',').map(s => s.trim()).filter(Boolean);
  const store = createTableStore(table), nowSec = () => Math.floor(Date.now() / 1000);
  // Sensors are optional: on only when the Swift credentials AND all four sensor flow URLs are set (docs/ENVIRONMENT_PLAN.md).
  const swift = env.SWIFT_API_KEY && env.SWIFT_USER && env.SWIFT_PASSWORD && bridgeEnv.bridge && bridgeEnv.sensorsComplete
    ? createSwiftClient({ baseUrl: env.SWIFT_BASE_URL || undefined, apiKey: env.SWIFT_API_KEY, user: env.SWIFT_USER, password: env.SWIFT_PASSWORD, valueUnit: ['F', 'C'].includes(env.SWIFT_VALUE_UNIT) ? env.SWIFT_VALUE_UNIT : undefined, fetch: fetchImpl, nowSec }) : undefined;
  const sensors = swift && createSensorJob({ swift, bridge: bridgeEnv.bridge, store, nowSec, budget: Number(env.SWIFT_MONTHLY_BUDGET) || 100000, log: out });
  const switches = bridgeEnv.facilitiesConfigured ? createSwitchSource({ bridge: bridgeEnv.bridge, nowSec, log: out }) : undefined;   // staff switches on AvenueFacilities (switches.mjs); the env values below are only the fallback without it
  const couponOn = switches && (async () => { const s = await switches(); if (!s.ok) throw new Error('switches unreadable: nothing created'); return s.discountCouponOn; });   // DiscountCouponOn decides per call
  return {
    table, store, nowSec, version: env.HOST_VERSION || 'dev', sensors, lastSensorSyncAt: () => sensors?.status().lastSyncAt ?? null,
    webhookSecret: () => { if (!env.STRIPE_WEBHOOK_SECRET) throw new Error('webhook secret not configured'); return env.STRIPE_WEBHOOK_SECRET; },
    secretConfigured: () => !!env.STRIPE_WEBHOOK_SECRET, allowedAccounts,
    stripe: env.STRIPE_SECRET_KEY ? stripeFromEnv(env, fetchImpl, couponOn) : undefined,
    mode: m.mode, live: m.live, sendEmails: m.sendEmails, invoiceEmailsOk: m.invoiceEmailsOk, emailSettingsVerified: m.emailSettingsVerified, overageBilling: m.overageBilling,   // sendEmails/invoiceEmailsOk/overageBilling: env fallback only
    account: env.STRIPE_ACCOUNT || allowedAccounts[0],   // env fallback; a facility account the host created (facility.mjs, store) wins
    couponId: String(env.STRIPE_COUPON_ID || '').trim() || undefined,
    bridge: bridgeEnv.bridge, bridgeComplete: bridgeEnv.complete,
    plans: bridgeEnv.plansConfigured ? createPlanSource({ bridge: bridgeEnv.bridge, nowSec, log: out }) : undefined,   // [PROPOSED] AvenuePlans, fallback plans.mjs
    bridgeKey: env.BRIDGE_KEY || '', portalUrl: env.PORTAL_URL || '', publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),
    joinPublic: env.JOIN_PUBLIC === '1', applicationDays: Number(env.APPLICATION_DAYS || 14),
    switches,
    paymentsRequired: !(env.PAYMENTS_REQUIRED === '0' && m.mode === 'test')   // fallback only: a test key can switch payment off by env
  };
}

/** One sensor poll, gated by the staff switch SensorsOn (OFF or unreadable = no Swift call). Logs only when the switch changes. */
export async function sensorTick(deps, log = () => {}) {
  const s = await getSwitches(deps);
  const st = deps.state || (deps.state = {});
  if (st.sensorsOn !== !!s.sensorsOn) { st.sensorsOn = !!s.sensorsOn; log(s.sensorsOn ? 'sensors: SensorsOn is ON, polling' : `sensors: not polling (SensorsOn ${s.ok ? 'is OFF' : 'unreadable'})`); }
  if (!s.sensorsOn) return { skipped: 'switch' };
  return deps.sensors.run();
}

/** Start-up coupon check -> true = start, false = exit 78. See main(). */
export async function startupCouponCheck(deps, log = () => {}) {
  if (!deps.stripe) return true;
  try { await deps.stripe.checkCoupon(deps.account); if (deps.stripe.couponStatus().couponConfigured) log('coupon check ok: 100% off forever'); return true; }
  catch (e) {
    log(redact(`avenue host: ${e.message}`));
    if (!e.definitive) return true;
    const s = await getSwitches(deps).catch(() => ({ ok: false }));
    if (s.ok && !s.discountCouponOn) { log('coupon check failed but DiscountCouponOn is OFF: starting; anything chargeable is refused while the switch is ON and the coupon fails'); return true; }
    return false;
  }
}

/** Production entry: reads the environment, opens the database, listens. */
export function main(env = process.env) {
  const deps = depsFromEnv(env);
  deps.state ||= {};
  const out = line => console.log(redact(line));   // no key, signing secret, token or card-length digit run reaches the journal
  console.log(modeLine(stripeMode(env)));
  const server = http.createServer(createApp(deps, out));
  // [PROPOSED] STRIPE_COUPON_ID: the coupon is checked before the host listens (it is needed whenever DiscountCouponOn is, or is later turned, ON). Missing or not
  // 100% off forever = exit 78 (systemd does not restart), unless the staff switch DiscountCouponOn is readable and OFF: then the host starts and logs it, and the
  // per-call guard (stripeClient.mjs) plus the bridge refusal (switches.mjs couponRefusal) still refuse every chargeable object if the switch is turned ON.
  // An unreachable Stripe only logs and the host starts, for the same reason.
  const ready = startupCouponCheck(deps, console.log).then(go => { if (!go) process.exit(78); })
    .then(async () => console.log(switchesLine(await getSwitches(deps).catch(() => ({ ok: false })))));
  if (deps.sensors) {   // first poll 30 s after start, then every SWIFT_POLL_MINUTES (default 10); a failed poll is logged with its status/code only and retried next time
    const tick = () => sensorTick(deps, out).catch(e => console.log(redact(`sensor poll failed${/^(swift|bridge): [^\n]{1,160}$/.test(String(e?.message)) ? `: ${e.message}` : ''}`)));   // swift:/bridge: messages carry only a status and a Swift error code
    setTimeout(tick, 30000).unref(); setInterval(tick, (Number(env.SWIFT_POLL_MINUTES) || 10) * 60000).unref();
  } else console.log('sensors off (Swift credentials or the four sensor flow URLs are not set)');
  ready.then(() => server.listen(Number(env.PORT || 8080), env.HOST || '0.0.0.0', () => console.log(`avenue host listening on ${env.PORT || 8080}; accounts allowed: ${deps.allowedAccounts.length}; stripe ${deps.stripe ? 'on' : 'off'}; bridge ${deps.bridge ? 'on' : 'off'}; join ${deps.joinPublic ? 'on' : 'off'}`)));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (e) { console.error(redact(`avenue host not started: ${e.message}`)); process.exit(78); }   // 78 = configuration error; the systemd unit does not restart on it
}
