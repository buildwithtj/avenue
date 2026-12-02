// Staff switches (PaymentsRequired, StripeBillingOn on AvenueFacilities): reader, join matrix, Stripe-creating requests, webhooks, member reset, health, CLI gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { createSwitchSource, getSwitches, requireBillingOn } from './switches.mjs';
import { bridgeRequest, startJoin, bridgeFromEnv } from './bridge.mjs';
import { joinPost } from './join.mjs';
import { processEvent } from './events.mjs';
import { createStripeClient } from './stripeClient.mjs';
import { createApp, depsFromEnv } from './server.mjs';
import { createTableStore, createMemoryTable } from './store.mjs';

const NOW = 1_795_000_000, KEY = 'bridge-key-test', SECRET = 'whsec_test_x';
const JOIN = { planId: 'emerging-10', businessName: 'Keith Plates', contactName: 'Keith', phone: '301 555 0100', teamSize: 2, collectionDay: 5, payMethod: 'Bank' };

/** Switch source stub: a fixed answer, counts calls. */
const sw = (paymentsRequired, stripeBillingOn) => async () => ({ ok: true, source: 'list', paymentsRequired, stripeBillingOn, readAt: 'x' });
const swFail = async () => ({ ok: false, source: 'list', paymentsRequired: null, stripeBillingOn: null, readAt: null });

function fakeBridge(rows = {}) {
  const lists = { AvenueApplicants: [], AvenueMembers: [], AvenueInvoices: [], AvenueHoursLedger: [], ...rows }, upserts = [];
  return { lists, upserts,
    async upsert(list, keyField, key, fields) { upserts.push([list, key, fields]); const rs = lists[list] ||= []; const r = rs.find(x => x[keyField] === key); if (r) Object.assign(r, fields); else rs.push({ [keyField]: key, ...fields }); return { id: 1 }; },
    async query(list, filter) { const want = {}; for (const [, f, v] of filter.matchAll(/(\w+) eq '((?:[^']|'')*)'/g)) (want[f] ||= []).push(v.replace(/''/g, "'")); return (lists[list] || []).filter(r => Object.entries(want).every(([f, vs]) => vs.includes(String(r[f])))); } };
}
function fakeStripe(extra = {}) {
  const calls = [], rec = (name, ret) => async (...a) => { calls.push(name); return typeof ret === 'function' ? ret(...a) : ret; };
  return { calls,
    pricesByLookupKeys: rec('prices', (_a, keys) => keys.map(k => ({ id: `price_${k}`, lookup_key: k }))), get: rec('get', { data: [] }),
    createCheckoutSession: rec('checkout', { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), createPortalSession: rec('portal', { url: 'https://billing.stripe.com/x' }),
    customersByEmail: rec('customers', []), createCustomer: rec('createCustomer', { id: 'cus_new' }), createAccountLink: rec('accountLink', { url: 'https://connect.stripe.com/x' }),
    createInvoice: rec('createInvoice', { id: 'in_1' }), createInvoiceItem: rec('invoiceItem', {}), finalizeInvoice: rec('finalize', { id: 'in_1', hosted_invoice_url: 'https://invoice.stripe.com/x' }),
    cancelAtPeriodEnd: rec('cancel', {}), subscriptionsByCustomer: rec('subs', []), cancelSubscriptionNow: rec('cancelNow', {}), deleteCustomer: rec('deleteCustomer', {}), ...extra };
}
const mk = (over = {}) => ({ bridge: fakeBridge(), stripe: fakeStripe(), account: 'acct_ok', bridgeKey: KEY, nowSec: () => NOW, portalUrl: 'https://portal.example/p', publicBaseUrl: 'https://host.example',
  applicationDays: 14, store: createTableStore(createMemoryTable()), webhookSecret: () => SECRET, allowedAccounts: ['acct_ok'], state: {}, ...over });
const req = (body) => ({ headers: { 'x-avenue-bridge-key': KEY }, rawBody: JSON.stringify(body) });

// ---------- reader ----------
test('switches: reads both values, caches 60 s, refreshes after, absent columns are No', async () => {
  let t = NOW, n = 0, row = { PaymentsRequired: true, StripeBillingOn: 1 };
  const bridge = { query: async (list, filter, sel) => { n++; assert.equal(list, 'AvenueFacilities'); assert.match(filter, /flavors-hyattsville/); assert.deepEqual(sel, ['PaymentsRequired', 'StripeBillingOn', 'StripeEmailsOn', 'DiscountCouponOn', 'OverageBillingOn', 'SensorsOn']); return [row]; } };
  const src = createSwitchSource({ bridge, nowSec: () => t });
  assert.deepEqual(await src(), { ok: true, source: 'list', paymentsRequired: true, stripeBillingOn: true, stripeEmailsOn: false, discountCouponOn: false, overageBillingOn: false, sensorsOn: false,
    missing: ['StripeEmailsOn', 'DiscountCouponOn', 'OverageBillingOn', 'SensorsOn'], readAt: new Date(NOW * 1000).toISOString() });
  row = { PaymentsRequired: false }; t += 59; assert.equal((await src()).paymentsRequired, true); assert.equal(n, 1);   // cached
  t += 2; const s = await src(); assert.deepEqual([s.paymentsRequired, s.stripeBillingOn, n], [false, false, 2]);
});
test('switches: a failed read is ok:false (never a stale or default value), retried after 5 s, readAt keeps the last good read', async () => {
  let t = NOW, mode = 'ok', n = 0;
  const bridge = { query: async () => { n++; if (mode === 'throw') throw new Error('bridge: down'); return mode === 'empty' ? [] : [{ PaymentsRequired: true, StripeBillingOn: true }]; } };
  const logs = [], src = createSwitchSource({ bridge, nowSec: () => t, log: l => logs.push(l) });
  const good = await src(); assert.equal(good.ok, true);
  mode = 'throw'; t += 61; const bad = await src();
  assert.deepEqual([bad.ok, bad.paymentsRequired, bad.stripeBillingOn, bad.readAt], [false, null, null, good.readAt]);
  t += 3; await src(); assert.equal(n, 2, 'failure cached for a few seconds only');
  t += 3; mode = 'empty'; assert.equal((await src()).ok, false, 'missing facility row fails closed');
  t += 6; mode = 'ok'; assert.equal((await src()).ok, true);
  assert.ok(logs.length >= 2 && logs.every(l => !/https?:/.test(l)));
});
test('switches: env fallback (list flow not configured): PAYMENTS_REQUIRED value, billing on', async () => {
  assert.deepEqual(await getSwitches({ paymentsRequired: false }), { ok: true, source: 'env', paymentsRequired: false, stripeBillingOn: true, stripeEmailsOn: false, discountCouponOn: false, overageBillingOn: true, sensorsOn: true, missing: [], readAt: null });
  assert.equal((await getSwitches({})).paymentsRequired, true);
  assert.equal((await getSwitches({ switches: swFail, paymentsRequired: false })).ok, false, 'the list wins over the env value');
});

// ---------- join matrix: payments x billing x mode x read failure ----------
for (const live of [false, true]) for (const pay of [true, false]) for (const billing of [true, false]) {
  test(`join: PaymentsRequired ${pay ? 'ON' : 'OFF'}, StripeBillingOn ${billing ? 'ON' : 'OFF'}, ${live ? 'live' : 'test'} mode`, async () => {
    const d = mk({ live, mode: live ? 'live' : 'test', switches: sw(pay, billing) });
    const r = await bridgeRequest(req({ requestId: 'r1', kind: 'Join', author: 'T@Biz.com', payload: JOIN }), d);
    if (!pay) {   // payment not required: Onboarding, nothing in Stripe, whatever the mode and the billing switch
      assert.match(r.body.outcome, /Payment not required/); assert.deepEqual(d.stripe.calls, []);
      assert.deepEqual([d.bridge.lists.AvenueApplicants[0].Stage, d.bridge.lists.AvenueApplicants[0].Note, d.bridge.lists.AvenueMembers[0].Status], ['Onboarding', 'Payment not required', 'Onboarding']);
    } else if (billing) {
      assert.equal(r.body.outcome, 'Payment link ready'); assert.ok(d.stripe.calls.includes('checkout')); assert.equal(d.bridge.lists.AvenueApplicants[0].Stage, 'PaymentPending');
    } else {   // payment required but billing off: refuse, create nothing anywhere
      assert.match(r.body.outcome, /billing is switched off/); assert.deepEqual(d.stripe.calls, []); assert.deepEqual(d.bridge.upserts, []);
    }
  });
}
test('join: unreadable switches (test and live): retry message, no Stripe call, nothing written; public page answers 503', async () => {
  for (const live of [false, true]) {
    const d = mk({ live, switches: swFail });
    const r = await bridgeRequest(req({ requestId: 'r1', kind: 'Join', author: 't@biz.com', payload: JOIN }), d);
    assert.match(r.body.outcome, /^Try again in a minute/); assert.deepEqual(d.stripe.calls, []); assert.deepEqual(d.bridge.upserts, []);
    const p = await joinPost(new URLSearchParams({ ...JOIN, email: 't@biz.com' }).toString(), '1.1.1.1', { ...d, allow: () => true });
    assert.equal(p.status, 503); assert.deepEqual(d.stripe.calls, []);
  }
  const d = mk({ switches: swFail }); assert.equal((await startJoin({ email: 'a@b.com', input: JOIN, source: 'Portal' }, d)).retry, true);
});
test('join: a bad request is still refused with the switch ON or OFF', async () => {
  for (const p of [true, false]) { const r = await startJoin({ email: 'a@b.com', input: { ...JOIN, planId: 'zzz' }, source: 'Portal' }, mk({ switches: sw(p, true) })); assert.match(r.outcome, /^Refused/); }
});
// Portal contract (MEMBER_MODULES_29NOV.md D): with the switch OFF the portal sends no collectionDay / payMethod and adds paymentsRequired:false.
const { collectionDay: _c, payMethod: _m, ...NOPAY } = JOIN;
test('join OFF: payload without collectionDay/payMethod is accepted; rows get CollectionDay and PayMethod empty; Outcome is the exact string, no link', async () => {
  const d = mk({ switches: sw(false, false) });
  const r = await bridgeRequest(req({ requestId: 'r1', kind: 'Join', author: 'a@biz.com', payload: JSON.stringify({ ...NOPAY, paymentsRequired: false }) }), d);
  assert.deepEqual(r.body, { outcome: 'Payment not required: nothing was charged. Refresh this page to open your account.' });
  const [a] = d.bridge.lists.AvenueApplicants, [m] = d.bridge.lists.AvenueMembers;
  assert.deepEqual([a.Stage, a.CollectionDay, a.PayMethod, m.Status, m.CollectionDay, m.PayMethod, m.PaymentStatus], ['Onboarding', undefined, undefined, 'Onboarding', undefined, undefined, 'Current']);
  assert.deepEqual(d.stripe.calls, []);
});
test('join OFF: payment fields a client does send are dropped, not stored', async () => {
  const d = mk({ switches: sw(false, true) });
  await bridgeRequest(req({ requestId: 'r1', kind: 'Join', author: 'a@biz.com', payload: JOIN }), d);
  assert.deepEqual([d.bridge.lists.AvenueApplicants[0].CollectionDay, d.bridge.lists.AvenueMembers[0].PayMethod], [undefined, undefined]);
});
test('join ON: a client-sent paymentsRequired:false is ignored; missing payment fields are refused with a clear message, nothing written or charged', async () => {
  const d = mk({ switches: sw(true, true) });
  const r = await bridgeRequest(req({ requestId: 'r1', kind: 'Join', author: 'a@biz.com', payload: JSON.stringify({ ...NOPAY, paymentsRequired: false }) }), d);
  assert.equal(r.body.outcome, 'Refused: Payment day must be the 1st to the 15th. Choose bank account or card.');
  assert.deepEqual(d.stripe.calls, []); assert.deepEqual(d.bridge.upserts, []);
  const ok = await bridgeRequest(req({ requestId: 'r2', kind: 'Join', author: 'a@biz.com', payload: JSON.stringify({ ...JOIN, paymentsRequired: false }) }), d);
  assert.equal(ok.body.outcome, 'Payment link ready'); assert.equal(d.bridge.lists.AvenueApplicants[0].Stage, 'PaymentPending');   // the flag did not skip payment
});

// ---------- the other Stripe-creating requests ----------
const STAFF = { author: 's@f.com', isStaff: true };
const STRIPE_REQS = { PaymentPortal: {}, AccountLink: {}, EventInvoice: { memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2030-03-01' }, CancelSubscription: { memberEmail: 'm@b.com' } };
test('requests that touch Stripe: billing OFF or unreadable = no Stripe call at all; ON = they run', async () => {
  for (const [kind, payload] of Object.entries(STRIPE_REQS)) {
    for (const [switches, re] of [[sw(true, false), /switched off/], [swFail, /^Try again in a minute/]]) {
      const d = mk({ switches, invoiceEmailsOk: true, bridge: fakeBridge({ AvenueMembers: [{ MemberId: 'm@b.com', StripeCustomerId: 'cus_1', SubscriptionId: 'sub_1' }] }) });
      const r = await bridgeRequest(req({ requestId: 'r1', kind, ...STAFF, payload }), d);
      assert.match(r.body.outcome, re, kind); assert.deepEqual(d.stripe.calls, [], kind);
    }
    const on = mk({ switches: sw(true, true), invoiceEmailsOk: true, bridge: fakeBridge({ AvenueMembers: [{ MemberId: 'm@b.com', StripeCustomerId: 'cus_1', SubscriptionId: 'sub_1' }] }) });
    await bridgeRequest(req({ requestId: 'r1', kind, ...STAFF, payload }), on);
    assert.ok(on.stripe.calls.length > 0, `${kind} runs when billing is on`);
  }
});

// ---------- webhooks ----------
const sign = (body, t = NOW) => `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex')}`;
const paid = (id = 'evt_1') => JSON.stringify({ id, type: 'invoice.paid', account: 'acct_ok', livemode: false, created: NOW, data: { object: { id: 'in_1', status: 'paid', customer_email: 'm@b.com', amount_due: 100, amount_paid: 100, lines: { data: [] } } } });
const hook = (d, body, sig = sign(body)) => processEvent({ rawBody: body, headers: { 'stripe-signature': sig } }, d);
test('webhook: billing OFF = verified and recorded, no billing effect (invoice, overage); bad signature still rejected', async () => {
  const d = mk({ switches: sw(true, false), overageBilling: true });
  const body = paid(); assert.deepEqual((await hook(d, body)).body, { status: 'ignored' });
  assert.deepEqual(d.bridge.upserts, []); assert.deepEqual(d.stripe.calls, []);
  assert.equal((await d.store.get('evt_1')).outcome, 'ignored');
  const up = JSON.stringify({ id: 'evt_2', type: 'invoice.upcoming', account: 'acct_ok', livemode: false, created: NOW, data: { object: { customer: 'cus_1' } } });
  assert.deepEqual((await hook(d, up)).body, { status: 'ignored' }); assert.deepEqual(d.stripe.calls, []);
  assert.equal((await hook(d, paid('evt_3'), 't=1,v1=bad')).status, 400);
});
test('webhook: account.updated is state only and still recorded while billing is off', async () => {
  const d = mk({ switches: sw(true, false) });
  const body = JSON.stringify({ id: 'evt_a', type: 'account.updated', account: 'acct_ok', livemode: false, created: NOW, data: { object: { charges_enabled: true } } });
  assert.equal((await hook(d, body)).body.status, 'processed'); assert.equal(d.state.chargesEnabled, true);
});
test('webhook: unreadable switch = 500 and the event stays pending (Stripe retries); applied once the read works', async () => {
  let ok = false; const d = mk({ switches: async () => (ok ? sw(true, true)() : swFail()) });
  const body = paid(); assert.equal((await hook(d, body)).status, 500); assert.deepEqual(d.bridge.upserts, []); assert.equal((await d.store.get('evt_1')).outcome, 'pending');
  ok = true; assert.deepEqual((await hook(d, body)).body, { status: 'processed' }); assert.equal(d.bridge.lists.AvenueInvoices[0].InvoiceId, 'in_1');
});

// ---------- member reset (test mode only) ----------
const RESET = { requestId: 'r1', kind: 'ResetMemberStripe', ...STAFF, payload: { memberEmail: 'Member@Biz.com' } };
test('reset (test mode): cancels live subscriptions, deletes the customer(s) from the member row and the e-mail lookup, logs ids only', async () => {
  const logs = [], seen = [];
  const stripe = fakeStripe({
    customersByEmail: async () => [{ id: 'cus_1' }, { id: 'cus_2' }],
    subscriptionsByCustomer: async (a, c) => (c === 'cus_1' ? [{ id: 'sub_a', status: 'active' }, { id: 'sub_old', status: 'canceled' }] : []),
    cancelSubscriptionNow: async (a, id) => { seen.push(['cancel', id]); }, deleteCustomer: async (a, id) => { seen.push(['delete', id]); }
  });
  const d = mk({ mode: 'test', live: false, stripe, log: l => logs.push(l), bridge: fakeBridge({ AvenueMembers: [{ MemberId: 'member@biz.com', StripeCustomerId: 'cus_1' }] }), switches: sw(false, false) });   // works with billing off: it only deletes test data
  const r = await bridgeRequest(req(RESET), d);
  assert.deepEqual(seen, [['cancel', 'sub_a'], ['delete', 'cus_1'], ['delete', 'cus_2']]);
  assert.match(r.body.outcome, /1 subscription\(s\) cancelled, 2 customer\(s\) deleted/);
  assert.deepEqual(logs, ['reset: cancelled test subscription sub_a', 'reset: deleted test customer cus_1', 'reset: deleted test customer cus_2']);
  assert.ok(!logs.join().includes('member@biz.com'), 'ids only, no e-mail');
});
test('reset (test mode): idempotent: already-gone subscription or customer (404) is fine; nothing found is not an error', async () => {
  const gone = () => Promise.reject(new Error('stripe: /customers/cus_1 returned 404 (resource_missing)'));
  const d = mk({ mode: 'test', stripe: fakeStripe({ customersByEmail: async () => [{ id: 'cus_1' }], subscriptionsByCustomer: async () => [{ id: 'sub_a', status: 'active' }], cancelSubscriptionNow: gone, deleteCustomer: gone }) });
  assert.match((await bridgeRequest(req(RESET), d)).body.outcome, /cleared/);
  const none = mk({ mode: 'test' }); assert.match((await bridgeRequest(req(RESET), none)).body.outcome, /No Stripe test customer found/);
  assert.deepEqual(none.stripe.calls, ['customers']);
  const boom = mk({ mode: 'test', stripe: fakeStripe({ customersByEmail: async () => [{ id: 'cus_1' }], deleteCustomer: async () => { throw new Error('stripe: /customers/cus_1 returned 500'); } }) });
  assert.match((await bridgeRequest(req(RESET), boom)).body.outcome, /^Error/, 'a real failure is reported, not hidden');
});
test('reset (live mode): refuses with a clear message and touches nothing (no Stripe call, no list read)', async () => {
  for (const over of [{ live: true, mode: 'live' }, { mode: 'live' }, { live: true }]) {
    const d = mk({ ...over, bridge: { query: async () => { throw new Error('must not read'); } } });
    const r = await bridgeRequest(req(RESET), d);
    assert.match(r.body.outcome, /^Refused: Stripe is in live mode; nothing was touched/); assert.deepEqual(d.stripe.calls, []);
  }
});
test('reset: staff only, a valid e-mail, never your own; Stripe not configured is a no-op', async () => {
  const d = mk({ mode: 'test' });
  assert.match((await bridgeRequest(req({ ...RESET, isStaff: false }), d)).body.outcome, /only Flavors staff/);
  assert.match((await bridgeRequest(req({ ...RESET, payload: { memberEmail: 'nope' } }), d)).body.outcome, /need the e-mail/);
  assert.match((await bridgeRequest(req({ ...RESET, payload: { memberEmail: 'S@F.com' } }), d)).body.outcome, /need the e-mail/);
  assert.match((await bridgeRequest(req(RESET), mk({ mode: 'off', stripe: undefined }))).body.outcome, /not configured/);
  assert.deepEqual(d.stripe.calls, []);
});
test('stripe client: the reset calls are DELETE / GET on the connected account', async () => {
  const sent = [], fetch = async (url, o) => { sent.push([o.method, url.replace('https://api.stripe.com/v1', ''), o.headers['stripe-account']]); return { ok: true, status: 200, json: async () => ({ data: [{ id: 'sub_1' }] }) }; };
  const c = createStripeClient({ secretKey: 'sk_test_abc123', fetch });
  assert.deepEqual((await c.subscriptionsByCustomer('acct_1', 'cus_1')).map(s => s.id), ['sub_1']); await c.cancelSubscriptionNow('acct_1', 'sub_1'); await c.deleteCustomer('acct_1', 'cus_1');
  assert.deepEqual(sent, [['GET', '/subscriptions?customer=cus_1&status=all&limit=100', 'acct_1'], ['DELETE', '/subscriptions/sub_1', 'acct_1'], ['DELETE', '/customers/cus_1', 'acct_1']]);
});

// ---------- wiring, health, CLI gate ----------
test('server: list flow configured = staff switches are the source (env PAYMENTS_REQUIRED ignored); not configured = env fallback', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ status: 200, body: { value: [{ PaymentsRequired: true, StripeBillingOn: true }] } }) });
  const base = { DB_PATH: ':memory:', STRIPE_SECRET_KEY: 'sk_test_abc', STRIPE_ACCOUNT: 'acct_x' };
  const withList = depsFromEnv({ ...base, PAYMENTS_REQUIRED: '0', SP_BRIDGE_FACILITIES: 'https://flows.example/f' }, { fetchImpl: fake });
  assert.equal((await withList.switches()).paymentsRequired, true);
  const fallback = depsFromEnv({ ...base, PAYMENTS_REQUIRED: '0' });
  assert.equal(fallback.switches, undefined); assert.equal((await getSwitches(fallback)).paymentsRequired, false);
  assert.equal(bridgeFromEnv({ SP_BRIDGE_FACILITIES: 'https://flows.example/f' }, fake).facilitiesConfigured, true);
  await assert.rejects(bridgeFromEnv({ SP_BRIDGE_FACILITIES: 'https://flows.example/f' }, fake).bridge.upsert('AvenueFacilities', 'FacilityId', 'x', {}), /not allowed/, 'facilities is read only');
});
test('health: both switches as seen now (booleans or null) plus when they were last read; unreadable shows null', async () => {
  const get = async (switches) => {
    const server = http.createServer(createApp({ ...mk({ switches }), version: 't', secretConfigured: () => true }));
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try { return await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).json(); } finally { server.close(); }
  };
  const a = await get(sw(true, false)); assert.deepEqual([a.paymentsRequired, a.stripeBillingOn, a.switchesSource, a.switchesReadAt], [true, false, 'list', 'x']);
  const b = await get(swFail); assert.deepEqual([b.paymentsRequired, b.stripeBillingOn, b.switchesSource, b.switchesReadAt], [null, null, 'unreadable', null]);
  const c = await get(undefined); assert.deepEqual([c.paymentsRequired, c.stripeBillingOn, c.switchesSource], [true, true, 'env']);
});
test('CLI gate (catalog / pmconfig / import --apply): needs StripeBillingOn readable and ON', async () => {
  await requireBillingOn({ switches: sw(false, true) });
  await requireBillingOn({});   // no flow configured: the pre-switch behaviour
  await assert.rejects(requireBillingOn({ switches: sw(true, false) }), /StripeBillingOn is OFF/);
  await assert.rejects(requireBillingOn({ switches: swFail }), /could not be read/);
});
