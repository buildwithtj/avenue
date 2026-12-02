// Self-service Stripe setup (docs/SWITCHES_CONTRACT.md "Self-service setup"): AccountLink creates and remembers the facility account, ConnectStatus,
// charges only on an account that can take them, account.updated, webhooks from the host-created account, health. In-memory fakes only: no real Stripe call.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { bridgeRequest } from './bridge.mjs';
import { processEvent } from './events.mjs';
import { createApp } from './server.mjs';
import { createStripeClient } from './stripeClient.mjs';
import { createTableStore, createMemoryTable } from './store.mjs';
import { FACILITY_KEY, NOT_SET_UP, statusNote } from './facility.mjs';

const NOW = 1_795_000_000, KEY = 'bridge-key-test', SECRET = 'whsec_test_x';
const JOIN = { planId: 'emerging-10', businessName: 'Keith Plates', contactName: 'Keith', phone: '301 555 0100', teamSize: 2, collectionDay: 5, payMethod: 'Bank' };
const sw = (over = {}) => async () => ({ ok: true, source: 'list', paymentsRequired: true, stripeBillingOn: true, stripeEmailsOn: false, discountCouponOn: false, overageBillingOn: false, sensorsOn: false, missing: [], readAt: 'x', ...over });

/** Method-level Stripe fake: accounts by id; records [method, account] for every call. */
function fakeStripe(accounts = {}) {
  const calls = [], rec = (name, fn) => async (...a) => { calls.push([name, a[0]]); return fn(...a); };
  return { calls, accounts,
    createAccount: rec('createAccount', (params, key) => { calls.at(-1).push(params, key); const id = `acct_new${Object.keys(accounts).length}`; accounts[id] = { id, charges_enabled: false, payouts_enabled: false, details_submitted: false, requirements: { currently_due: ['external_account'] } }; return accounts[id]; }),
    retrieveAccount: rec('retrieveAccount', (id) => accounts[id]),
    createAccountLink: rec('accountLink', (account, refresh, ret) => { calls.at(-1).push(refresh, ret); return { url: `https://connect.stripe.com/setup/${account}` }; }),
    pricesByLookupKeys: rec('prices', (_a, keys) => (accounts.__noPrices ? [] : keys.map(k => ({ id: `price_${k}`, lookup_key: k })))),
    createPrice: rec('createPrice', () => ({})), get: rec('get', () => ({ data: [] })), post: rec('post', () => ({ id: 'pmc_1' })),
    createCheckoutSession: rec('checkout', () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' })),
    customersByEmail: rec('customers', () => [{ id: 'cus_1' }]), createInvoice: rec('createInvoice', () => ({ id: 'in_1' })), createInvoiceItem: rec('invoiceItem', () => ({})),
    finalizeInvoice: rec('finalize', () => ({ id: 'in_1', hosted_invoice_url: 'https://invoice.stripe.com/x' })),
    couponStatus: () => ({ couponConfigured: false, couponPercentOff: null }), checkCoupon: async () => {} };
}
const mk = (over = {}) => ({ stripe: fakeStripe(), bridgeKey: KEY, nowSec: () => NOW, portalUrl: 'https://portal.example/staging', publicBaseUrl: 'https://host.example', applicationDays: 14,
  store: createTableStore(createMemoryTable()), state: {}, allowedAccounts: ['acct_env'], webhookSecret: () => SECRET, switches: sw(), log: () => {},
  bridge: { lists: {}, async upsert() { return { id: 1 }; }, async query() { return []; } }, ...over });
const req = (kind, payload = {}, isStaff = true) => ({ headers: { 'x-avenue-bridge-key': KEY }, rawBody: JSON.stringify({ requestId: `r-${kind}`, kind, author: 's@f.com', isStaff, payload }) });
const join = (d) => bridgeRequest({ headers: { 'x-avenue-bridge-key': KEY }, rawBody: JSON.stringify({ requestId: 'j1', kind: 'Join', author: 'new@biz.com', payload: JOIN }) }, d);
const sign = (body) => `t=${NOW},v1=${createHmac('sha256', SECRET).update(`${NOW}.${body}`).digest('hex')}`;
const hook = (d, obj) => { const body = JSON.stringify(obj); return processEvent({ rawBody: body, headers: { 'stripe-signature': sign(body) } }, d); };
const FIELDS = ['StripeAccountId', 'StripeDetailsSubmitted', 'StripeChargesEnabled', 'StripePayoutsEnabled', 'StripeStatusNote', 'StripeStatusAt'];

test('AccountLink, no account anywhere: creates one (platform call, full-dashboard controller), remembers it, returns the onboarding link + fields; second time reuses it', async () => {
  const d = mk({ account: undefined });
  const r = (await bridgeRequest(req('AccountLink'), d)).body;
  assert.equal(r.outcome, 'Stripe setup link ready'); assert.equal(r.link, 'https://connect.stripe.com/setup/acct_new0');
  assert.deepEqual(Object.keys(r).filter(k => k.startsWith('Stripe')), FIELDS);
  assert.deepEqual([r.StripeAccountId, r.StripeChargesEnabled, r.StripeDetailsSubmitted, r.StripePayoutsEnabled], ['acct_new0', false, false, false]);
  const [, , params, idem] = d.stripe.calls.find(c => c[0] === 'createAccount');
  assert.deepEqual(params.controller, { fees: { payer: 'account' }, losses: { payments: 'stripe' }, requirement_collection: 'stripe', stripe_dashboard: { type: 'full' } });
  assert.equal(idem, 'avenue-facility-account-flavors-hyattsville');
  assert.deepEqual(d.stripe.calls.find(c => c[0] === 'accountLink'), ['accountLink', 'acct_new0', d.portalUrl, d.portalUrl]);
  const stored = await d.store.get(FACILITY_KEY); assert.deepEqual([stored.accountId, stored.origin, stored.chargesEnabled], ['acct_new0', 'host', false]);
  await bridgeRequest(req('AccountLink'), d);
  assert.equal(d.stripe.calls.filter(c => c[0] === 'createAccount').length, 1, 'continue / update: no second account');
});
test('AccountLink with the env STRIPE_ACCOUNT (configured before, staging today; live always has one): no account is created, link for that account', async () => {
  for (const over of [{}, { live: true, mode: 'live' }]) {
    const d = mk({ account: 'acct_env', ...over });
    const r = (await bridgeRequest(req('AccountLink'), d)).body;
    assert.equal(r.link, 'https://connect.stripe.com/setup/acct_env'); assert.equal(d.stripe.calls.some(c => c[0] === 'createAccount'), false);
  }
});
test('AccountLink / ConnectStatus: staff only; AccountLink needs StripeBillingOn (OFF or unreadable = no Stripe call); no PORTAL_URL = refused', async () => {
  const d = mk({ account: undefined });
  for (const k of ['AccountLink', 'ConnectStatus']) assert.match((await bridgeRequest(req(k, {}, false), d)).body.outcome, /only Flavors staff/);
  assert.match((await bridgeRequest(req('AccountLink'), mk({ account: undefined, switches: sw({ stripeBillingOn: false }) }))).body.outcome, /switched off/);
  const none = mk({ account: undefined, portalUrl: '' }); assert.match((await bridgeRequest(req('AccountLink'), none)).body.outcome, /PORTAL_URL/); assert.deepEqual(none.stripe.calls, []);
  assert.deepEqual(d.stripe.calls, []);
});
test('ConnectStatus: not connected / details needed (plain words) / ready; status stored; fields for the row', async () => {
  const d = mk({ account: undefined });
  const n = (await bridgeRequest(req('ConnectStatus'), d)).body;
  assert.match(n.outcome, /^Stripe: not connected/); assert.equal(n.StripeAccountId, ''); assert.deepEqual(d.stripe.calls, []);
  await bridgeRequest(req('AccountLink'), d);
  d.stripe.accounts.acct_new0.requirements = { currently_due: ['external_account', 'company.tax_id', 'representative.dob.day', 'tos_acceptance.date', 'some.new_thing'] };
  const need = (await bridgeRequest(req('ConnectStatus'), d)).body;
  assert.equal(need.outcome, "Stripe: details needed. Stripe still needs: a bank account for payouts, the company tax ID (EIN), the representative's personal details, accept the Stripe terms, more details in Stripe.");
  assert.equal(need.StripeStatusNote, "Stripe still needs: a bank account for payouts, the company tax ID (EIN), the representative's personal details, accept the Stripe terms, more details in Stripe.");
  Object.assign(d.stripe.accounts.acct_new0, { charges_enabled: true, payouts_enabled: true, details_submitted: true, requirements: { currently_due: [] } });
  const ok = (await bridgeRequest(req('ConnectStatus'), d)).body;
  assert.match(ok.outcome, /^Stripe: ready/); assert.deepEqual([ok.StripeChargesEnabled, ok.StripePayoutsEnabled, ok.StripeDetailsSubmitted, ok.StripeStatusNote], [true, true, true, '']);
  assert.equal(ok.StripeStatusAt, new Date(NOW * 1000).toISOString());
  assert.equal((await d.store.get(FACILITY_KEY)).chargesEnabled, true);
});
test('ConnectStatus ready on a host-created account with billing ON: prices and payment settings are created on THAT account once; billing OFF creates nothing', async () => {
  const off = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), off);
  Object.assign(off.stripe.accounts.acct_new0, { charges_enabled: true, payouts_enabled: true });
  off.switches = sw({ stripeBillingOn: false }); off.stripe.accounts.__noPrices = true;
  await bridgeRequest(req('ConnectStatus'), off); assert.equal(off.stripe.calls.some(c => c[0] === 'createPrice'), false);
  const d = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), d);
  Object.assign(d.stripe.accounts.acct_new0, { charges_enabled: true, payouts_enabled: true }); d.stripe.accounts.__noPrices = true;
  await bridgeRequest(req('ConnectStatus'), d);
  const prices = d.stripe.calls.filter(c => c[0] === 'createPrice');
  assert.ok(prices.length > 10); assert.ok(prices.every(c => c[1] === 'acct_new0'));
  assert.ok(d.stripe.calls.some(c => c[0] === 'post' && c[1] === '/payment_method_configurations'));
  assert.equal((await d.store.get(FACILITY_KEY)).catalogReady, true);
  const before = d.stripe.calls.length; await bridgeRequest(req('ConnectStatus'), d);
  assert.equal(d.stripe.calls.slice(before).some(c => c[0] === 'createPrice'), false, 'once');
});
test('charges: host-created account not yet able to charge = Join and EventInvoice refused with the contract text, nothing created', async () => {
  const d = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), d);
  const before = d.stripe.calls.length;
  assert.equal((await join(d)).body.outcome, NOT_SET_UP);
  assert.equal((await bridgeRequest(req('EventInvoice', { memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2030-03-01' }), d)).body.outcome, NOT_SET_UP);
  assert.deepEqual(d.stripe.calls.slice(before), []);
  const none = mk({ account: undefined }); assert.equal((await join(none)).body.outcome, NOT_SET_UP, 'no account at all');
});
test('account.updated from the host-created account (not in ALLOWED_ACCOUNTS) is accepted and stored; then Join checks out ON that account', async () => {
  const d = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), d);
  const r = await hook(d, { id: 'evt_a', type: 'account.updated', account: 'acct_new0', livemode: false, created: NOW + 5, data: { object: { id: 'acct_new0', charges_enabled: true, payouts_enabled: false, details_submitted: true, requirements: { currently_due: ['external_account'] } } } });
  assert.deepEqual(r.body, { status: 'processed' });
  const rec = await d.store.get(FACILITY_KEY); assert.deepEqual([rec.chargesEnabled, rec.payoutsEnabled, rec.detailsSubmitted, rec.requirements], [true, false, true, ['external_account']]);
  assert.equal((await join(d)).body.outcome, 'Payment link ready');
  assert.deepEqual(d.stripe.calls.find(c => c[0] === 'checkout'), ['checkout', 'acct_new0']);
  assert.equal((await hook(d, { id: 'evt_x', type: 'account.updated', account: 'acct_stranger', livemode: false, created: NOW, data: { object: { id: 'acct_stranger' } } })).status, 400, 'any other account is still rejected');
});
test('env account fallback: keeps working as before (no status record), refused once Stripe says charges are off; webhooks from it accepted', async () => {
  const d = mk({ account: 'acct_env' });
  assert.equal((await join(d)).body.outcome, 'Payment link ready'); assert.deepEqual(d.stripe.calls.find(c => c[0] === 'checkout'), ['checkout', 'acct_env']);
  await hook(d, { id: 'evt_e', type: 'account.updated', account: 'acct_env', livemode: false, created: NOW, data: { object: { id: 'acct_env', charges_enabled: false } } });
  assert.equal((await join(d)).body.outcome, NOT_SET_UP);
  assert.equal((await d.store.get(FACILITY_KEY)).origin, 'env');
  const moved = mk({ account: 'acct_env2', store: d.store, allowedAccounts: ['acct_env2'] });   // STRIPE_ACCOUNT changed: the old env status is ignored
  assert.equal((await join(moved)).body.outcome, 'Payment link ready');
});
test('health: chargesEnabled, payoutsEnabled, detailsSubmitted and the account source; never the account id', async () => {
  const get = async (deps) => {
    const server = http.createServer(createApp({ version: 't', secretConfigured: () => true, ...deps }));
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try { return await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).json(); } finally { server.close(); }
  };
  const env = await get(mk({ account: 'acct_env' }));
  assert.deepEqual([env.stripeAccountSource, env.chargesEnabled, env.payoutsEnabled, env.detailsSubmitted], ['env', null, null, null]);
  const d = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), d);
  const h = await get(d);
  assert.deepEqual([h.stripeAccountSource, h.chargesEnabled, h.payoutsEnabled, h.detailsSubmitted], ['store', false, false, false]);
  assert.ok(!JSON.stringify(h).includes('acct_new0'));
  assert.equal((await get(mk({ account: undefined }))).stripeAccountSource, null);
});
test('stripe client: createAccount / retrieveAccount are platform calls (no Stripe-Account header), idempotent create', async () => {
  const sent = [], fetch = async (url, o) => { sent.push([o.method, url.replace('https://api.stripe.com/v1', ''), o.headers['stripe-account'], o.headers['idempotency-key']]); return { ok: true, status: 200, json: async () => ({ id: 'acct_1' }) }; };
  const c = createStripeClient({ secretKey: 'sk_test_abc123', fetch });
  await c.createAccount({ country: 'US' }, 'k1'); await c.retrieveAccount('acct_1');
  assert.deepEqual(sent, [['POST', '/accounts', undefined, 'k1'], ['GET', '/accounts/acct_1', undefined, undefined]]);
});
test('a host-created TEST account is never used once the host runs with a live key (env live account used instead)', async () => {
  const d = mk({ account: undefined }); await bridgeRequest(req('AccountLink'), d);
  const live = mk({ account: 'acct_live', store: d.store, live: true, mode: 'live' });
  await bridgeRequest(req('AccountLink'), live);
  assert.deepEqual(live.stripe.calls.find(c => c[0] === 'accountLink').slice(0, 2), ['accountLink', 'acct_live']);
  assert.equal(live.stripe.calls.some(c => c[0] === 'createAccount'), false);
});
test('statusNote: unknown keys in words, no raw API text; disabled with nothing due = under review', () => {
  assert.equal(statusNote(['x.y_z']), 'Stripe still needs: more details in Stripe.');
  assert.equal(statusNote([], 'under_review'), 'Stripe is reviewing the account.');
  assert.equal(statusNote([]), '');
});
