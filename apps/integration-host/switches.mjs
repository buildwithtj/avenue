// Staff switches (docs/CONTRACT_30NOV.md): `PaymentsRequired` and `StripeBillingOn` on the AvenueFacilities row are the authority, read through the
// read-only SharePoint bridge flow SP_BRIDGE_FACILITIES and cached for at most 60 s. A failed read is NOT "off" and NOT "on": it is {ok:false}, and every
// caller then does the safest thing (no Stripe object is created, the join is answered with a retry message, webhooks answer 500 so Stripe retries).
// Without the flow configured (env fallback, test hosts): PAYMENTS_REQUIRED from the environment, billing on (the pre-30-Nov behaviour).

const yes = (v) => v === true || v === 1 || /^(1|true|yes)$/i.test(String(v ?? ''));
const FAIL_TTL = 5;   // a failed read is retried after 5 s, a good one after ttlSec

/** -> async () => {ok, source:'list', paymentsRequired, stripeBillingOn, readAt}. On failure: ok false, both null, readAt = last good read (or null). */
export function createSwitchSource({ bridge, nowSec, ttlSec = 60, log = () => {} }) {
  let cache, lastRead = null;
  return async function switches() {
    if (cache && nowSec() - cache.at < cache.ttl) return cache.value;
    let value, ttl = ttlSec;
    try {
      const [row] = await bridge.query('AvenueFacilities', "FacilityId eq 'flavors-hyattsville'", ['PaymentsRequired', 'StripeBillingOn'], 1);
      if (!row) throw new Error('no facility row');
      lastRead = new Date(nowSec() * 1000).toISOString();
      value = { ok: true, source: 'list', paymentsRequired: yes(row.PaymentsRequired), stripeBillingOn: yes(row.StripeBillingOn), readAt: lastRead };   // absent column = No (the default)
    } catch (e) {
      log(`switches: read failed, failing closed (${String(e?.message || e).slice(0, 80)})`);
      value = { ok: false, source: 'list', paymentsRequired: null, stripeBillingOn: null, readAt: lastRead }; ttl = FAIL_TTL;
    }
    cache = { at: nowSec(), ttl, value };
    return value;
  };
}

/** The switches as the host sees them now. `deps.switches` (list reader) when configured, else the environment fallback. */
export const getSwitches = async (deps) => deps.switches ? deps.switches()
  : { ok: true, source: 'env', paymentsRequired: deps.paymentsRequired !== false, stripeBillingOn: true, readAt: null };

export const RETRY = 'Try again in a minute: the payment settings could not be read, so nothing was created and nothing was charged.';
export const BILLING_OFF = 'Refused: Stripe billing is switched off by Flavors staff. Nothing was created in Stripe.';

/** For the CLI scripts that create Stripe objects (--apply): throws unless billing is readable and ON. */
export async function requireBillingOn(deps) {
  const s = await getSwitches(deps);
  if (!s.ok) throw new Error('refused: the StripeBillingOn switch could not be read');
  if (!s.stripeBillingOn) throw new Error('refused: StripeBillingOn is OFF (staff Settings), no Stripe object is created');
}
