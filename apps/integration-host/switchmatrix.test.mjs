// New staff switches (docs/SWITCHES_CONTRACT.md): StripeEmailsOn, DiscountCouponOn, OverageBillingOn, SensorsOn. Reader (missing columns, 400 fallback),
// coupon matrix (switch x coupon configured x read failure), e-mail guard (test/live), overage, sensor poll, health, start-up. In-memory fakes only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { createSwitchSource, getSwitches, switchesLine, COUPON_REFUSED, RETRY } from './switches.mjs';
import { bridgeRequest } from './bridge.mjs';
import { processEvent } from './events.mjs';
import { createStripeClient } from './stripeClient.mjs';
import { createApp, sensorTick, startupCouponCheck } from './server.mjs';
import { createTableStore, createMemoryTable } from './store.mjs';

const NOW = 1_795_000_000, KEY = 'bridge-key-test', SK = 'sk_test_abc123', SECRET = 'whsec_test_x', COUPON = 'avenue-staging-100';
const FULL = { id: COUPON, percent_off: 100, duration: 'forever', valid: true };
const JOIN = { planId: 'emerging-10', businessName: 'Keith Plates', contactName: 'Keith', phone: '301 555 0100', teamSize: 2, collectionDay: 5, payMethod: 'Bank' };
const ALL = { PaymentsRequired: true, StripeBillingOn: true, StripeEmailsOn: false, DiscountCouponOn: false, OverageBillingOn: false, SensorsOn: false };

/** Switch source stub with every switch (list source). */
const sw = (over = {}) => async () => ({ ok: true, source: 'list', paymentsRequired: true, stripeBillingOn: true, stripeEmailsOn: false, discountCouponOn: false, overageBillingOn: false, sensorsOn: false, missing: [], readAt: 'x', ...over });
const swFail = async () => ({ ok: false, source: 'list', paymentsRequired: null, stripeBillingOn: null, stripeEmailsOn: null, discountCouponOn: null, overageBillingOn: null, sensorsOn: null, missing: [], readAt: null });

/** Stripe REST fake: coupons by id; every POST recorded with its account and body. */
function fakeApi(coupons = { [COUPON]: FULL }) {
  const posts = [], gets = [];
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = async (url, o) => {
    const u = new URL(url), path = u.pathname.replace('/v1', '');
    if (o.method === 'GET') {
      gets.push(path);
      const m = path.match(/^\/coupons\/(.+)$/);
      if (m) { const c = coupons[decodeURIComponent(m[1])]; return c ? res(200, c) : res(404, { error: { code: 'resource_missing' } }); }
      if (path === '/prices') return res(200, { data: u.searchParams.getAll('lookup_keys[0]').map(k => ({ id: `price_${k}`, lookup_key: k })) });
      return res(200, { data: [] });
    }
    posts.push({ path, body: new URLSearchParams(o.body), account: o.headers['stripe-account'] });
    return res(200, { id: `obj_${posts.length}`, url: 'https://checkout.stripe.com/c/pay/cs_test_1', hosted_invoice_url: 'https://invoice.stripe.com/x' });
  };
  return { fetch, posts, gets };
}
function fakeBridge(rows = {}) {
  const lists = { AvenueApplicants: [], AvenueMembers: [], AvenueHoursLedger: [], ...rows };
  return { lists, async upsert(list, kf, key, fields) { const rs = lists[list] ||= []; const r = rs.find(x => x[kf] === key); if (r) Object.assign(r, fields); else rs.push({ [kf]: key, ...fields }); return { id: 1 }; },
    async query(list, filter) { const want = {}; for (const [, f, v] of filter.matchAll(/(\w+) eq '((?:[^']|'')*)'/g)) (want[f] ||= []).push(v); return (lists[list] || []).filter(r => Object.entries(want).every(([f, vs]) => vs.includes(String(r[f])))); } };
}
/** Host deps wired like depsFromEnv: the Stripe client asks the switch source whether to attach the coupon. */
function mk({ switches, couponId, api = fakeApi(), ...over }) {
  const couponOn = async () => { const s = await switches(); if (!s.ok) throw new Error('switches unreadable'); return s.discountCouponOn; };
  return { api, switches, stripe: createStripeClient({ secretKey: SK, fetch: api.fetch, couponId, couponOn }), account: 'acct_ok', bridgeKey: KEY, nowSec: () => NOW,
    portalUrl: 'https://portal.example/p', publicBaseUrl: 'https://host.example', applicationDays: 14, store: createTableStore(createMemoryTable()), state: {}, allowedAccounts: ['acct_ok'],
    webhookSecret: () => SECRET, bridge: fakeBridge({ AvenueMembers: [{ MemberId: 'm@b.com', StripeCustomerId: 'cus_1', PlanId: 'emerging-10', PayMethod: 'Bank' }],
      AvenueHoursLedger: [{ EntryId: '1', MemberId: 'm@b.com', Period: '2026-10', Hours: 13.5, Reason: 'Used' }] }), ...over };
}
const req = (body) => ({ headers: { 'x-avenue-bridge-key': KEY }, rawBody: JSON.stringify(body) });
const join = (d) => bridgeRequest(req({ requestId: 'j1', kind: 'Join', author: 'new@biz.com', payload: JOIN }), d);
const event = (d) => bridgeRequest(req({ requestId: 'e1', kind: 'EventInvoice', author: 's@f.com', isStaff: true, payload: { memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2030-03-01' } }), d);
const CHARGEABLE = ['/checkout/sessions', '/invoices', '/invoiceitems', '/subscriptions'];
const charged = (api) => api.posts.filter(p => CHARGEABLE.includes(p.path));

// ---------- reader ----------
test('reader: all six columns read; values as Yes/No; a present column is not "missing"', async () => {
  const src = createSwitchSource({ bridge: { query: async () => [{ ...ALL, StripeEmailsOn: 'Yes', DiscountCouponOn: true, OverageBillingOn: 0, SensorsOn: 1 }] }, nowSec: () => NOW });
  const s = await src();
  assert.deepEqual([s.ok, s.stripeEmailsOn, s.discountCouponOn, s.overageBillingOn, s.sensorsOn, s.missing], [true, true, true, false, true, []]);
});
test('reader: columns not created yet (SharePoint 400 on $select) = money columns read alone, new switches OFF and listed as missing', async () => {
  const sels = [];
  const bridge = { query: async (l, f, sel) => { sels.push(sel.length); if (sel.length > 2) throw new Error('bridge: GET AvenueFacilities/items returned 400'); return [{ PaymentsRequired: true, StripeBillingOn: true }]; } };
  const s = await createSwitchSource({ bridge, nowSec: () => NOW })();
  assert.deepEqual(sels, [6, 2]);
  assert.deepEqual([s.ok, s.paymentsRequired, s.stripeBillingOn, s.stripeEmailsOn, s.discountCouponOn, s.overageBillingOn, s.sensorsOn], [true, true, true, false, false, false, false]);
  assert.deepEqual(s.missing, ['StripeEmailsOn', 'DiscountCouponOn', 'OverageBillingOn', 'SensorsOn']);
  const empty = await createSwitchSource({ bridge: { query: async () => [{ ...ALL, SensorsOn: null }] }, nowSec: () => NOW })();
  assert.deepEqual([empty.sensorsOn, empty.missing], [false, ['SensorsOn']], 'an empty value counts OFF');
});
test('reader: any other failure (5xx, network, no row) is unreadable: every switch null, no 2-column fallback', async () => {
  for (const err of ['bridge: GET AvenueFacilities/items returned 502', 'bridge: GET AvenueFacilities/items returned 0']) {
    let n = 0; const s = await createSwitchSource({ bridge: { query: async () => { n++; throw new Error(err); } }, nowSec: () => NOW })();
    assert.equal(n, 1); assert.equal(s.ok, false);
    for (const k of ['paymentsRequired', 'stripeBillingOn', 'stripeEmailsOn', 'discountCouponOn', 'overageBillingOn', 'sensorsOn']) assert.equal(s[k], null, k);
  }
  const s = await createSwitchSource({ bridge: { query: async (l, f, sel) => (sel.length > 2 ? Promise.reject(new Error('bridge: x returned 400')) : []) }, nowSec: () => NOW })();
  assert.equal(s.ok, false, 'fallback read without a row is still unreadable');
});
test('env fallback (no facilities flow): SEND_EMAILS, OVERAGE_BILLING and the configured coupon as before; sensors on', async () => {
  const stripe = createStripeClient({ secretKey: SK, fetch: fakeApi().fetch, couponId: COUPON });
  const s = await getSwitches({ sendEmails: true, overageBilling: false, stripe });
  assert.deepEqual([s.source, s.stripeEmailsOn, s.overageBillingOn, s.discountCouponOn, s.sensorsOn], ['env', true, false, true, true]);
  assert.equal((await getSwitches({})).discountCouponOn, false);
});

// ---------- coupon matrix: DiscountCouponOn x coupon configured x read failure ----------
for (const on of [true, false]) for (const configured of [true, false]) {
  test(`coupon: DiscountCouponOn ${on ? 'ON' : 'OFF'}, STRIPE_COUPON_ID ${configured ? 'set' : 'not set'}: Join and EventInvoice`, async () => {
    const d = mk({ switches: sw({ discountCouponOn: on }), couponId: configured ? COUPON : undefined });
    const j = (await join(d)).body.outcome, e = (await event(d)).body.outcome;
    if (on && !configured) {   // staff believe the discount is on: refuse, create nothing, never charge full price
      assert.equal(j, COUPON_REFUSED); assert.equal(e, COUPON_REFUSED); assert.deepEqual(charged(d.api), []); assert.deepEqual(d.bridge.lists.AvenueApplicants, []);
      return;
    }
    assert.equal(j, 'Payment link ready'); assert.match(e, /^Event invoices created/);
    const made = charged(d.api); assert.equal(made.length, 1 + 2 + 2);
    for (const p of made) assert.equal(p.body.get('discounts[0][coupon]'), on ? COUPON : null, p.path);
    const co = made.find(p => p.path === '/checkout/sessions').body;
    assert.equal(co.get('payment_method_collection'), on ? 'if_required' : null);   // OFF: plan price, card or bank asked as usual
    assert.equal(d.api.gets.some(g => g.startsWith('/coupons/')), on, 'the coupon is only looked up while the switch is ON');
  });
}
test('coupon: switch ON but the coupon fails the guard (not 100% forever, or missing on the account): clear refusal, nothing created', async () => {
  for (const coupons of [{ [COUPON]: { ...FULL, percent_off: 50 } }, { [COUPON]: { ...FULL, duration: 'once' } }, {}]) {
    const d = mk({ switches: sw({ discountCouponOn: true }), couponId: COUPON, api: fakeApi(coupons) });
    assert.equal((await join(d)).body.outcome, COUPON_REFUSED); assert.equal((await event(d)).body.outcome, COUPON_REFUSED);
    assert.deepEqual(charged(d.api), []);
  }
});
test('coupon: unreadable switches (coupon set or not): retry message, nothing created; the client itself also refuses', async () => {
  for (const couponId of [COUPON, undefined]) {
    const d = mk({ switches: swFail, couponId });
    assert.equal((await join(d)).body.outcome, RETRY); assert.match((await event(d)).body.outcome, /^Try again in a minute/);
    await assert.rejects(d.stripe.createInvoice('acct_ok', { customer: 'cus_1' }), /unreadable/);
    assert.deepEqual(d.api.posts, []);
  }
});
test('coupon: the switch is read per call (staff turn it OFF: next object has no coupon; back ON: coupon again)', async () => {
  let on = true; const d = mk({ switches: async () => sw({ discountCouponOn: on })(), couponId: COUPON });
  await d.stripe.createInvoice('acct_ok', { customer: 'cus_1' }); on = false; await d.stripe.createInvoice('acct_ok', { customer: 'cus_1' }); on = true; await d.stripe.createInvoice('acct_ok', { customer: 'cus_1' });
  assert.deepEqual(d.api.posts.map(p => p.body.get('discounts[0][coupon]')), [COUPON, null, COUPON]);
});
test('coupon: a client without a switch source keeps the old rule (configured = always attached)', async () => {
  const api = fakeApi(), c = createStripeClient({ secretKey: SK, fetch: api.fetch, couponId: COUPON });
  await c.createInvoice('acct_ok', { customer: 'cus_1' }); assert.equal(api.posts[0].body.get('discounts[0][coupon]'), COUPON);
});

// ---------- StripeEmailsOn ----------
test('StripeEmailsOn: test mode never blocks; live blocks a send_invoice EventInvoice while OFF unless STRIPE_EMAIL_SETTINGS_VERIFIED=1', async () => {
  const cases = [[false, false, false, true], [false, true, false, true], [true, true, false, true], [true, false, false, false], [true, false, true, true]];   // live, emailsOn, verified, allowed
  for (const [live, emails, verified, allowed] of cases) {
    const d = mk({ switches: sw({ stripeEmailsOn: emails }), live, mode: live ? 'live' : 'test', emailSettingsVerified: verified, invoiceEmailsOk: false });   // env value ignored with the list
    const o = (await event(d)).body.outcome;
    if (allowed) assert.match(o, /^Event invoices created/, JSON.stringify([live, emails, verified])); else { assert.match(o, /^Refused: customer e-mail is off/); assert.deepEqual(d.api.posts, []); }
  }
});

// ---------- OverageBillingOn ----------
const sign = (body) => `t=${NOW},v1=${createHmac('sha256', SECRET).update(`${NOW}.${body}`).digest('hex')}`;
const upcoming = (id) => JSON.stringify({ id, type: 'invoice.upcoming', account: 'acct_ok', livemode: false, created: NOW, data: { object: { customer: 'cus_1' } } });
const hook = (d, body) => processEvent({ rawBody: body, headers: { 'stripe-signature': sign(body) } }, d);
test('OverageBillingOn: ON = extra hours billed on the renewal invoice; OFF = ignored (recorded, not billed); unreadable = 500, Stripe retries', async () => {
  const on = mk({ switches: sw({ overageBillingOn: true }) });
  assert.deepEqual((await hook(on, upcoming('u1'))).body, { status: 'processed' });
  assert.deepEqual(charged(on.api).map(p => [p.path, p.account]), [['/invoiceitems', 'acct_ok']]);
  const off = mk({ switches: sw({ overageBillingOn: false, overageBilling: true }), overageBilling: true });   // env OVERAGE_BILLING is ignored with the list
  assert.deepEqual((await hook(off, upcoming('u2'))).body, { status: 'ignored' }); assert.deepEqual(off.api.posts, []);
  const bad = mk({ switches: swFail });
  assert.equal((await hook(bad, upcoming('u3'))).status, 500); assert.deepEqual(bad.api.posts, []);
});

// ---------- SensorsOn ----------
test('SensorsOn: ON polls, OFF or unreadable makes no Swift call; the change is logged once', async () => {
  let runs = 0; const logs = [], sensors = { run: async () => { runs++; return { ok: true }; } };
  let src = sw({ sensorsOn: true }); const d = { sensors, state: {}, switches: () => src() };
  await sensorTick(d, l => logs.push(l)); assert.equal(runs, 1);
  src = sw({ sensorsOn: false }); assert.deepEqual(await sensorTick(d, l => logs.push(l)), { skipped: 'switch' }); await sensorTick(d, l => logs.push(l)); assert.equal(runs, 1);
  src = swFail; await sensorTick(d, l => logs.push(l)); assert.equal(runs, 1);
  assert.deepEqual(logs, ['sensors: SensorsOn is ON, polling', 'sensors: not polling (SensorsOn is OFF)']);
  assert.equal(runs, 1);
  await sensorTick({ sensors, state: {} }); assert.equal(runs, 2, 'no facilities flow: sensors poll as before');
});

// ---------- health ----------
async function health(deps) {
  const server = http.createServer(createApp({ version: 't', secretConfigured: () => true, allowedAccounts: [], store: createTableStore(createMemoryTable()), nowSec: () => NOW, ...deps }));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try { return await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).json(); } finally { server.close(); }
}
const SW_KEYS = ['paymentsRequired', 'stripeBillingOn', 'stripeEmailsOn', 'discountCouponOn', 'overageBillingOn', 'sensorsOn'];
test('health: every switch as a boolean, source, read time and missing columns; unreadable = null everywhere; no secret', async () => {
  const a = await health({ switches: sw({ stripeEmailsOn: true, discountCouponOn: true, missing: ['SensorsOn'] }) });
  assert.deepEqual(SW_KEYS.map(k => a[k]), [true, true, true, true, false, false]);
  assert.deepEqual([a.switchesSource, a.switchesReadAt, a.switchesMissing, a.customerEmailsEnabled], ['list', 'x', ['SensorsOn'], true]);
  const b = await health({ switches: swFail });
  assert.deepEqual(SW_KEYS.map(k => b[k]), [null, null, null, null, null, null]); assert.deepEqual([b.switchesSource, b.switchesMissing], ['unreadable', null]);
  const c = await health({ stripe: createStripeClient({ secretKey: SK, fetch: fakeApi().fetch, couponId: COUPON }) });
  assert.deepEqual([c.switchesSource, c.discountCouponOn, c.sensorsOn], ['env', true, true]);
  assert.ok(!JSON.stringify(c).includes(SK));
});

// ---------- start-up ----------
test('start-up: coupon check kept; a failing coupon exits only while DiscountCouponOn is ON (or unknown); OFF starts', async () => {
  const bad = (switches) => ({ stripe: createStripeClient({ secretKey: SK, fetch: fakeApi({ [COUPON]: { ...FULL, percent_off: 20 } }).fetch, couponId: COUPON }), account: 'acct_ok', switches });
  assert.equal(await startupCouponCheck(bad(sw({ discountCouponOn: false }))), true);
  assert.equal(await startupCouponCheck(bad(sw({ discountCouponOn: true }))), false);
  assert.equal(await startupCouponCheck(bad(swFail)), false);
  assert.equal(await startupCouponCheck(bad(undefined)), false, 'no facilities flow: as before');
  const good = { stripe: createStripeClient({ secretKey: SK, fetch: fakeApi().fetch, couponId: COUPON }), account: 'acct_ok', switches: sw() };
  const logs = []; assert.equal(await startupCouponCheck(good, l => logs.push(l)), true); assert.deepEqual(logs, ['coupon check ok: 100% off forever']);
  const unreachable = { stripe: createStripeClient({ secretKey: SK, fetch: async () => { throw new Error('ECONNRESET'); }, couponId: COUPON }), account: 'acct_ok', switches: sw({ discountCouponOn: true }) };
  assert.equal(await startupCouponCheck(unreachable), true, 'unreachable Stripe: starts, per-call guard still refuses');
});
test('start-up line: effective switches by name, missing columns, unreadable stated', () => {
  assert.equal(switchesLine({ ok: true, source: 'list', paymentsRequired: true, stripeBillingOn: true, stripeEmailsOn: false, discountCouponOn: true, overageBillingOn: false, sensorsOn: false, missing: ['SensorsOn'] }),
    'switches (list): PaymentsRequired ON, StripeBillingOn ON, StripeEmailsOn off, DiscountCouponOn ON, OverageBillingOn off, SensorsOn off; columns missing (off): SensorsOn');
  assert.match(switchesLine({ ok: false }), /^switches \(UNREADABLE: money fail-closed, new switches off\): PaymentsRequired \?/);
});
