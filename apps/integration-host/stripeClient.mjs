// Minimal Stripe REST client. A live key is refused at construction unless the caller passes allowLive: true, which only mode.mjs does,
// after STRIPE_LIVE_APPROVED=1 and the live-readiness checks (docs/GO_LIVE_RUNBOOK_29NOV.md). Test keys always work.
// `fetch` is injected. Direct charges: member objects live ON the connected account (Stripe-Account header).

/** {a:{b:[{c:1}]}} -> {'a[b][0][c]': '1'}; undefined/null dropped. */
export function flat(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') flat(v, key, out); else out[key] = String(v);
  }
  return out;
}

/** Removes anything that looks like a Stripe key, webhook secret, bearer token or a 13-19 digit run (card number) from a log line or error text. */
export const redact = (s) => String(s)
  .replace(/\b(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9]+/g, '[key]').replace(/\bwhsec_[A-Za-z0-9]+/g, '[whsec]')
  .replace(/Bearer\s+[A-Za-z0-9._~+\/=-]+/gi, 'Bearer [token]').replace(/\b(?:\d[ -]?){13,19}\b/g, '[digits]');

/** Terms a coupon must have to be attached ([PROPOSED] staging 100% off): 100 percent, forever, valid, no product restriction. */
export const isFullCoupon = (c) => c?.percent_off === 100 && c.duration === 'forever' && c.valid !== false && !(c.applies_to?.products?.length);

/** `couponOn` (optional): async () => boolean, the staff switch DiscountCouponOn (throws when unreadable: nothing is created). Without it a configured coupon always applies. */
export function createStripeClient({ secretKey, fetch, allowLive = false, apiVersion, couponId, couponOn }) {
  const k = String(secretKey || '');
  if (!/^(sk|rk)_test_[A-Za-z0-9]+$/.test(k) && !(allowLive === true && /^(sk|rk)_live_[A-Za-z0-9]+$/.test(k))) throw new Error('stripe: only test-mode keys are accepted');
  async function call(method, path, params, account, idempotencyKey) {
    const qs = new URLSearchParams(flat(params)).toString();
    const res = await fetch(`https://api.stripe.com/v1${path}${method === 'GET' && qs ? `?${qs}` : ''}`, {
      method,
      headers: {
        authorization: `Bearer ${secretKey}`, 'content-type': 'application/x-www-form-urlencoded',
        ...(apiVersion ? { 'stripe-version': apiVersion } : {}), ...(account ? { 'stripe-account': account } : {}), ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {})
      },
      ...(method === 'GET' ? {} : { body: qs })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`stripe: ${path} returned ${res.status}${body?.error?.code ? ` (${body.error.code})` : ''}${body?.error?.message ? `: ${redact(body.error.message).slice(0, 200)}` : ''}`);   // never echo the key or full body
    return body;
  }
  const post = (path, params, account, key) => call('POST', path, params, account, key);
  const get = (path, params, account) => call('GET', path, params, account);
  const del = (path, account) => call('DELETE', path, {}, account);
  // [PROPOSED] STRIPE_COUPON_ID: every object that can produce a charge carries the coupon, and only after the coupon on that account was retrieved and is
  // 100% off forever (fail closed: a wrong, missing or unreadable coupon creates nothing). A good check is cached per account; a failed one is retried next call.
  const couponOk = new Map();
  let couponPercentOff = null;
  async function checkCoupon(account) {
    if (couponOk.has(account)) return;
    let c;
    try { c = await get(`/coupons/${encodeURIComponent(couponId)}`, { expand: ['applies_to'] }, account); }
    catch (e) { throw Object.assign(new Error(`coupon check failed, nothing created: ${e.message}`), { definitive: /returned 404/.test(e.message) }); }
    couponPercentOff = c?.percent_off ?? null;
    if (!isFullCoupon(c)) throw Object.assign(new Error(`coupon ${couponId} is not 100% off forever on this account (percent_off ${c?.percent_off ?? 'none'}, duration ${c?.duration ?? 'none'}): refusing to create a Stripe object`), { definitive: true });
    couponOk.set(account, true);
  }
  // DiscountCouponOn OFF = no coupon (plan price). ON without a configured coupon = refuse: never charge full price while staff believe the discount is on.
  const couponWanted = async () => {
    const want = couponOn ? await couponOn() : !!couponId;
    if (want && !couponId) throw new Error('coupon switch is ON but STRIPE_COUPON_ID is not configured: refusing to create a Stripe object');
    return want;
  };
  const withCoupon = async (account, params) => { if (!(await couponWanted())) return params; await checkCoupon(account); return { ...params, discounts: [{ coupon: couponId }] }; };
  return {
    get, post, checkCoupon: couponId ? checkCoupon : async () => {},
    couponStatus: () => ({ couponConfigured: !!couponId, couponPercentOff: couponId ? couponPercentOff : null }),
    // Connect (facility.mjs): a platform-level call (no Stripe-Account header). The key's mode decides test or live; a live key exists here only in approved live mode.
    createAccount: (params, key) => post('/accounts', params, undefined, key),
    retrieveAccount: (id) => get(`/accounts/${encodeURIComponent(id)}`),
    createAccountLink: (account, refreshUrl, returnUrl) => post('/account_links', { account, refresh_url: refreshUrl, return_url: returnUrl, type: 'account_onboarding' }),
    createInvoiceItem: async (account, { customer, amountCents, currency = 'usd', description, invoice, metadata }, key) =>
      post('/invoiceitems', await withCoupon(account, { customer, amount: Math.round(amountCents), currency, description, invoice, metadata }), account, key),
    pricesByLookupKeys: async (account, keys) => (await get('/prices', { lookup_keys: keys, active: true, limit: 100 }, account)).data || [],
    createPrice: (account, params, key) => post('/prices', params, account, key),
    createCheckoutSession: async (account, params) => {
      if (!(await couponWanted())) return post('/checkout/sessions', params, account);
      const { allow_promotion_codes, ...rest } = params;   // Stripe refuses discounts together with allow_promotion_codes
      return post('/checkout/sessions', await withCoupon(account, { ...rest, ...(rest.mode === 'subscription' ? { payment_method_collection: 'if_required' } : {}) }), account);   // $0 due: no card asked
    },
    /** Closes an unpaid checkout page. -> false when it was already paid. */
    expireCheckoutSession: async (account, id) => {
      try { await post(`/checkout/sessions/${encodeURIComponent(id)}/expire`, {}, account); return true; }
      catch { return (await get(`/checkout/sessions/${encodeURIComponent(id)}`, {}, account)).status !== 'complete'; }
    },
    createPortalSession: (account, customer, returnUrl) => post('/billing_portal/sessions', { customer, return_url: returnUrl }, account),
    customersByEmail: async (account, email) => (await get('/customers', { email, limit: 10 }, account)).data || [],
    createCustomer: (account, params, key) => post('/customers', params, account, key),
    createInvoice: async (account, params, key) => post('/invoices', await withCoupon(account, params), account, key),
    finalizeInvoice: (account, id) => post(`/invoices/${encodeURIComponent(id)}/finalize`, {}, account),
    cancelAtPeriodEnd: (account, subId) => post(`/subscriptions/${encodeURIComponent(subId)}`, { cancel_at_period_end: true }, account),
    createSubscription: async (account, params, key) => post('/subscriptions', await withCoupon(account, params), account, key),
    // test-data reset only (bridge ResetMemberStripe, refused in live mode): the subscriptions of a customer (any status), cancel one now, delete a customer
    subscriptionsByCustomer: async (account, customer) => (await get('/subscriptions', { customer, status: 'all', limit: 100 }, account)).data || [],
    cancelSubscriptionNow: (account, subId) => del(`/subscriptions/${encodeURIComponent(subId)}`, account),
    deleteCustomer: (account, id) => del(`/customers/${encodeURIComponent(id)}`, account)
  };
}
