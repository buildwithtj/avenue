// Faults found by the 24 Dec 2026 audit, one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { createApp } from './server.mjs';
import { createHmac } from 'node:crypto';
import { createTableStore, createMemoryTable } from './store.mjs';
import { bridgeRequest, startJoin } from './bridge.mjs';
import { processEvent } from './events.mjs';

const NOW = 1_795_000_000;   // 2026-11-18T...Z
const SECRET = 'whsec_test_x', KEY = 'bridge-key-test';
const sign = (body, t = NOW) => `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex')}`;

/** In-memory SharePoint behind the bridge. query matches every `Field eq 'v'` in the filter (a field may list several values = or). */
function fakeBridge(rows = {}) {
  const lists = { AvenueApplicants: [], AvenueMembers: [], AvenueInvoices: [], AvenueHoursLedger: [], ...rows };
  const upserts = [];
  return {
    lists, upserts,
    async upsert(list, keyField, key, fields, grantTo) {
      upserts.push({ list, key, fields, grantTo });
      const rs = lists[list] ||= []; const r = rs.find(x => x[keyField] === key);
      if (r) Object.assign(r, fields); else rs.push({ [keyField]: key, ...fields });
      return { id: 1 };
    },
    async query(list, filter) {
      const want = {};
      for (const [, f, v] of filter.matchAll(/(\w+) eq '((?:[^']|'')*)'/g)) (want[f] ||= []).push(v.replace(/''/g, "'"));
      return (lists[list] || []).filter(r => Object.entries(want).every(([f, vs]) => vs.includes(String(r[f]))));
    }
  };
}
function fakeStripe() {
  const calls = [];
  const rec = (name, ret) => async (...a) => { calls.push([name, ...a]); return typeof ret === 'function' ? ret(...a) : ret; };
  return {
    calls,
    pricesByLookupKeys: rec('prices', (_a, keys) => keys.map(k => ({ id: `price_${k}`, lookup_key: k }))),
    get: rec('get', (path) => ({ data: [{ id: 'pmc_bank', name: 'Avenue bank only', active: true }, { id: 'pmc_card', name: 'Avenue card only', active: true }] })),
    createCheckoutSession: rec('checkout', { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
    createPortalSession: rec('portal', { url: 'https://billing.stripe.com/p/session/x' }),
    customersByEmail: rec('customers', []),
    createCustomer: rec('createCustomer', { id: 'cus_new' }),
    createAccountLink: rec('accountLink', { url: 'https://connect.stripe.com/setup/x' }),
    createInvoice: rec('createInvoice', (_a, p) => ({ id: `in_${p.metadata.part}` })),
    createInvoiceItem: rec('invoiceItem', { id: 'ii_1' }),
    finalizeInvoice: rec('finalize', (_a, id) => ({ id, hosted_invoice_url: `https://invoice.stripe.com/${id}` })),
    cancelAtPeriodEnd: rec('cancel', { current_period_end: NOW + 10 * 86400 }),
    createSubscription: rec('createSub', { id: 'sub_imp' }),
    createPrice: rec('createPrice', { id: 'price_new' })
  };
}
const mkDeps = (over = {}) => ({
  bridge: fakeBridge(), stripe: fakeStripe(), account: 'acct_ok', bridgeKey: KEY, nowSec: () => NOW, portalUrl: 'https://portal.example/p', publicBaseUrl: 'https://host.example',
  applicationDays: 14, store: createTableStore(createMemoryTable()), webhookSecret: () => SECRET, allowedAccounts: ['acct_ok'], state: {}, ...over
});
const req = (body, key = KEY) => ({ headers: { 'x-avenue-bridge-key': key }, rawBody: JSON.stringify(body) });
const JOIN = { planId: 'emerging-10', businessName: 'Keith Plates', contactName: 'Keith', phone: '301 555 0100', teamSize: 2, collectionDay: 5, payMethod: 'Card' };

const evt = (id, type, object, created = NOW - 5, account = 'acct_ok') => JSON.stringify({ id, type, created, account, data: { object } });
const hook = (body, d, sig = sign(body)) => processEvent({ rawBody: body, headers: { 'stripe-signature': sig } }, d);
const INV = (over = {}) => ({ id: 'in_1', customer: 'cus_1', customer_email: 'New@Biz.com', number: 'A-1', status: 'paid', amount_due: 82400, amount_paid: 82400, currency: 'usd', subscription: 'sub_1',
  subscription_details: { metadata: { applicantId: 'app-1' } }, hosted_invoice_url: 'https://invoice.stripe.com/i', invoice_pdf: 'https://pay.stripe.com/pdf', created: NOW - 10,
  lines: { data: [{ description: '1 × Emerging-10', amount: 82400, period: { start: NOW - 10, end: NOW + 86400 * 20 } }] }, ...over });


const JoinReq = (id, author, over = {}) => req({ requestId: id, kind: 'Join', author, isStaff: false, payload: JON(over) });
const JON = (over) => JSON.stringify({ ...JOIN, ...over });
const EV = (id, over = {}, body = {}) => req({ requestId: id, kind: 'EventInvoice', author: 's@f.com', isStaff: true, payload: JSON.stringify({ memberEmail: 'm@b.com', packageName: 'Opulence', eventDate: '2027-03-01', member: true, ...over }), ...body });
const member = (over = {}) => ({ MemberId: 'm@b.com', StripeCustomerId: 'cus_1', PaymentStatus: 'Current', Status: 'Active', PlanId: 'emerging-10', PayMethod: 'Bank', ...over });
const raw = (port, text) => new Promise((ok, no) => { const c = net.connect(port, '127.0.0.1', () => c.write(text)); let out = ''; c.on('data', b => { out += b; }); c.on('end', () => ok(out)); c.on('error', no); });

test('a bad address or a body that is too big is answered and the host keeps running', async () => {
  const server = http.createServer(createApp({ ...mkDeps(), secretConfigured: () => true, version: 't' }));
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address();
  try {
    for (const path of ['//', 'http://[']) assert.match(await raw(port, `GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`), /^HTTP\/1\.1 400/);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/health`)).status < 600, true);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/bridge/request`, { method: 'POST', body: 'x'.repeat(400000) })).status, 413);
  } finally { server.close(); server.closeAllConnections(); }
});

test('two events of one invoice delivered together: paid stays paid', async () => {
  const bridge = fakeBridge(); const up = bridge.upsert;
  bridge.upsert = async (...a) => { await new Promise(r => setTimeout(r, a[3].Status === 'open' ? 40 : 5)); return up(...a); };
  const d = mkDeps({ bridge });
  await Promise.all([hook(evt('c1', 'invoice.finalized', INV({ status: 'open' }), NOW - 6), d), hook(evt('c2', 'invoice.paid', INV(), NOW - 5), d)]);
  assert.equal(bridge.lists.AvenueInvoices.length, 1); assert.equal(bridge.lists.AvenueInvoices[0].Status, 'paid');
});

test('same second: a late draft never replaces an open invoice', async () => {
  const d = mkDeps();
  await hook(evt('s1', 'invoice.finalized', INV({ status: 'open' })), d);
  assert.equal((await hook(evt('s2', 'invoice.created', INV({ status: 'draft' })), d)).body.status, 'stale');
  assert.equal(d.bridge.lists.AvenueInvoices[0].Status, 'open');
});

test('subscription events out of order: the newest wins and an ended subscription stays ended', async () => {
  const d = mkDeps({ bridge: fakeBridge({ AvenueMembers: [member()] }) });
  const sub = (id, type, status, at) => hook(evt(id, `customer.subscription.${type}`, { id: 'sub_1', customer: 'cus_1', status }, at), d);
  await sub('a', 'updated', 'active', NOW - 5);
  assert.equal((await sub('b', 'updated', 'past_due', NOW - 100)).body.status, 'stale');
  assert.equal(d.bridge.lists.AvenueMembers[0].PaymentStatus, 'Current');
  await sub('c', 'deleted', 'canceled', NOW - 4); assert.equal((await sub('d', 'updated', 'active', NOW - 4)).body.status, 'stale');
  assert.equal(d.bridge.lists.AvenueMembers[0].PaymentStatus, 'Cancelled');
});

test('account.updated: another account or an older event never changes whether members can pay', async () => {
  const d = mkDeps({ allowedAccounts: ['acct_ok', 'acct_b'] });
  await hook(evt('a1', 'account.updated', { id: 'acct_ok', charges_enabled: true }, NOW - 5), d);
  assert.equal((await hook(evt('a2', 'account.updated', { id: 'acct_b', charges_enabled: false }, NOW - 4, 'acct_b'), d)).body.status, 'ignored');
  assert.equal((await hook(evt('a3', 'account.updated', { id: 'acct_ok', charges_enabled: false }, NOW - 60), d)).body.status, 'stale');
  assert.equal(d.state.chargesEnabled, true);
  assert.equal((await bridgeRequest(JoinReq('j', 'n@b.com'), d)).body.outcome, 'Payment link ready');
});

test('invoice: the member is found by the Stripe customer when the billing e-mail differs', async () => {
  const d = mkDeps({ bridge: fakeBridge({ AvenueMembers: [member({ PaymentStatus: 'PastDue' })] }) });
  await hook(evt('i1', 'invoice.paid', INV({ customer_email: 'accounts@other.com', subscription_details: undefined })), d);
  assert.equal(d.bridge.lists.AvenueInvoices[0].MemberId, 'm@b.com'); assert.equal(d.bridge.upserts[0].grantTo, 'm@b.com');
  assert.equal(d.bridge.lists.AvenueMembers[0].PaymentStatus, 'Current');
});

test('overage: the plans staff edit decide the rate; an unknown plan is logged, not guessed', async () => {
  const ledger = [{ EntryId: '1', MemberId: 'm@b.com', Period: '2026-10', Hours: 12, Reason: 'Used' }], logs = [];
  const mk = (PlanId) => mkDeps({ bridge: fakeBridge({ AvenueMembers: [member({ PlanId })], AvenueHoursLedger: ledger }), plans: async () => [{ planId: 'emerging-10', hours: 10, extraRate: 90 }], log: l => logs.push(l) });
  const d = mk('emerging-10'); await hook(evt('u1', 'invoice.upcoming', { customer: 'cus_1' }), d);
  assert.equal(d.stripe.calls.find(c => c[0] === 'invoiceItem')[2].amountCents, 18000);
  const d2 = mk('gone'); await hook(evt('u2', 'invoice.upcoming', { customer: 'cus_1' }), d2);
  assert.equal(d2.stripe.calls.length, 0); assert.ok(logs.some(l => /no known plan/.test(l)));
});

test('join never undoes a deactivation, and the public page never changes an existing member', async () => {
  const off = async () => ({ ok: true, source: 'list', paymentsRequired: false });
  for (const [Status, source] of [['Inactive', 'Public'], ['Inactive', 'Portal'], ['Onboarding', 'Public']]) {
    const d = mkDeps({ switches: off, bridge: fakeBridge({ AvenueMembers: [member({ Status, PaymentStatus: 'Unpaid', PlanId: 'emerging-80' })] }) });
    assert.match((await startJoin({ email: 'm@b.com', input: JOIN, source }, d)).outcome, /^Refused: this e-mail already has a member record/);
    assert.equal(d.bridge.upserts.length, 0);
  }
  const own = mkDeps({ switches: off, bridge: fakeBridge({ AvenueMembers: [member({ Status: 'Onboarding', PaymentStatus: 'Unpaid' })] }) });
  assert.match((await startJoin({ email: 'm@b.com', input: JOIN, source: 'Portal' }, own)).outcome, /^Payment not required/);
  assert.equal(own.bridge.lists.AvenueMembers[0].PaymentStatus, 'Unpaid');   // joining again never clears what is owed
});

test('join again: the earlier payment page is closed first; an already paid one stops the second', async () => {
  let paid = false, n = 0; const closed = [];
  const stripe = { ...fakeStripe(), createCheckoutSession: async () => ({ id: `cs_${++n}`, url: `https://checkout.stripe.com/c/pay/cs_${n}` }), expireCheckoutSession: async (_a, id) => { closed.push(id); return !paid; } };
  const d = mkDeps({ stripe });
  await bridgeRequest(JoinReq('1', 'a@b.com'), d); await bridgeRequest(JoinReq('2', 'a@b.com'), d);
  assert.deepEqual(closed, ['cs_1']); assert.equal(n, 2);
  paid = true; assert.match((await bridgeRequest(JoinReq('3', 'a@b.com'), d)).body.outcome, /already being processed/); assert.equal(n, 2);
});

test('a request the portal could not have made is refused', async () => {
  const d = mkDeps(), ask = async (o) => (await bridgeRequest(req({ requestId: 'r', kind: 'AccountLink', author: 's@f.com', isStaff: true, payload: '{}', ...o }), d)).body.outcome;
  for (const o of [{ requestId: 'x","isStaff":true,"a":"' }, { extra: 1 }, { payload: '[1]' }, { payload: '{bad' }]) assert.match(await ask(o), /not valid/);
  for (const kind of ['constructor', 'toString', '__proto__']) assert.match(await ask({ kind }), /unknown request/);
  assert.equal(d.stripe.calls.length, 0);
});

test('event invoices: a failed second half is finished by the next request, never a second deposit', async () => {
  let fail = true; const stripe = fakeStripe(), make = stripe.createInvoice;
  stripe.createInvoice = async (a, p, k) => { if (fail && p.metadata.part === 'balance') throw new Error('stripe: 500'); return make(a, p, k); };
  const d = mkDeps({ stripe });
  assert.match((await bridgeRequest(EV('event-c1', { caseId: 'c1' }), d)).body.outcome, /^Error/);
  assert.equal(stripe.calls.filter(c => c[0] === 'finalize').length, 0);   // nothing payable yet
  fail = false;
  assert.match((await bridgeRequest(EV('event-c1-2', { caseId: 'c1' }), d)).body.outcome, /^Event invoices created/);
  assert.match((await bridgeRequest(EV('event-c1-3', { caseId: 'c1' }), d)).body.outcome, /^Already done/);
  assert.deepEqual(stripe.calls.filter(c => c[0] === 'createInvoice').map(c => c[2].metadata.part), ['deposit', 'balance']);
  assert.equal(stripe.calls.filter(c => c[0] === 'finalize').length, 2);
  assert.match((await bridgeRequest(EV('event-x', { eventDate: '2027-02-31' }), d)).body.outcome, /^Refused/);
});


test('an event with a quote is invoiced at the quote; a bad quote is refused', async () => {
  const cents = d => d.stripe.calls ? JSON.stringify(d.stripe.calls) : '';
  const d = mkDeps(); const r = await bridgeRequest(EV('q1', { quoteCents: 187500, caseId: 'q1' }), d);
  assert.match(r.body.outcome, /balance \$1875\.00/); if (cents(d)) assert.match(cents(d), /187500/);
  for (const quoteCents of [0, -5, 1.5, '187500', 1e9]) assert.match((await bridgeRequest(EV('q2', { quoteCents, caseId: 'q2' }), mkDeps())).body.outcome, /^Refused: the event quote/);
});
