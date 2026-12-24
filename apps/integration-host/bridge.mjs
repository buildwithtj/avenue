// SharePoint bridge (docs/MODULES_PLAN.md §11.2). Host -> SharePoint goes through NARROW per-list flows, one URL each (its signature is the
// secret): SP_BRIDGE_APPLICANTS / _MEMBERS / _INVOICES / _LEDGER (read only), optional SP_BRIDGE_PLANS (read only, [PROPOSED]) and SP_BRIDGE_GRANT. SharePoint -> host arrives at
// POST /api/bridge/request from the flow "Avenue - Host requests" with header x-avenue-bridge-key. Identity is the item author the flow passes.
import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { PLANS, planById, lookupKey, EVENT_PACKAGES, DEPOSIT_CENTS, EVENT_CLEANING_CENTS } from './plans.mjs';
import { getSwitches, createSwitchSource, requireBillingOn, RETRY, BILLING_OFF, couponRefusal, invoiceEmailsOk } from './switches.mjs';
import { withFacilityAccount, chargeRefusal, accountLink, connectStatus } from './facility.mjs';
import { serial } from './serial.mjs';

export const FACILITY = 'flavors-hyattsville';
const DAY = 86400;
const OPEN_STAGES = ['PaymentPending', 'Paid', 'InviteNeeded', 'Onboarding'];

const WRITABLE = new Set(['AvenueApplicants', 'AvenueInvoices', 'AvenueMembers', 'AvenueSensorLatest', 'AvenueSensorHourly', 'AvenueTempExcursions']);
const READ_ONLY = new Set(['AvenueHoursLedger', 'AvenueSensors', 'AvenuePlans', 'AvenueFacilities']);   // ledger, sensor catalogue, plans and the facility switches are read only
const READABLE = new Set([...WRITABLE, ...READ_ONLY]);
export const BRIDGE_ENV = { AvenueApplicants: 'SP_BRIDGE_APPLICANTS', AvenueMembers: 'SP_BRIDGE_MEMBERS', AvenueInvoices: 'SP_BRIDGE_INVOICES', AvenueHoursLedger: 'SP_BRIDGE_LEDGER' };
/** Sensors are optional (docs/ENVIRONMENT_PLAN.md): one narrow flow per list, not part of `complete`. */
/** [PROPOSED] Optional read-only plans flow: /join and the Join request read AvenuePlans instead of plans.mjs (fallback). Not part of `complete`. */
export const PLANS_ENV = { AvenuePlans: 'SP_BRIDGE_PLANS' };
/** Read-only flow on AvenueFacilities (PaymentsRequired, StripeBillingOn: the staff switches, switches.mjs). Not part of `complete`, but a live key needs it (mode.mjs). */
export const FACILITIES_ENV = { AvenueFacilities: 'SP_BRIDGE_FACILITIES' };
export const SENSOR_ENV = { AvenueSensors: 'SP_BRIDGE_SENSORS', AvenueSensorLatest: 'SP_BRIDGE_SENSOR_LATEST', AvenueSensorHourly: 'SP_BRIDGE_SENSOR_HOURLY', AvenueTempExcursions: 'SP_BRIDGE_EXCURSIONS' };
const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const lit = (s) => String(s).replace(/'/g, "''");   // OData string literal body
const JSON_H = { 'content-type': 'application/json;odata=nometadata', accept: 'application/json;odata=nometadata' };

/** Host -> SharePoint over narrow flows. Each list flow hard-codes its list: the host POSTs {method, suffix, headers, body} (suffix always starts with /items)
 *  and gets HTTP 200 {status, body}. The ledger flow only reads. status >= 300 is an error with a generic message (no URL, no body);
 *  one retry after 500 ms on network error, 429 or 5xx. `grantUrl` flow: POST {itemId, email} -> {status}; it only touches AvenueInvoices. */
export function createBridge({ urls = {}, grantUrl, fetch, sleep = (ms) => new Promise(r => setTimeout(r, ms)) }) {
  async function call(url, payload, label) {
    if (!url) throw new Error('bridge: not configured');
    for (let attempt = 0; ; attempt++) {
      let status = 0, out;
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
        if (res.ok) { const j = await res.json().catch(() => ({})); status = Number(j.status) || 502; out = j.body; } else status = res.status;
      } catch { status = 0; }
      if ((status === 0 || status === 429 || status >= 500) && attempt === 0) { await sleep(500); continue; }
      if (status === 0 || status >= 300) throw new Error(`bridge: ${label} returned ${status}`);   // never the URL, never the body
      return out;
    }
  }
  const check = (name, write) => { if (!(write ? WRITABLE : READABLE).has(name)) throw new Error(`bridge: list ${name} not allowed`); };
  const relay = (name, method, suffix, headers, body) => {
    if (READ_ONLY.has(name) && method !== 'GET') throw new Error(`bridge: ${name} is read only`);
    return call(urls[name], { method, suffix, headers, ...(body !== undefined ? { body } : {}) }, `${method} ${name}${suffix.split('?')[0]}`);
  };
  const names = (a) => { for (const n of a) if (!NAME.test(n)) throw new Error('bridge: bad field name'); return a; };
  const rows = async (name, filter, select, top, write) => {
    check(name, write); names(select);
    if (!Number.isInteger(top) || top < 1 || top > 5000) throw new Error('bridge: bad top');
    return (await relay(name, 'GET', `/items?$filter=${encodeURIComponent(filter)}&$select=${select.join(',')}&$top=${top}`, { accept: JSON_H.accept }))?.value || [];
  };
  return {
    query: (name, filter, select, top = 50) => rows(name, filter, select, top, false),
    /** Update-or-create by `keyField`. `grantTo` (e-mail, string or {grantTo}; AvenueInvoices only) gives that member read on the item. Returns {id, granted?}. */
    async upsert(name, keyField, key, fields, grantArg) {
      check(name, true); names([keyField, ...Object.keys(fields)]);
      const grantTo = typeof grantArg === 'string' ? grantArg : grantArg?.grantTo;
      if (grantTo && (name !== 'AvenueInvoices' || grantTo.length > 254 || !EMAIL.test(grantTo))) throw new Error('bridge: bad grantTo');
      const [hit] = await rows(name, `${keyField} eq '${lit(key)}'`, ['Id'], 1, true);
      const body = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
      let id = hit?.Id;
      if (id) await relay(name, 'POST', `/items(${id})`, { ...JSON_H, 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' }, body);
      else id = (await relay(name, 'POST', '/items', JSON_H, body))?.Id;
      if (!grantTo) return { id };
      try { await call(grantUrl, { itemId: id, email: grantTo }, 'grant'); return { id, granted: true }; } catch { return { id, granted: false }; }   // guest not in the site yet: not fatal
    }
  };
}

/** Builds the bridge from env. `complete` is true only when all four list flows and the grant flow are configured. */
export function bridgeFromEnv(env, fetch) {
  const pick = (m) => Object.fromEntries(Object.entries(m).map(([list, v]) => [list, env[v] || '']));
  const urls = pick(BRIDGE_ENV), sensorUrls = pick(SENSOR_ENV), planUrls = pick(PLANS_ENV), facUrls = pick(FACILITIES_ENV);
  const grantUrl = env.SP_BRIDGE_GRANT || '';
  const any = grantUrl || Object.values({ ...urls, ...sensorUrls, ...planUrls, ...facUrls }).some(Boolean);
  return { bridge: any ? createBridge({ urls: { ...urls, ...sensorUrls, ...planUrls, ...facUrls }, grantUrl, fetch }) : undefined, complete: !!grantUrl && Object.values(urls).every(Boolean),
    sensorsComplete: Object.values(sensorUrls).every(Boolean), plansConfigured: !!planUrls.AvenuePlans, facilitiesConfigured: !!facUrls.AvenueFacilities };
}

/** Staff-switch gate for the CLI scripts (catalog, pmconfig, import-members): `--apply` creates Stripe objects, so it needs StripeBillingOn readable and ON. */
export async function requireBillingFromEnv(env, fetch = globalThis.fetch) {
  const be = bridgeFromEnv(env, fetch);
  return requireBillingOn({ switches: be.facilitiesConfigured ? createSwitchSource({ bridge: be.bridge, nowSec: () => Math.floor(Date.now() / 1000) }) : undefined });   // -> the switches
}

export const q = (s) => `'${String(s).replace(/'/g, "''")}'`;   // OData string literal
const iso = (sec) => new Date(sec * 1000).toISOString();
const usd = (c) => `$${(c / 100).toFixed(2)}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v, min, max) => { const s = String(v ?? '').trim(); return s.length >= min && s.length <= max ? s : undefined; };

/** Validates join input; returns {value} or {errors}. */
/** `payment` false (PaymentsRequired OFF): collectionDay and payMethod are not needed and are dropped (stored empty), whatever the client sent. */
export function validateJoin(p, plans = PLANS, payment = true) {
  const errors = [];
  const plan = planById(p?.planId, plans);
  if (!plan || !plan.openToNew) errors.push('Choose a current membership plan.');
  const businessName = str(p?.businessName, 2, 120); if (!businessName) errors.push('Business name is required (2–120 characters).');
  const contactName = str(p?.contactName, 2, 120); if (!contactName) errors.push('Contact name is required (2–120 characters).');
  const phone = String(p?.phone ?? '').trim(); if (phone.length > 40 || !/^[0-9+()\-.\s]*$/.test(phone)) errors.push('Phone number is not valid.');
  const teamSize = Number(p?.teamSize ?? 1); if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > 50) errors.push('Team size must be 1 to 50.');
  const collectionDay = payment ? Number(p?.collectionDay) : undefined; if (payment && (!Number.isInteger(collectionDay) || collectionDay < 1 || collectionDay > 15)) errors.push('Payment day must be the 1st to the 15th.');
  const payMethod = payment ? p?.payMethod : undefined; if (payment && payMethod !== 'Bank' && payMethod !== 'Card') errors.push('Choose bank account or card.');
  return errors.length ? { errors } : { value: { planId: plan.planId, businessName, contactName, phone, teamSize, collectionDay, payMethod } };
}

/** Next collection day at 12:00 UTC strictly after now (+1 h margin); within one month, as Stripe requires. */
export function nextAnchor(day, nowSec) {
  const d = new Date(nowSec * 1000);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), day, 12) / 1000;
  if (t > nowSec && t <= nowSec + 3600) return nowSec + 3600;   // next month's noon would be more than one month away, which Stripe refuses
  if (t <= nowSec) t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, day, 12) / 1000;
  return t;
}

/** Shared by the portal (Source Portal) and the public page (Source Public). Returns {outcome, link?}. */
export async function startJoin({ email, input, source }, deps) {
  email = String(email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return { outcome: 'Refused: a valid e-mail address is needed.' };
  deps = await withFacilityAccount(deps);   // the facility's own Stripe account (facility.mjs), env STRIPE_ACCOUNT as fallback
  const plans = deps.plans ? await deps.plans() : PLANS;   // [PROPOSED] SharePoint AvenuePlans when the plans flow is set, else plans.mjs
  const sw = await getSwitches(deps);   // staff switches (switches.mjs): the ONLY authority (a client-sent paymentsRequired flag is never read); read before anything is written; a failed read creates nothing
  if (!sw.ok) return { outcome: RETRY, retry: true };
  const v = validateJoin(input, plans, sw.paymentsRequired);
  if (v.errors) return { outcome: `Refused: ${v.errors.join(' ')}`, errors: v.errors };
  const j = v.value;
  const member = (await deps.bridge.query('AvenueMembers', `MemberId eq ${q(email)}`, ['MemberId', 'Status', 'PaymentStatus'], 1))[0];
  if (member?.Status === 'Active') return { outcome: 'Refused: this e-mail already has an active membership.' };
  // Fail closed (Q-R4 is open): joining again never undoes a deactivation, and the public page, where nobody signs in, never changes a member who exists.
  if (member?.Status === 'Inactive' || (member && source !== 'Portal' && !sw.paymentsRequired)) return { outcome: 'Refused: this e-mail already has a member record. Please contact Flavors.' };
  const open = await deps.bridge.query('AvenueApplicants', `Email eq ${q(email)} and (${OPEN_STAGES.map(s => `Stage eq '${s}'`).join(' or ')})`, ['ApplicantId', 'Stage'], 5);
  const pending = open.find(a => a.Stage === 'PaymentPending');
  if (open.length && !pending) return { outcome: 'Refused: an application for this e-mail is already being processed.' };
  const applicantId = pending?.ApplicantId || `app-${randomUUID()}`;
  const now = deps.nowSec();
  // One payable page per application: the earlier one is closed first, so nobody can pay twice.
  const sessKey = `joinsession:${applicantId}`, old = pending && await deps.store?.get(sessKey);
  if (old?.sessionId && deps.stripe?.expireCheckoutSession && !await deps.stripe.expireCheckoutSession(old.account, old.sessionId)) return { outcome: 'Refused: an application for this e-mail is already being processed.' };
  if (!sw.paymentsRequired) {   // PaymentsRequired OFF (staff switch; test AND live; env PAYMENTS_REQUIRED=0 only as a test-key fallback): nothing is created in Stripe, applicant goes straight to Onboarding.
    const portal = source === 'Portal';
    await deps.bridge.upsert('AvenueApplicants', 'ApplicantId', applicantId, {
      FacilityId: FACILITY, ApplicantId: applicantId, Email: email, BusinessName: j.businessName, ContactName: j.contactName, Phone: j.phone,
      PlanId: j.planId, CollectionDay: j.collectionDay, TeamSize: j.teamSize, PayMethod: j.payMethod, Stage: portal ? 'Onboarding' : 'InviteNeeded', Source: source,
      Note: 'Payment not required'
    });
    await deps.bridge.upsert('AvenueMembers', 'MemberId', email, {
      FacilityId: FACILITY, MemberId: email, BusinessName: j.businessName, PlanId: j.planId, CollectionDay: j.collectionDay, Status: 'Onboarding', PayMethod: j.payMethod, PaymentStatus: member?.PaymentStatus || 'Current'
    });
    return { outcome: 'Payment not required: nothing was charged. Refresh this page to open your account.', ...(portal ? {} : { link: `${deps.publicBaseUrl}/join/done` }) };
  }
  if (!sw.stripeBillingOn) return { outcome: 'Refused: payment is required but Stripe billing is switched off by Flavors staff. Nothing was created.' };
  const blocked = chargeRefusal(deps, 'join checkout') || await couponRefusal(deps, sw);   // account cannot take charges / DiscountCouponOn ON but coupon not confirmed: nothing created
  if (blocked) return { outcome: blocked };
  const [price] = await deps.stripe.pricesByLookupKeys(deps.account, [lookupKey(j.planId, j.payMethod, plans)]);
  if (!price) throw new Error(`stripe: no price for ${j.planId}`);
  await deps.bridge.upsert('AvenueApplicants', 'ApplicantId', applicantId, {
    FacilityId: FACILITY, ApplicantId: applicantId, Email: email, BusinessName: j.businessName, ContactName: j.contactName, Phone: j.phone,
    PlanId: j.planId, CollectionDay: j.collectionDay, TeamSize: j.teamSize, PayMethod: j.payMethod, Stage: 'PaymentPending', Source: source,
    ExpiresAt: iso(now + (deps.applicationDays || 14) * DAY)
  });
  const meta = { applicantId, planId: j.planId, payMethod: j.payMethod, collectionDay: j.collectionDay, source };
  const portal = source === 'Portal';
  const pmConfig = await methodConfig(deps, j.payMethod);
  const session = await deps.stripe.createCheckoutSession(deps.account, {
    mode: 'subscription', line_items: [{ price: price.id, quantity: 1 }], customer_email: email, client_reference_id: applicantId,
    metadata: meta, subscription_data: { metadata: meta, billing_cycle_anchor: nextAnchor(j.collectionDay, now) },   // Q-M5: prorated first payment (Stripe default)
    ...(pmConfig ? { payment_method_configuration: pmConfig } : {}),   // Bank/Card choice: see pmconfig.mjs (Stripe no longer takes payment_method_types)
    expires_at: now + DAY - 600,
    success_url: portal ? `${deps.portalUrl}#welcome` : `${deps.publicBaseUrl}/join/done`,
    cancel_url: portal ? `${deps.portalUrl}#join` : `${deps.publicBaseUrl}/join`,
    ...(j.payMethod === 'Card' ? { custom_text: { submit: { message: 'Card payments include a 3% card processing fee. Choose bank account (ACH) on the previous page to avoid it.' } } } : {})
  });
  await deps.store?.put({ id: sessKey, sessionId: session.id, account: deps.account });
  return { outcome: 'Payment link ready', link: session.url };
}

const PM_NAMES = { Bank: 'Avenue bank only', Card: 'Avenue card only' };
/** Id of the connected account's payment-method setting for this choice (cached). Undefined when it was not created: Checkout then offers the account's default methods. */
async function methodConfig(deps, method) {
  if (deps.pmConfigs?.[method]) return deps.pmConfigs[method];
  const list = (await deps.stripe.get('/payment_method_configurations', { limit: 100 }, deps.account).catch(() => ({}))).data || [];
  const found = list.find(c => c.name === PM_NAMES[method] && c.active !== false);
  if (found) { deps.pmConfigs = { ...deps.pmConfigs, [method]: found.id }; return found.id; }
}

const memberRow = async (deps, email) => (await deps.bridge.query('AvenueMembers', `MemberId eq ${q(email)}`, ['MemberId', 'StripeCustomerId', 'SubscriptionId', 'PayMethod'], 1))[0];
const parse = (p) => { if (typeof p !== 'string') return p || {}; try { return JSON.parse(p || '{}'); } catch { return {}; } };

const KINDS = {
  Join: (r, deps) => startJoin({ email: r.author, input: parse(r.payload), source: 'Portal' }, deps),

  async PaymentPortal(r, deps) {
    const m = await memberRow(deps, r.author);
    const customer = m?.StripeCustomerId || (await deps.stripe.customersByEmail(deps.account, r.author))[0]?.id;
    if (!customer) return { outcome: 'Refused: no payment account found for you yet.' };
    const s = await deps.stripe.createPortalSession(deps.account, customer, `${deps.portalUrl}#billing`);
    return { outcome: 'Payment page ready', link: s.url };
  },

  AccountLink: accountLink,   // facility.mjs: creates the facility account when there is none, then Stripe's hosted onboarding link
  ConnectStatus: connectStatus,   // facility.mjs: read only

  async EventInvoice(r, deps) {
    const sw = await getSwitches(deps);   // cached; already checked readable and billing ON by bridgeRequest
    if (!invoiceEmailsOk(deps, sw)) return { outcome: 'Refused: customer e-mail is off and the Stripe invoice e-mail settings are not confirmed off (see the go-live runbook).' };   // a send_invoice invoice can be e-mailed by Stripe
    const blocked = chargeRefusal(deps, 'event invoice') || await couponRefusal(deps, sw);
    if (blocked) return { outcome: blocked };
    const p = parse(r.payload);
    const email = String(p.memberEmail || '').trim().toLowerCase();
    const pkg = EVENT_PACKAGES.find(x => x.name === p.packageName);
    const eventMs = /^\d{4}-\d{2}-\d{2}$/.test(p.eventDate || '') ? Date.parse(`${p.eventDate}T12:00:00Z`) : NaN;
    const eventSec = eventMs && new Date(eventMs).toISOString().slice(0, 10) === p.eventDate ? eventMs / 1000 : NaN;   // 31 February is not a date
    const now = deps.nowSec();
    if (!EMAIL.test(email) || !pkg || !(eventSec > now)) return { outcome: 'Refused: need a valid e-mail, package (Simplicity, Opulence, Elevation, Platinum) and a future event date.' };
    // The quote staff approved is what the member owes: package, additional hours, event items and cleaning. Without one (the manual form), the sheet price plus cleaning.
    const quote = p.quoteCents ?? null;
    if (quote !== null && !(Number.isSafeInteger(quote) && quote >= 100 && quote <= 10000000)) return { outcome: 'Refused: the event quote must be between $1 and $100,000.' };
    // What was already made is remembered, by the event when staff send its case id, else by the request: a second try goes on from there and never makes a second deposit.
    const key = `eventinvoice:${p.caseId ? `${String(p.caseId).slice(0, 80)}|${pkg.name}|${p.eventDate}` : r.requestId}`;
    return serial(key, async () => {
    let rec = await deps.store?.get(key) || { id: key, start: now, request: r.requestId };
    if (rec.outcome) return { outcome: `Already done. ${rec.outcome}`, link: rec.link };
    if (!rec.deposit && !rec.balance && now - rec.start > DAY / 2) rec = { ...rec, start: now, request: r.requestId };   // nothing exists yet and the old due date is near: start again
    const step = async (name, work) => { if (!rec[name]) { rec = { ...rec, [name]: await work() }; delete rec.version; await deps.store?.put(rec); } return rec[name]; };
    await step('started', () => true);
    const customer = await step('customer', async () => (await deps.stripe.customersByEmail(deps.account, email))[0]?.id
      || (await deps.stripe.createCustomer(deps.account, { email }, `event-${rec.request}-customer`)).id);
    const amount = await step('amount', () => quote ?? (p.member === false ? pkg.guestCents : pkg.memberCents) + EVENT_CLEANING_CENTS);   // kept, so a second try never changes a half-made invoice
    const make = async (part, cents, dueSec, description) => {
      const id = await step(part, async () => (await deps.stripe.createInvoice(deps.account, { customer, collection_method: 'send_invoice', due_date: dueSec, pending_invoice_items_behavior: 'exclude', metadata: { kind: 'Event', requestId: rec.request, part } }, `event-${rec.request}-${part}`)).id);
      await step(`${part}Item`, async () => { await deps.stripe.createInvoiceItem(deps.account, { customer, amountCents: cents, description, invoice: id }, `event-${rec.request}-${part}-item`); return true; });
      return id;
    };
    const depositDue = rec.start + DAY, balanceDue = Math.max(eventSec - 30 * DAY, rec.start + DAY);
    // Both drafts first, then both are opened: a failure half way leaves drafts nobody can pay, not a lone deposit.
    const depId = await make('deposit', DEPOSIT_CENTS, depositDue, `Refundable security deposit, ${pkg.name} event on ${p.eventDate}`);
    const balId = await make('balance', amount, balanceDue, quote === null ? `${pkg.name} private event (${pkg.hours} h) with event cleaning (${usd(EVENT_CLEANING_CENTS)}) on ${p.eventDate}` : `${pkg.name} private event on ${p.eventDate}, as quoted, with event cleaning`);
    const link = await step('link', async () => (await deps.stripe.finalizeInvoice(deps.account, depId)).hosted_invoice_url || ' ');
    await step('opened', async () => { await deps.stripe.finalizeInvoice(deps.account, balId); return true; });
    const outcome = await step('outcome', () => `Event invoices created: deposit ${usd(DEPOSIT_CENTS)} due ${iso(depositDue).slice(0, 10)}, balance ${usd(amount)} due ${iso(balanceDue).slice(0, 10)}`);
    return { outcome, link: link.trim() || undefined };
    });
  },

  async CancelSubscription(r, deps) {
    const email = String(parse(r.payload).memberEmail || '').trim().toLowerCase();
    const m = email && await memberRow(deps, email);
    if (!m?.SubscriptionId) return { outcome: 'Refused: no subscription found for that member.' };
    const s = await deps.stripe.cancelAtPeriodEnd(deps.account, m.SubscriptionId);
    const end = s.current_period_end ?? s.items?.data?.[0]?.current_period_end;
    return { outcome: `Membership payments end${end ? ` on ${iso(end).slice(0, 10)}` : ' at the end of the paid period'}.` };
  }
};

/** Member reset support, Stripe TEST mode only (CONTRACT_30NOV "Member reset"): cancels the member's test subscription(s) now and deletes the test customer(s)
 *  so the reset member can join again cleanly. Live mode: refuses and touches nothing. Idempotent (already gone = done). Logs ids only. */
async function resetMemberStripe(r, deps) {
  if (deps.live || deps.mode === 'live') return { outcome: 'Refused: Stripe is in live mode; nothing was touched. Remove this member\'s Stripe records in the Stripe dashboard if needed.' };
  if (!deps.stripe) return { outcome: 'Nothing to do: Stripe is not configured on the host.' };
  const email = String(parse(r.payload).memberEmail || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email === r.author) return { outcome: 'Refused: need the e-mail of the member to reset (not your own).' };
  const gone = (e) => /returned 404|resource_missing/.test(String(e?.message));
  const m = await memberRow(deps, email).catch(() => undefined);   // the row may already be gone: the e-mail lookup below still finds the customer
  const ids = new Set([m?.StripeCustomerId, ...(await deps.stripe.customersByEmail(deps.account, email)).map(c => c.id)].filter(Boolean));
  let subs = 0;
  for (const id of ids) {
    try { for (const s of (await deps.stripe.subscriptionsByCustomer(deps.account, id)).filter(x => x.status !== 'canceled')) { await deps.stripe.cancelSubscriptionNow(deps.account, s.id).catch(e => { if (!gone(e)) throw e; }); subs++; deps.log?.(`reset: cancelled test subscription ${s.id}`); } }
    catch (e) { if (!gone(e)) throw e; }
    await deps.stripe.deleteCustomer(deps.account, id).catch(e => { if (!gone(e)) throw e; });
    deps.log?.(`reset: deleted test customer ${id}`);
  }
  return { outcome: ids.size ? `Stripe test data cleared: ${subs} subscription(s) cancelled, ${ids.size} customer(s) deleted.` : 'No Stripe test customer found for that member; nothing to clear.' };
}
KINDS.ResetMemberStripe = resetMemberStripe;
const STAFF_ONLY = new Set(['AccountLink', 'ConnectStatus', 'EventInvoice', 'CancelSubscription', 'ResetMemberStripe']);
const STRIPE_KINDS = new Set(['PaymentPortal', 'AccountLink', 'EventInvoice', 'CancelSubscription']);   // StripeBillingOn gates these (Join gates itself; the reset only deletes test data; ConnectStatus only reads)

const FIELDS = new Set(['requestId', 'kind', 'author', 'isStaff', 'payload']);
const isObject = (p) => { if (p === undefined || p === null || p === '') return true; try { const o = typeof p === 'string' ? JSON.parse(p) : p; return !!o && typeof o === 'object' && !Array.isArray(o); } catch { return false; } };
const sameKey = (a, b) => { const h = s => createHash('sha256').update(String(s ?? '')).digest(); return !!b && timingSafeEqual(h(a), h(b)); };

/** POST /api/bridge/request. {status, body}. Refusals are 200 so the flow echoes them to the member. */
export async function bridgeRequest({ headers, rawBody }, deps) {
  if (!deps.bridgeKey || !sameKey(headers?.['x-avenue-bridge-key'], deps.bridgeKey)) return { status: 401, body: { error: 'unauthorised' } };
  let r; try { r = JSON.parse(rawBody); } catch { return { status: 400, body: { error: 'bad json' } }; }
  const fn = r && typeof r === 'object' && Object.hasOwn(KINDS, r.kind) ? KINDS[r.kind] : undefined;
  // The flow builds this request as text from what a member typed. Anything but the five plain fields, a plain id and a JSON object payload was not made by the portal.
  if (fn && (!/^[\w.:-]{1,120}$/.test(String(r.requestId || '')) || Object.keys(r).some(k => !FIELDS.has(k)) || !isObject(r.payload))) return { status: 200, body: { outcome: 'Refused: this request is not valid.' } };
  if (!fn || !r.requestId) return { status: 200, body: { outcome: 'Refused: unknown request.' } };
  if (!EMAIL.test(String(r.author || ''))) return { status: 200, body: { outcome: 'Refused: unknown requester.' } };
  r.author = String(r.author).trim().toLowerCase();
  if (STAFF_ONLY.has(r.kind) && r.isStaff !== true && r.isStaff !== 'true') return { status: 200, body: { outcome: 'Refused: only Flavors staff can do this.' } };
  try {
    if (STRIPE_KINDS.has(r.kind)) {   // staff switch: billing off = no Stripe call at all; unreadable = refuse
      const sw = await getSwitches(deps);
      if (!sw.ok) return { status: 200, body: { outcome: RETRY } };
      if (!sw.stripeBillingOn) return { status: 200, body: { outcome: BILLING_OFF } };
    }
    if (r.kind === 'ConnectStatus' && !deps.stripe) return { status: 200, body: { outcome: 'Refused: Stripe is not configured on the server.' } };
    const { outcome, link, fields } = await fn(r, await withFacilityAccount(deps));
    return { status: 200, body: { outcome, ...(link ? { link } : {}), ...(fields || {}) } };   // fields: StripeAccountId, StripeDetailsSubmitted, ... (AccountLink, ConnectStatus)
  } catch (e) {
    deps.log?.(`bridge ${r.kind} failed: ${e.message}`);
    return { status: 200, body: { outcome: 'Error: could not complete the request. Please try again later.' } };
  }
}
