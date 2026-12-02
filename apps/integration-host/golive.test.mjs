// Live-readiness: mode switch, e-mail guard, livemode check, log redaction, legacy plans, backup, sensor status, and "no mail code anywhere".
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { stripeMode, modeLine, withTimeout, redact, stripeFromEnv } from './mode.mjs';
import { createStripeClient } from './stripeClient.mjs';
import { depsFromEnv, createApp } from './server.mjs';
import { createTableStore, createMemoryTable } from './store.mjs';
import { processEvent } from './events.mjs';
import { bridgeRequest } from './bridge.mjs';
import { joinForm } from './join.mjs';
import { resolvePlan, parseAmountCents, memberLookupKey, lookupKey, PLANS } from './plans.mjs';
import { wanted, fixedPrices, syncCatalog } from './catalog.mjs';
import { checkRow, importMembers, parseCsv } from './import-members.mjs';
import { backup } from './backup.mjs';
import { createSensorJob } from './sensorJob.mjs';
import { createSqliteTable } from './sqliteTable.mjs';

// Fake key shapes only (not real credentials).
const TEST_KEY = 'sk_test_abc123', LIVE_KEY = 'sk_live_abc123';
const LIVE_ENV = { STRIPE_SECRET_KEY: LIVE_KEY, STRIPE_LIVE_APPROVED: '1', STRIPE_WEBHOOK_SECRET: 'whsec_abc', ALLOWED_ACCOUNTS: 'acct_live', STRIPE_ACCOUNT: 'acct_live',
  BRIDGE_KEY: 'b', SP_BRIDGE_FACILITIES: 'https://flows.example/facilities', PUBLIC_BASE_URL: 'https://avenue.flavors-client.org', PORTAL_URL: 'https://portal.flavors-client.org/x', DB_PATH: ':memory:' };

// ---------- mode switch ----------
test('mode: no key = off, test key = test (e-mail off by default, overage on)', () => {
  assert.equal(stripeMode({}).mode, 'off');
  const t = stripeMode({ STRIPE_SECRET_KEY: TEST_KEY });
  assert.deepEqual([t.mode, t.live, t.sendEmails, t.overageBilling], ['test', false, false, true]);
  assert.throws(() => stripeMode({ STRIPE_SECRET_KEY: 'pk_live_nope' }), /not a Stripe test or live/);
});
test('mode: a live key without STRIPE_LIVE_APPROVED=1 refuses to start (and says why, without the key)', () => {
  for (const approved of [undefined, '', '0', 'true']) {
    const env = { ...LIVE_ENV, STRIPE_LIVE_APPROVED: approved };
    assert.throws(() => stripeMode(env), (e) => /STRIPE_LIVE_APPROVED=1 is not set/.test(e.message) && !e.message.includes(LIVE_KEY));
    assert.throws(() => depsFromEnv(env), /live Stripe mode refused/);
  }
});
test('mode: live needs the whole live config: webhook secret, accounts, https real domain (not sslip.io / IP), the staff-switch flow', () => {
  assert.equal(stripeMode(LIVE_ENV).mode, 'live');
  const bad = (over, re) => assert.throws(() => stripeMode({ ...LIVE_ENV, ...over }), re);
  bad({ STRIPE_WEBHOOK_SECRET: '' }, /STRIPE_WEBHOOK_SECRET/);
  bad({ ALLOWED_ACCOUNTS: '' }, /ALLOWED_ACCOUNTS/);
  bad({ STRIPE_ACCOUNT: 'acct_other' }, /STRIPE_ACCOUNT/);
  bad({ BRIDGE_KEY: '' }, /BRIDGE_KEY/);
  bad({ PUBLIC_BASE_URL: 'https://13-207-228-174.sslip.io' }, /PUBLIC_BASE_URL/);
  bad({ PUBLIC_BASE_URL: 'http://avenue.flavors-client.org' }, /PUBLIC_BASE_URL/);
  bad({ PUBLIC_BASE_URL: 'https://13.207.228.174' }, /PUBLIC_BASE_URL/);
  bad({ PORTAL_URL: '' }, /PORTAL_URL/);
  bad({ SP_BRIDGE_FACILITIES: '' }, /SP_BRIDGE_FACILITIES/);
  assert.equal(stripeMode({ ...LIVE_ENV, PAYMENTS_REQUIRED: '0' }).mode, 'live');   // the list switch is the source: the env value no longer rejects (and is ignored)
});
test('mode: approved live start: payments required by env fallback, e-mail off, overage off unless OVERAGE_BILLING=1, mode line has no key', () => {
  const d = depsFromEnv(LIVE_ENV);
  assert.deepEqual([d.mode, d.live, d.paymentsRequired, d.sendEmails, d.overageBilling, d.invoiceEmailsOk], ['live', true, true, false, false, false]);
  assert.equal(depsFromEnv({ ...LIVE_ENV, OVERAGE_BILLING: '1', SEND_EMAILS: '1' }).overageBilling, true);
  assert.equal(depsFromEnv({ ...LIVE_ENV, STRIPE_EMAIL_SETTINGS_VERIFIED: '1' }).invoiceEmailsOk, true);
  const line = modeLine(stripeMode(LIVE_ENV));
  assert.match(line, /mode=live/); assert.ok(!line.includes('sk_') && !line.includes('whsec'));
  assert.match(modeLine(stripeMode({ STRIPE_SECRET_KEY: TEST_KEY })), /^stripe mode=test; no coupon configured$/);
});
test('mode: PAYMENTS_REQUIRED=0 only works with a test key', () => {
  assert.equal(depsFromEnv({ STRIPE_SECRET_KEY: TEST_KEY, PAYMENTS_REQUIRED: '0', DB_PATH: ':memory:' }).paymentsRequired, false);
  assert.equal(depsFromEnv({ PAYMENTS_REQUIRED: '0', DB_PATH: ':memory:' }).paymentsRequired, true);
});
test('stripe client: live key only with allowLive from the mode switch; apiVersion header; errors redact keys and secrets', async () => {
  assert.throws(() => createStripeClient({ secretKey: LIVE_KEY, fetch: async () => {} }), /test-mode/);
  assert.throws(() => createStripeClient({ secretKey: LIVE_KEY, allowLive: 'yes', fetch: async () => {} }), /test-mode/);
  assert.throws(() => stripeFromEnv({ STRIPE_SECRET_KEY: LIVE_KEY }), /live Stripe mode refused/);
  let seen;
  const c = createStripeClient({ secretKey: LIVE_KEY, allowLive: true, apiVersion: '2099-01-01', fetch: async (u, o) => { seen = o; return { ok: false, status: 400, json: async () => ({ error: { code: 'x', message: 'bad sk_live_zzz9 and whsec_q1 for 4242 4242 4242 4242' } }) }; } });
  await assert.rejects(c.get('/prices'), (e) => !/sk_live_|whsec_|4242/.test(e.message) && /\[key\]/.test(e.message));
  assert.equal(seen.headers['stripe-version'], '2099-01-01');
});
test('redact: keys, signing secrets, bearer tokens and card-length digit runs', () => {
  const r = redact('k=sk_live_AbC1 rk_test_x9 whsec_ab12 Authorization: Bearer abc.def-1 card 4111111111111111 or 4111 1111 1111 1111 ok 12345');
  assert.ok(!/sk_live|rk_test|whsec_ab|abc\.def|4111/.test(r)); assert.match(r, /ok 12345/);
});
test('withTimeout: every outbound call gets an abort signal', async () => {
  let o; await withTimeout(async (u, x) => { o = x; })('https://x', { method: 'GET' });
  assert.ok(o.signal instanceof AbortSignal); assert.equal(o.method, 'GET');
});

// ---------- webhook: mode mismatch, overage switch ----------
const SECRET = 'whsec_test_x', NOW = 1_795_000_000;
const sign = (b) => `t=${NOW},v1=${createHmac('sha256', SECRET).update(`${NOW}.${b}`).digest('hex')}`;
const hook = (event, deps) => { const raw = JSON.stringify(event); return processEvent({ rawBody: raw, headers: { 'stripe-signature': sign(raw) } }, deps); };
const wd = (over = {}) => ({ store: createTableStore(createMemoryTable()), webhookSecret: () => SECRET, allowedAccounts: ['acct_ok'], nowSec: () => NOW, state: {}, ...over });

test('webhook: a test event is rejected in live mode and a live event in test mode; nothing is stored', async () => {
  const ev = (id, livemode) => ({ id, type: 'account.updated', created: NOW, account: 'acct_ok', ...(livemode === undefined ? {} : { livemode }), data: { object: { charges_enabled: true } } });
  const live = wd({ live: true }), test_ = wd({ live: false });
  assert.equal((await hook(ev('e1', false), live)).status, 400); assert.equal((await hook(ev('e2'), live)).status, 400);
  assert.equal((await hook(ev('e3', true), live)).status, 200);
  assert.equal((await hook(ev('e4', true), test_)).status, 400);
  assert.equal((await hook(ev('e5', false), test_)).status, 200); assert.equal((await hook(ev('e6'), test_)).status, 200);
  assert.equal(await live.store.has('e1'), false); assert.equal(await test_.store.has('e4'), false);
});
test('webhook: failed effect answers 500 (Stripe retries) and stays pending; the retry then succeeds once and a further delivery is a duplicate', async () => {
  let fail = true;
  const bridge = { async upsert() { if (fail) throw new Error('bridge: down'); return { id: 1 }; }, async query() { return []; } };
  const d = wd({ bridge });
  const e = { id: 'evt_cs', type: 'checkout.session.completed', created: NOW, account: 'acct_ok', data: { object: { client_reference_id: 'app-1', customer: 'cus_1', subscription: 'sub_1' } } };
  assert.equal((await hook(e, d)).status, 500); assert.equal((await d.store.get('evt_cs')).outcome, 'pending');
  fail = false; assert.deepEqual((await hook(e, d)).body, { status: 'processed' });
  assert.deepEqual((await hook(e, d)).body, { status: 'duplicate' });
});
test('webhook: overage is not billed when overageBilling is false (live default), still billed in test', async () => {
  const calls = [];
  const bridge = { async query(list) { return list === 'AvenueMembers' ? [{ MemberId: 'm@b.com', PlanId: 'emerging-10', PayMethod: 'Bank' }] : [{ EntryId: '1', Period: '2026-09', Hours: 20, Reason: 'Used' }]; }, async upsert() {} };
  const stripe = { createInvoiceItem: async (...a) => { calls.push(a); } };
  const up = (id) => ({ id, type: 'invoice.upcoming', created: NOW, account: 'acct_ok', data: { object: { customer: 'cus_1' } } });
  assert.deepEqual((await hook(up('u1'), wd({ bridge, stripe, account: 'acct_ok', overageBilling: false }))).body, { status: 'ignored' }); assert.equal(calls.length, 0);
  await hook(up('u2'), wd({ bridge, stripe, account: 'acct_ok' })); assert.equal(calls.length, 1);
});

// ---------- e-mail guard ----------
test('e-mail guard: EventInvoice (send_invoice) is refused while customer e-mail is off and the Stripe settings are unconfirmed; allowed otherwise', async () => {
  let created = 0;
  const stripe = { customersByEmail: async () => [{ id: 'cus_1' }], createInvoice: async () => { created++; return { id: 'in_1' }; }, createInvoiceItem: async () => ({}), finalizeInvoice: async (a, id) => ({ id, hosted_invoice_url: 'https://invoice.stripe.com/x' }) };
  const body = { requestId: 'r1', kind: 'EventInvoice', author: 's@f.com', isStaff: true, payload: { memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2030-03-01' } };
  const go = (over) => bridgeRequest({ headers: { 'x-avenue-bridge-key': 'k' }, rawBody: JSON.stringify(body) }, { bridgeKey: 'k', stripe, account: 'acct_ok', nowSec: () => NOW, ...over });
  assert.match((await go({ invoiceEmailsOk: false })).body.outcome, /^Refused: customer e-mail is off/); assert.equal(created, 0);
  assert.match((await go({ invoiceEmailsOk: true })).body.outcome, /Event invoices created/); assert.equal(created, 2);
});
test('e-mail guard: import-members --apply refuses when invoice e-mails are not confirmed off; dry run is fine', async () => {
  const rows = [{ email: 'a@b.com', businessName: 'B', planId: 'Legacy: Launch', collectionDay: '1', payMethod: 'Bank' }];
  await assert.rejects(importMembers(rows, { apply: true, invoiceEmailsOk: false, log: () => {} }), /e-mailed by Stripe/);
  assert.equal(await importMembers(rows, { apply: false, invoiceEmailsOk: false, log: () => {} }), 1);
});
test('join page: the "Test mode" note shows in test mode only', () => {
  assert.match(joinForm({}, [], PLANS, false), /Test mode: no real money moves/);
  assert.doesNotMatch(joinForm({}, [], PLANS, true), /Test mode/);
});
test('health: reports mode and e-mail switch, never a secret', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ status: 200, body: { value: [{ PaymentsRequired: true, StripeBillingOn: false }] } }) });   // the facilities flow, no network
  const d = depsFromEnv({ ...LIVE_ENV, SEND_EMAILS: '0' }, { fetchImpl: fake });
  const server = http.createServer(createApp(d));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const j = await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).json();
    assert.deepEqual([j.stripeMode, j.customerEmailsEnabled, j.paymentsRequired, j.stripeBillingOn, j.switchesSource, j.webhookErrors], ['live', false, true, false, 'list', 0]);
    assert.match(j.switchesReadAt, /^\d{4}-/);
    assert.ok(!JSON.stringify(j).includes('whsec_abc') && !JSON.stringify(j).includes(LIVE_KEY));
  } finally { server.close(); }
});

// ---------- legacy plans ----------
test('legacy: every member-sheet label resolves to its plan; unknown labels do not', () => {
  const ok = { 'Legacy: Launch': 'legacy-launch', 'Legacy: Emerging-10A': 'legacy: emerging-10a', 'Legacy: Emerging-10E': 'legacy: emerging-10e', 'Legacy- Mobile Kitchen- 10A': 'legacy-mobile kitchen -10a',
    'Legacy- Mobile Kitchen- 10D': 'legacy-mobile kitchen -10d', 'Legacy-Mobile Kitchen -10B': 'legacy-mobile kitchen -10b', 'Emerging-10': 'emerging-10', 'Emerging-20': 'emerging-20', ' emerging-20 ': 'emerging-20' };
  for (const [label, id] of Object.entries(ok)) assert.equal(resolvePlan(label)?.planId, id, label);
  for (const bad of ['Legacy: Emerging-10F', 'Emerging-30', '', undefined, 'Legacy']) assert.equal(resolvePlan(bad), undefined, String(bad));
  assert.equal(new Set(PLANS.map(p => resolvePlan(p.name).planId)).size, PLANS.length, 'no two plan names collapse into one');
});
test('legacy: amounts parse; a differing amount gets a fixed-amount price, the list amount keeps the standard key', () => {
  assert.deepEqual(['$742', '742.50', '1,200', '', 'abc', '0', '-5'].map(parseAmountCents), [74200, 74250, 120000, undefined, NaN, NaN, NaN]);
  assert.equal(memberLookupKey('Legacy: Emerging-10A', 'Card', 74200), 'avenue-legacy-emerging-10a-bank');
  assert.equal(memberLookupKey('legacy: emerging-10a', 'Bank', 70000), 'avenue-legacy-emerging-10a-fixed-70000');
  assert.equal(memberLookupKey('emerging-10', 'Card', 80000), lookupKey('emerging-10', 'Card'));
  assert.equal(memberLookupKey('emerging-10', 'Card', 77500), 'avenue-emerging-10-fixed-77500');
  assert.equal(memberLookupKey('emerging-20', 'Bank'), 'avenue-emerging-20-bank');
});
test('legacy: catalogue adds one fixed price per plan and amount from the members CSV, none by default, and never calls Stripe in a dry run', async () => {
  assert.equal(wanted().length, 26);
  const rows = parseCsv('email,businessName,planId,collectionDay,payMethod,amount\na@x.com,A,Legacy: Launch,1,Bank,424\nb@x.com,B,Emerging-10,2,Bank,775\nc@x.com,C,Emerging-10,3,Card,775\nd@x.com,D,Legacy: Emerging-10A,4,Bank,700\ne@x.com,E,Nope,5,Bank,5');
  const fx = fixedPrices(rows);
  assert.deepEqual(fx.map(f => [f.lookup_key, f.unit_amount]), [['avenue-emerging-10-fixed-77500', 77500], ['avenue-legacy-emerging-10a-fixed-70000', 70000]]);
  assert.equal(wanted(rows).length, 28);
  const calls = [], stripe = { pricesByLookupKeys: async (a, keys) => { calls.push('get'); return []; }, createPrice: async () => { calls.push('create'); } };
  await syncCatalog(stripe, 'acct', false, () => {}, rows); assert.ok(!calls.includes('create'));
});
test('legacy: import checks the label and the amount; a bad amount is a bad row; the fixed key is used', async () => {
  assert.deepEqual(checkRow({ email: 'a@b.com', businessName: 'B', planId: 'Legacy- Mobile Kitchen- 10A', collectionDay: '3', payMethod: 'Bank', amount: '$545' }).errors, []);
  assert.deepEqual(checkRow({ email: 'a@b.com', businessName: 'B', planId: 'Emerging-20', collectionDay: '3', payMethod: 'Bank', amount: 'x' }).errors, ['amount']);
  const asked = [], stripe = { pricesByLookupKeys: async (a, k) => { asked.push(k[0]); return [{ id: 'price_1' }]; }, customersByEmail: async () => [{ id: 'cus_1' }], createSubscription: async () => ({ id: 'sub_1' }) };
  const up = []; const bridge = { upsert: async (...a) => up.push(a) };
  await importMembers([{ email: 'a@b.com', businessName: 'B', planId: 'Legacy- Mobile Kitchen- 10A', collectionDay: '3', payMethod: 'Bank', amount: '545' }], { stripe, bridge, account: 'acct', apply: true, log: () => {} });
  assert.deepEqual(asked, ['avenue-legacy-mobile-kitchen-10a-fixed-54500']); assert.equal(up[0][3].PlanId, 'legacy-mobile kitchen -10a');
});
test('legacy: closed plans are still refused on the public/portal join', async () => {
  const { validateJoin } = await import('./bridge.mjs');
  assert.ok(validateJoin({ planId: 'legacy-launch', businessName: 'Biz', contactName: 'Pat', collectionDay: 3, payMethod: 'Bank' }).errors.some(e => /current membership plan/.test(e)));
});

// ---------- backup ----------
test('backup: consistent snapshot, mode 600, keeps only the newest copies', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'avenue-bk-')), db = join(dir, 'host.db');
  const t = createSqliteTable(db); await t.upsert('k', { n: 7 }); t.close();
  for (let i = 0; i < 4; i++) backup(db, join(dir, 'bk'), { keep: 2, now: new Date(Date.UTC(2026, 10, 1 + i)) });
  const files = readdirSync(join(dir, 'bk')).sort();
  assert.deepEqual(files, ['host-2026-11-03T00-00-00-000Z.db', 'host-2026-11-04T00-00-00-000Z.db']);
  const copy = createSqliteTable(join(dir, 'bk', files[1])); assert.equal((await copy.get('k')).n, 7); copy.close();
});

// ---------- sensors: stale / offline is reported, never mailed ----------
test('sensors: Swift answers with a months-old reading: every unit is Offline, health-style status says so, one log line, no mail path', async () => {
  const T0 = Date.UTC(2026, 10, 29, 10, 0, 0) / 1000, old = T0 - 120 * 86400, logs = [];
  const rows = [{ SensorId: 'AAA111', UnitName: 'F1', MinF: 36, MaxF: 40 }, { SensorId: 'BBB222', UnitName: 'F2', MinF: 36, MaxF: 40 }];
  const lists = { AvenueSensorLatest: [] };
  const bridge = { query: async (n) => (n === 'AvenueSensors' ? rows : []), upsert: async (n, k, v, f) => { (lists[n] ||= []).push(f); return { id: 1 }; } };
  const swift = { callCount: () => 1, treemap: async (w) => ({ readings: w.map(c => ({ sensorId: c, atSec: old, value: 38, unit: 'F' })), unmatched: [], ids: {} }), series: async () => [] };
  const job = createSensorJob({ swift, bridge, store: createTableStore(createMemoryTable()), nowSec: () => T0, log: l => logs.push(l) });
  await job.run(); await job.run();
  const s = job.status();
  assert.deepEqual([s.reporting, s.offline, s.stale, s.newestReadingAt], [0, 2, 0, new Date(old * 1000).toISOString()]);
  assert.ok(lists.AvenueSensorLatest.every(r => r.State === 'Offline' && r.ReadAt === new Date(old * 1000).toISOString()));
  assert.equal(logs.filter(l => /0 reporting, 0 stale, 2 offline of 2/.test(l)).length, 1, 'logged once, not every poll');
  assert.equal(lists.AvenueTempExcursions, undefined, 'an old reading opens no excursion');
});
test('sensors: a failed poll is visible in status (code only) and cleared by the next good poll', async () => {
  let fail = true;
  const bridge = { query: async () => [{ SensorId: 'AAA111', MinF: 36, MaxF: 40 }], upsert: async () => ({ id: 1 }) };
  const swift = { callCount: () => 1, treemap: async () => { if (fail) throw new Error('swift: treemap returned 500'); return { readings: [], unmatched: ['AAA111'], ids: {} }; }, series: async () => [] };
  const job = createSensorJob({ swift, bridge, store: createTableStore(createMemoryTable()), nowSec: () => 1_800_000_000 });
  await assert.rejects(job.run(), /swift: treemap returned 500/); assert.equal(job.status().lastError, 'swift: treemap returned 500');
  fail = false; await job.run(); assert.equal(job.status().lastError, null);
});

// ---------- no e-mail code in the host or the cores ----------
test('no mail: no SMTP, mail library, mail API, raw socket or send-mail call anywhere in the host, billing-core or sensors-core', () => {
  const MAIL = /nodemailer|smtp|sendmail|sendgrid|mailgun|postmark|\bses\b|sendEmail\s*\(|send_email\s*\(|SendMail|node:net|node:tls|mailto:|\/sendMail|graph\.microsoft\.com\/[^'"`]*sendMail/i;
  const files = ['.', '../billing-core', '../sensors-core'].flatMap(d => readdirSync(new URL(d + '/', import.meta.url)).filter(f => f.endsWith('.mjs') && !f.endsWith('.test.mjs')).map(f => new URL(`${d}/${f}`, import.meta.url)));
  assert.ok(files.length > 20);
  for (const f of files) { const bad = readFileSync(f, 'utf8').split('\n').filter(l => MAIL.test(l.replace(/SEND_EMAILS/g, '')) && !/^\s*\/\//.test(l)); assert.deepEqual(bad, [], `${f.pathname}`); }
});
