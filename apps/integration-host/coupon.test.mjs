// [PROPOSED] STRIPE_COUPON_ID: every chargeable object carries the 100%-off coupon; a coupon that is not 100% off forever creates nothing.
// The real Stripe client runs against an in-memory Stripe (fake fetch), so the coupon logic is tested where every caller goes through it.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createStripeClient } from './stripeClient.mjs';
import { bridgeRequest } from './bridge.mjs';
import { billOverage } from './events.mjs';
import { importMembers, parseCsv } from './import-members.mjs';
import { ensureCoupon } from './catalog.mjs';
import { createApp } from './server.mjs';
import { createTableStore, createMemoryTable } from './store.mjs';
import { modeLine, stripeMode } from './mode.mjs';

const NOW = 1_795_000_000, KEY = 'bridge-key-test', SK = 'sk_test_abc123';
const FULL = { id: 'avenue-staging-100', percent_off: 100, duration: 'forever', valid: true };

/** In-memory Stripe: coupons by id, every POST recorded as {path, body: URLSearchParams, account}. */
function fakeStripeApi(coupons = { 'avenue-staging-100': FULL }) {
  const posts = [], gets = [];
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = async (url, o) => {
    const u = new URL(url), path = u.pathname.replace('/v1', ''), account = o.headers['stripe-account'];
    assert.ok(!JSON.stringify({ url, b: o.body }).includes(SK));   // the key travels only in the header
    if (o.method === 'GET') {
      gets.push(path);
      const m = path.match(/^\/coupons\/(.+)$/);
      if (m) { const c = coupons[decodeURIComponent(m[1])]; return c ? res(200, c) : res(404, { error: { code: 'resource_missing', message: 'No such coupon' } }); }
      if (path === '/prices') return res(200, { data: u.searchParams.getAll('lookup_keys[0]').map(k => ({ id: `price_${k}`, lookup_key: k })) });
      return res(200, { data: [] });
    }
    const body = new URLSearchParams(o.body); posts.push({ path, body, account });
    if (path === '/coupons') { coupons[body.get('id')] = { id: body.get('id'), percent_off: Number(body.get('percent_off')), duration: body.get('duration'), valid: true }; return res(200, coupons[body.get('id')]); }
    return res(200, { id: `obj_${posts.length}`, url: 'https://checkout.stripe.com/c/pay/cs_test_1', hosted_invoice_url: 'https://invoice.stripe.com/x' });
  };
  return { fetch, posts, gets, coupons };
}
function fakeBridge(rows = {}) {
  const lists = { AvenueApplicants: [], AvenueMembers: [], AvenueHoursLedger: [], ...rows };
  return {
    lists,
    async upsert(list, keyField, key, fields) { const rs = lists[list] ||= []; const r = rs.find(x => x[keyField] === key); if (r) Object.assign(r, fields); else rs.push({ [keyField]: key, ...fields }); return { id: 1 }; },
    async query(list, filter) {
      const want = {};
      for (const [, f, v] of filter.matchAll(/(\w+) eq '((?:[^']|'')*)'/g)) (want[f] ||= []).push(v);
      return (lists[list] || []).filter(r => Object.entries(want).every(([f, vs]) => vs.includes(String(r[f]))));
    }
  };
}
const LEDGER = [{ EntryId: '1', MemberId: 'm@b.com', Period: '2026-10', Hours: 13.5, Reason: 'Used' }];
const mkDeps = (api, couponId) => ({
  stripe: createStripeClient({ secretKey: SK, fetch: api.fetch, couponId }), account: 'acct_ok', bridgeKey: KEY, nowSec: () => NOW,
  portalUrl: 'https://portal.example/p', publicBaseUrl: 'https://host.example', applicationDays: 14, store: createTableStore(createMemoryTable()),
  bridge: fakeBridge({ AvenueMembers: [{ MemberId: 'm@b.com', StripeCustomerId: 'cus_1', PlanId: 'emerging-10', PayMethod: 'Bank' }], AvenueHoursLedger: LEDGER })
});
const req = (body) => ({ headers: { 'x-avenue-bridge-key': KEY }, rawBody: JSON.stringify(body) });
const JOIN = { planId: 'emerging-10', businessName: 'Keith Plates', contactName: 'Keith', phone: '301 555 0100', teamSize: 2, collectionDay: 5, payMethod: 'Card' };

/** Runs every path that creates a chargeable Stripe object: Join checkout, EventInvoice (2 invoices + 2 items), overage item, import subscription. */
async function everySite(d) {
  const out = [];
  out.push((await bridgeRequest(req({ requestId: 'j1', kind: 'Join', author: 'new@biz.com', payload: JOIN }), d)).body.outcome);
  out.push((await bridgeRequest(req({ requestId: 'e1', kind: 'EventInvoice', author: 's@f.com', isStaff: true, payload: { memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2027-03-01', member: true } }), d)).body.outcome);
  await billOverage({ customer: 'cus_1' }, d).catch(e => out.push(e.message));
  await importMembers(parseCsv('email,businessName,planId,collectionDay,payMethod\nk@p.com,K P,legacy-launch,5,Bank\n'), { ...d, apply: true, log: () => {} }).catch(e => out.push(e.message));
  return out;
}
const CHARGEABLE = ['/checkout/sessions', '/invoices', '/invoiceitems', '/subscriptions'];

test('coupon set: every chargeable object carries it; checkout asks for no card; coupon checked once per account', async () => {
  const api = fakeStripeApi(), d = mkDeps(api, 'avenue-staging-100');
  const out = await everySite(d);
  assert.equal(out[0], 'Payment link ready'); assert.match(out[1], /^Event invoices created/);
  const made = api.posts.filter(p => CHARGEABLE.includes(p.path));
  assert.deepEqual([...new Set(made.map(p => p.path))].sort(), [...CHARGEABLE].sort());
  assert.equal(made.length, 1 + 2 + 2 + 1 + 1);   // checkout, 2 event invoices, 2 event items, 1 overage item, 1 subscription
  for (const p of made) { assert.equal(p.body.get('discounts[0][coupon]'), 'avenue-staging-100', p.path); assert.equal(p.account, 'acct_ok'); }
  const co = made.find(p => p.path === '/checkout/sessions').body;
  assert.equal(co.get('payment_method_collection'), 'if_required'); assert.equal(co.get('allow_promotion_codes'), null);
  assert.equal(api.gets.filter(g => g.startsWith('/coupons/')).length, 1);   // cached
  assert.deepEqual(d.stripe.couponStatus(), { couponConfigured: true, couponPercentOff: 100 });
  // allow_promotion_codes is dropped when the coupon is set (Stripe refuses both)
  await d.stripe.createCheckoutSession('acct_ok', { mode: 'subscription', allow_promotion_codes: true });
  assert.equal(api.posts.at(-1).body.get('allow_promotion_codes'), null);
});

test('coupon unset: nothing carries a discount, checkout unchanged, no coupon lookup', async () => {
  const api = fakeStripeApi(), d = mkDeps(api, undefined);
  await everySite(d);
  const made = api.posts.filter(p => CHARGEABLE.includes(p.path));
  assert.equal(made.length, 7);
  for (const p of made) assert.equal(p.body.get('discounts[0][coupon]'), null, p.path);
  assert.equal(made.find(p => p.path === '/checkout/sessions').body.get('payment_method_collection'), null);
  assert.equal(api.gets.filter(g => g.startsWith('/coupons/')).length, 0);
  assert.deepEqual(d.stripe.couponStatus(), { couponConfigured: false, couponPercentOff: null });
});

test('guard: a coupon that is not 100% off forever (or missing) creates no chargeable object anywhere', async () => {
  for (const bad of [{ ...FULL, percent_off: 50 }, { ...FULL, duration: 'once' }, { id: 'avenue-staging-100', amount_off: 1000, duration: 'forever', valid: true }, { ...FULL, valid: false }, { ...FULL, applies_to: { products: ['prod_x'] } }, null]) {
    const api = fakeStripeApi(bad ? { 'avenue-staging-100': bad } : {}), d = mkDeps(api, 'avenue-staging-100');
    const out = await everySite(d);
    assert.equal(api.posts.filter(p => CHARGEABLE.includes(p.path)).length, 0, JSON.stringify(bad));
    assert.match(out[0], /^Refused: the discount switch is ON but the discount coupon could not be confirmed/); assert.match(out[1], /^Refused: the discount switch/);   // clear refusal (env fallback: coupon configured = ON)
    assert.ok(out.slice(2).every(m => /coupon/.test(m)), out.join(' | '));
    const e = await d.stripe.checkCoupon('acct_ok').catch(x => x);
    assert.equal(e.definitive, true);   // the host start-up treats this as exit 78
    assert.ok(!e.message.includes(SK));
  }
  // an unreachable Stripe is not definitive (host still starts) but still creates nothing, and is not cached
  let up = false; const api = fakeStripeApi();
  const flaky = createStripeClient({ secretKey: SK, couponId: 'avenue-staging-100', fetch: async (u, o) => { if (!up) throw new Error('ECONNRESET'); return api.fetch(u, o); } });
  const e = await flaky.createInvoice('acct_ok', { customer: 'cus_1' }).catch(x => x);
  assert.match(e.message, /coupon check failed/); assert.notEqual(e.definitive, true); assert.equal(api.posts.length, 0);
  up = true; await flaky.createInvoice('acct_ok', { customer: 'cus_1' });
  assert.equal(api.posts[0].body.get('discounts[0][coupon]'), 'avenue-staging-100');
});

test('catalog coupon: dry run creates nothing; apply creates once; existing other terms are reported, never modified', async () => {
  const api = fakeStripeApi({}), s = createStripeClient({ secretKey: SK, fetch: api.fetch }), logs = [];
  assert.equal(await ensureCoupon(s, 'acct_ok', 'avenue-staging-100', false, l => logs.push(l)), 'missing');
  assert.equal(api.posts.length, 0);
  assert.equal(await ensureCoupon(s, 'acct_ok', 'avenue-staging-100', true, l => logs.push(l)), 'created');
  const c = api.posts[0];
  assert.equal(c.path, '/coupons'); assert.equal(c.account, 'acct_ok');
  assert.deepEqual(Object.fromEntries(c.body), { id: 'avenue-staging-100', percent_off: '100', duration: 'forever', name: 'Avenue staging 100% off' });
  assert.equal(await ensureCoupon(s, 'acct_ok', 'avenue-staging-100', true, l => logs.push(l)), 'exists');
  assert.equal(api.posts.length, 1);
  const other = fakeStripeApi({ 'avenue-staging-100': { ...FULL, percent_off: 20 } });
  assert.equal(await ensureCoupon(createStripeClient({ secretKey: SK, fetch: other.fetch }), 'acct_ok', 'avenue-staging-100', true, l => logs.push(l)), 'mismatch');
  assert.equal(other.posts.length, 0);
  assert.ok(logs.every(l => !l.includes(SK)));
});

test('health: stripeMode, couponConfigured, couponPercentOff; start-up line names the coupon, never a key', async () => {
  for (const couponId of [undefined, 'avenue-staging-100']) {
    const api = fakeStripeApi(), d = mkDeps(api, couponId);
    if (couponId) await d.stripe.checkCoupon('acct_ok');
    const server = http.createServer(createApp({ ...d, mode: 'test', secretConfigured: () => true, webhookSecret: () => 'whsec_x', allowedAccounts: ['acct_ok'], version: 't' }));
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try {
      const h = await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).json();
      assert.equal(h.stripeMode, 'test'); assert.equal(h.couponConfigured, !!couponId); assert.equal(h.couponPercentOff, couponId ? 100 : null);
      assert.ok(!JSON.stringify(h).includes(SK));
    } finally { server.close(); }
  }
  assert.match(modeLine(stripeMode({ STRIPE_SECRET_KEY: SK, STRIPE_COUPON_ID: 'avenue-staging-100' })), /100% coupon/);
  assert.doesNotMatch(modeLine(stripeMode({ STRIPE_SECRET_KEY: SK, STRIPE_COUPON_ID: 'avenue-staging-100' })), /sk_/);
});
