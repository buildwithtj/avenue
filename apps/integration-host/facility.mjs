// The facility's own Stripe connected account (docs/SWITCHES_CONTRACT.md "Self-service setup"). Connect model (docs/INTEGRATIONS.md, STR-01): the facility owns
// its account, member payments are direct charges on it (Stripe-Account header). The host keeps one record in its own store (SQLite):
//   facility:flavors-hyattsville -> {accountId, origin 'host'|'env', detailsSubmitted, chargesEnabled, payoutsEnabled, requirements, disabledReason, catalogReady, updatedAt}
// origin 'host' = the host created the account (AccountLink): it is used for every charge and accepted on webhooks without an ALLOWED_ACCOUNTS edit.
// origin 'env' = status cache for the env STRIPE_ACCOUNT (fallback for the facility configured before); ignored when STRIPE_ACCOUNT changes.
import { getSwitches } from './switches.mjs';

export const FACILITY_KEY = 'facility:flavors-hyattsville';
export const NOT_SET_UP = 'Refused: online payments are not set up yet. Flavors has been told.';

const record = async (deps) => (deps.store ? deps.store.get(FACILITY_KEY) : undefined);

/** -> {accountId, source:'store'|'env'|null, rec}. The host-created account wins; else env STRIPE_ACCOUNT (deps.account); else none. */
export async function resolveAccount(deps) {
  const rec = await record(deps);
  if (rec?.origin === 'host' && rec.accountId && !!rec.live === !!deps.live) return { accountId: rec.accountId, source: 'store', rec };   // a test-mode account is never used by a live host (and back)
  if (deps.account) return { accountId: deps.account, source: 'env', rec: rec?.accountId === deps.account ? rec : undefined };
  return { accountId: null, source: null, rec: undefined };
}

/** deps with `account` = the facility account for this request (idempotent). */
export async function withFacilityAccount(deps) {
  if (deps.facility) return deps;
  const f = await resolveAccount(deps);
  return { ...deps, account: f.accountId, facility: f };
}

/** May a checkout / invoice / subscription be created on this account? A host-created account: only once Stripe says charges_enabled.
 *  [PROPOSED] The env account (configured before, proven by the 30 Nov sandbox join) keeps working unless a status read or account.updated said charges_enabled false. */
export function canCharge(deps) {
  const f = deps.facility;
  if (!f?.accountId) return false;
  if (f.rec) return f.rec.chargesEnabled === true;
  return f.source === 'env' && deps.state?.chargesEnabled !== false;
}

/** Same as canCharge, but logs the refusal (ids never logged) and returns the refusal text or null. */
export function chargeRefusal(deps, what) {
  if (canCharge(deps)) return null;
  deps.log?.(`connect: ${what} refused, the facility Stripe account cannot take charges yet (${deps.facility?.accountId ? 'charges not enabled' : 'no account'})`);
  return NOT_SET_UP;
}

// requirements.currently_due keys -> plain words (never raw API text). First match wins; unknown keys = "more details in Stripe".
const WORDS = [
  [/^external_account/, 'a bank account for payouts'], [/^tos_acceptance/, 'accept the Stripe terms'],
  [/verification\.(additional_)?document/, 'an identity or company document'],
  [/^(representative|individual|person_|persons?\.)/, "the representative's personal details"], [/^(owners|directors|executives)/, 'owner and director details'],
  [/^company\.tax_id/, 'the company tax ID (EIN)'], [/^company\.name/, 'the company name'], [/^company\.address/, 'the company address'], [/^company\.phone/, 'the company phone'],
  [/^company\./, 'company details'], [/^business_type/, 'the business type'], [/^business_profile\.url/, 'the business website'],
  [/^business_profile\.(mcc|product_description)/, 'what the business sells'], [/^business_profile\./, 'business profile details'],
  [/^settings\.payments\.statement_descriptor/, 'the name shown on card statements'], [/^settings\./, 'account settings']
];
/** Plain-English list of what Stripe still needs. */
export function statusNote(requirements = [], disabledReason) {
  const words = [...new Set(requirements.map(k => (WORDS.find(([re]) => re.test(k)) || [, 'more details in Stripe'])[1]))];
  if (words.length) return `Stripe still needs: ${words.join(', ')}.`.slice(0, 255);
  return disabledReason ? 'Stripe is reviewing the account.' : '';
}

/** Stores the status of a Stripe account object (from GET /accounts/{id} or account.updated) if it is the facility's account. Returns the new record or undefined. */
export async function saveStatus(deps, acct, nowSec = deps.nowSec(), ordered = false) {
  if (!deps.store || !acct?.id) return;
  const f = await resolveAccount(deps);
  if (acct.id !== f.accountId) return;
  const prev = await record(deps);
  if (ordered && prev?.accountId === acct.id && Date.parse(prev.updatedAt) > nowSec * 1000) return;   // a late webhook never overwrites a newer status
  const rec = { ...(prev?.accountId === acct.id ? prev : {}), id: FACILITY_KEY, accountId: acct.id, origin: f.source === 'store' ? 'host' : 'env', live: !!deps.live,
    detailsSubmitted: !!acct.details_submitted, chargesEnabled: !!acct.charges_enabled, payoutsEnabled: !!acct.payouts_enabled,
    requirements: acct.requirements?.currently_due || [], disabledReason: acct.requirements?.disabled_reason || null, updatedAt: new Date(nowSec * 1000).toISOString() };
  delete rec.version;
  await deps.store.put(rec);
  return rec;
}

/** Fields the host-request flow writes to the AvenueFacilities row. */
const fields = (rec, accountId) => ({ StripeAccountId: accountId || '', StripeDetailsSubmitted: !!rec?.detailsSubmitted, StripeChargesEnabled: !!rec?.chargesEnabled,
  StripePayoutsEnabled: !!rec?.payoutsEnabled, StripeStatusNote: rec ? statusNote(rec.requirements, rec.disabledReason) : '', StripeStatusAt: rec?.updatedAt || null });

/** [PROPOSED] A host-created account starts empty: once it can take charges (and billing is ON) the host creates what a join needs on it, once:
 *  the plan prices (catalog.mjs), the 100% coupon when STRIPE_COUPON_ID is set, the bank/card payment-method settings (pmconfig.mjs). Re-runnable (lookup keys, names). */
async function provision(deps, rec) {
  if (rec.origin !== 'host' || !rec.chargesEnabled || rec.catalogReady) return rec;
  const sw = await getSwitches(deps);
  if (!sw.ok || !sw.stripeBillingOn) return rec;
  const [{ syncCatalog, ensureCoupon }, { ensureConfigs }] = await Promise.all([import('./catalog.mjs'), import('./pmconfig.mjs')]);   // lazy: catalog.mjs imports bridge.mjs
  const quiet = () => {};
  if (deps.couponId && await ensureCoupon(deps.stripe, rec.accountId, deps.couponId, true, quiet) === 'mismatch') return rec;
  await syncCatalog(deps.stripe, rec.accountId, true, quiet);
  await ensureConfigs(deps.stripe, rec.accountId, true, quiet);
  const done = { ...rec, catalogReady: true }; delete done.version;
  await deps.store.put(done);
  deps.log?.('connect: prices and payment settings created on the facility Stripe account');
  return done;
}

/** Bridge kind AccountLink (staff only, StripeBillingOn ON): no account = create one (same platform and mode as the host key) and remember it; then Stripe's hosted onboarding link. */
export async function accountLink(r, deps) {
  if (!deps.portalUrl) return { outcome: 'Refused: the server has no PORTAL_URL to send staff back to. Nothing was created.' };
  let { accountId, rec } = deps.facility || await resolveAccount(deps);
  if (!accountId) {
    if (!deps.store) return { outcome: 'Refused: the server has no store for the Stripe account. Nothing was created.' };
    // [PROPOSED] Connect target in docs/INTEGRATIONS.md (R-09): the facility pays Stripe fees, Stripe bears losses and collects requirements, full Stripe dashboard;
    // direct charges, no application fee. Capabilities are left to Stripe's onboarding (UNKNOWN whether requesting them is allowed for this controller setup).
    const acct = await deps.stripe.createAccount({ country: 'US', controller: { fees: { payer: 'account' }, losses: { payments: 'stripe' }, requirement_collection: 'stripe', stripe_dashboard: { type: 'full' } },
      metadata: { facilityId: 'flavors-hyattsville', createdBy: 'avenue-host' } }, 'avenue-facility-account-flavors-hyattsville');
    accountId = acct.id;
    rec = { id: FACILITY_KEY, accountId, origin: 'host', live: !!deps.live, detailsSubmitted: false, chargesEnabled: false, payoutsEnabled: false, requirements: [], disabledReason: null, updatedAt: new Date(deps.nowSec() * 1000).toISOString() };
    await deps.store.put(rec);
    deps.log?.('connect: created the facility Stripe account');
  }
  const link = await deps.stripe.createAccountLink(accountId, deps.portalUrl, deps.portalUrl);
  return { outcome: 'Stripe setup link ready', link: link.url, fields: rec ? fields(rec, accountId) : { StripeAccountId: accountId } };   // no status read yet: say nothing about it, never "not ready"
}

/** Bridge kind ConnectStatus (staff only, read only): retrieves the account, stores the status, answers in words plus the row fields. */
export async function connectStatus(r, deps) {
  const { accountId } = deps.facility || await resolveAccount(deps);
  if (!accountId) return { outcome: 'Stripe: not connected. Press "Set up Stripe" to connect the facility\'s Stripe account.', fields: fields(undefined, '') };
  let rec = await saveStatus(deps, await deps.stripe.retrieveAccount(accountId));
  rec = await provision(deps, rec);
  const note = statusNote(rec.requirements, rec.disabledReason);
  const outcome = rec.chargesEnabled && rec.payoutsEnabled ? 'Stripe: ready. Members can pay online and payouts go to the facility.'
    : `Stripe: details needed. ${note || 'Finish the Stripe setup.'}`;
  return { outcome, fields: fields(rec, accountId) };
}
