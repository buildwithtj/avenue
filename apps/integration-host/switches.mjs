// Staff switches (docs/SWITCHES_CONTRACT.md): Yes/No columns on the AvenueFacilities row are the authority, read through the read-only SharePoint bridge
// flow SP_BRIDGE_FACILITIES and cached for at most 60 s. Server switches: PaymentsRequired, StripeBillingOn, StripeEmailsOn (replaces env SEND_EMAILS),
// DiscountCouponOn (attaches STRIPE_COUPON_ID), OverageBillingOn (replaces env OVERAGE_BILLING), SensorsOn (Swift poll).
// A failed read is NOT "off" and NOT "on": it is {ok:false} with every switch null, and every caller then does the safest thing (no Stripe object is created,
// the join is answered with a retry message, webhooks answer 500 so Stripe retries, no sensor poll). A missing (or empty) new column counts as OFF.
// Without the flow configured (env fallback, test hosts): PAYMENTS_REQUIRED / SEND_EMAILS / OVERAGE_BILLING from the environment, billing on, coupon on when configured, sensors on.

const yes = (v) => v === true || v === 1 || /^(1|true|yes)$/i.test(String(v ?? ''));
const FAIL_TTL = 5;   // a failed read is retried after 5 s, a good one after ttlSec
const BASE = ['PaymentsRequired', 'StripeBillingOn'];
export const NEW_COLUMNS = ['StripeEmailsOn', 'DiscountCouponOn', 'OverageBillingOn', 'SensorsOn'];
const KEYS = { PaymentsRequired: 'paymentsRequired', StripeBillingOn: 'stripeBillingOn', StripeEmailsOn: 'stripeEmailsOn', DiscountCouponOn: 'discountCouponOn', OverageBillingOn: 'overageBillingOn', SensorsOn: 'sensorsOn' };
const FAILED = Object.fromEntries(Object.values(KEYS).map(k => [k, null]));

/** -> async () => {ok, source:'list', paymentsRequired, stripeBillingOn, stripeEmailsOn, discountCouponOn, overageBillingOn, sensorsOn, missing, readAt}.
 *  On failure: ok false, every switch null, readAt = last good read (or null). `missing`: new columns absent or empty on the row (counted OFF). */
export function createSwitchSource({ bridge, nowSec, ttlSec = 60, log = () => {} }) {
  let cache, lastRead = null;
  const read = (cols) => bridge.query('AvenueFacilities', "FacilityId eq 'flavors-hyattsville'", cols, 1);
  return async function switches() {
    if (cache && nowSec() - cache.at < cache.ttl) return cache.value;
    let value, ttl = ttlSec;
    try {
      // [PROPOSED] SharePoint answers 400 when a $select names a column that does not exist yet: then read the two money columns alone and count the new ones OFF.
      // Only a 400 falls back; a network error, 429 or 5xx stays a failed read (fail closed), so a hiccup can never silently turn the coupon off.
      let rows;
      try { rows = await read([...BASE, ...NEW_COLUMNS]); }
      catch (e) { if (!/returned 400\b/.test(String(e?.message))) throw e; rows = await read(BASE); }
      const [row] = rows;
      if (!row) throw new Error('no facility row');
      lastRead = new Date(nowSec() * 1000).toISOString();
      const missing = NEW_COLUMNS.filter(c => row[c] === undefined || row[c] === null);
      value = { ok: true, source: 'list', ...Object.fromEntries(Object.entries(KEYS).map(([c, k]) => [k, yes(row[c])])), missing, readAt: lastRead };   // absent = No
    } catch (e) {
      log(`switches: read failed, failing closed (${String(e?.message || e).slice(0, 80)})`);
      value = { ok: false, source: 'list', ...FAILED, missing: [], readAt: lastRead }; ttl = FAIL_TTL;
    }
    cache = { at: nowSec(), ttl, value };
    return value;
  };
}

/** The switches as the host sees them now. `deps.switches` (list reader) when configured, else the environment fallback (pre-switch behaviour). */
export const getSwitches = async (deps) => deps.switches ? deps.switches()
  : { ok: true, source: 'env', paymentsRequired: deps.paymentsRequired !== false, stripeBillingOn: true, stripeEmailsOn: !!deps.sendEmails,
      discountCouponOn: !!deps.stripe?.couponStatus?.().couponConfigured, overageBillingOn: deps.overageBilling !== false, sensorsOn: true, missing: [], readAt: null };

export const RETRY = 'Try again in a minute: the payment settings could not be read, so nothing was created and nothing was charged.';
export const BILLING_OFF = 'Refused: Stripe billing is switched off by Flavors staff. Nothing was created in Stripe.';
export const COUPON_REFUSED = 'Refused: the discount switch is ON but the discount coupon could not be confirmed (not configured on the server, not 100% off forever, or Stripe unreachable). Nothing was created and nothing was charged.';

/** DiscountCouponOn ON: the configured coupon must exist and pass the 100%-forever guard before anything chargeable is created. -> refusal text or null. */
export async function couponRefusal(deps, sw) {
  if (!sw.discountCouponOn) return null;
  if (!deps.stripe?.couponStatus?.().couponConfigured) return COUPON_REFUSED;
  try { await deps.stripe.checkCoupon(deps.account); return null; } catch { return COUPON_REFUSED; }
}

/** May a send_invoice invoice be created (Stripe could e-mail it)? Test mode: yes. Live: StripeEmailsOn ON or STRIPE_EMAIL_SETTINGS_VERIFIED=1 (unchanged rule).
 *  Env fallback (no flow): the value mode.mjs computed from SEND_EMAILS. */
export const invoiceEmailsOk = (deps, sw) => sw.source === 'list' ? (!deps.live || !!sw.stripeEmailsOn || !!deps.emailSettingsVerified) : deps.invoiceEmailsOk !== false;

/** For the CLI scripts that create Stripe objects (--apply): throws unless billing is readable and ON. Returns the switches. */
export async function requireBillingOn(deps) {
  const s = await getSwitches(deps);
  if (!s.ok) throw new Error('refused: the StripeBillingOn switch could not be read');
  if (!s.stripeBillingOn) throw new Error('refused: StripeBillingOn is OFF (staff Settings), no Stripe object is created');
  return s;
}

const on = (v) => (v === null || v === undefined ? '?' : v ? 'ON' : 'off');
/** One log line with the effective switches (names and on/off only). */
export const switchesLine = (s) => `switches (${s.ok ? s.source : 'UNREADABLE: money fail-closed, new switches off'}): ${Object.entries(KEYS).map(([c, k]) => `${c} ${on(s[k])}`).join(', ')}${s.missing?.length ? `; columns missing (off): ${s.missing.join(', ')}` : ''}`;
