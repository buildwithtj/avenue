// Creates the Stripe prices for every plan on the connected account (test or live per the key; see mode.mjs). Dry run unless --apply. Re-runnable: existing lookup keys are skipped.
// Run on the server as root with the host env loaded (see README), e.g. `node catalog.mjs --apply`.
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { PLANS, lookupKey, resolvePlan, parseAmountCents, fixedPriceKey } from './plans.mjs';
import { stripeFromEnv, stripeMode, modeLine } from './mode.mjs';
import { requireBillingFromEnv } from './bridge.mjs';
import { parseCsv } from './import-members.mjs';
import { isFullCoupon } from './stripeClient.mjs';

export const COUPON_NAME = 'Avenue staging 100% off';
/** [PROPOSED] STRIPE_COUPON_ID: the coupon must exist on the connected account as 100% off forever. Retrieve first; create only when missing (with --apply);
 *  an existing coupon with other terms is reported and NEVER modified. Returns 'exists' | 'created' | 'missing' | 'mismatch'. Logs the id only. */
export async function ensureCoupon(stripe, account, couponId, apply, log = console.log) {
  let c;
  try { c = await stripe.get(`/coupons/${encodeURIComponent(couponId)}`, { expand: ['applies_to'] }, account); }
  catch (e) { if (!/returned 404/.test(e.message)) throw e; }
  if (c) {
    if (isFullCoupon(c)) { log(`coupon ${couponId} exists: percent_off 100, duration forever`); return 'exists'; }
    log(`coupon ${couponId} exists with DIFFERENT terms (percent_off ${c.percent_off ?? 'none'}, amount_off ${c.amount_off ?? 'none'}, duration ${c.duration}, valid ${c.valid}): not modified; the host refuses to start with it`);
    return 'mismatch';
  }
  log(`${apply ? 'create' : 'would create'} coupon ${couponId}: percent_off 100, duration forever`);
  if (!apply) return 'missing';
  const made = await stripe.post('/coupons', { id: couponId, percent_off: 100, duration: 'forever', name: COUPON_NAME }, account, `coupon-${couponId}`);
  log(`created coupon ${made.id}`);
  return 'created';
}

/** Fixed-amount prices for members whose sheet amount differs from the plan's list price (legacy members, odd Emerging-10/20 amounts). `rows` = the members CSV
 *  (columns planId, amount); behind config: only used when LEGACY_PRICES_CSV names a file. One price per plan and amount, any pay method. */
export function fixedPrices(rows = []) {
  const out = new Map();
  for (const r of rows) {
    const plan = resolvePlan(r.planId), cents = parseAmountCents(r.amount);
    if (!plan || !cents || cents === plan.priceCents || out.has(`${plan.planId}|${cents}`)) continue;
    out.set(`${plan.planId}|${cents}`, { lookup_key: fixedPriceKey(plan.planId, cents), nickname: `${plan.name} (fixed $${(cents / 100).toFixed(2)}, all methods)`, unit_amount: cents, planId: plan.planId, name: plan.name });
  }
  return [...out.values()];
}

/** The prices that should exist: [{lookup_key, nickname, unit_amount, planId, name}]. */
export const wanted = (rows = []) => [...PLANS.flatMap(p => (p.group === 'Legacy' ? [['Bank', p.priceCents]] : [['Bank', p.priceCents], ['Card', p.cardPriceCents]])
  .map(([m, cents]) => ({ lookup_key: lookupKey(p.planId, m), nickname: `${p.name} (${m === 'Card' ? 'card' : p.group === 'Legacy' ? 'all methods' : 'bank'})`, unit_amount: cents, planId: p.planId, name: p.name }))), ...fixedPrices(rows)];

export async function syncCatalog(stripe, account, apply, log = console.log, rows = []) {
  const all = wanted(rows);
  const have = new Set();
  for (let i = 0; i < all.length; i += 10) for (const p of await stripe.pricesByLookupKeys(account, all.slice(i, i + 10).map(w => w.lookup_key))) have.add(p.lookup_key);
  const missing = all.filter(w => !have.has(w.lookup_key));
  for (const w of missing) {
    log(`${apply ? 'create' : 'would create'} ${w.lookup_key} $${(w.unit_amount / 100).toFixed(2)}/month`);
    if (apply) await stripe.createPrice(account, { currency: 'usd', unit_amount: w.unit_amount, recurring: { interval: 'month' }, lookup_key: w.lookup_key, nickname: w.nickname,
      product_data: { name: `Avenue membership – ${w.name}`, metadata: { planId: w.planId } }, metadata: { planId: w.planId } }, `catalog-${w.lookup_key}`);
  }
  log(`${all.length - missing.length} already exist, ${missing.length} ${apply ? 'created' : 'missing (dry run)'}`);
  return missing;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const account = env.STRIPE_ACCOUNT || (env.ALLOWED_ACCOUNTS || '').split(',')[0];
  console.log(modeLine(stripeMode(env)));   // refuses a live key without STRIPE_LIVE_APPROVED=1; --apply on a live key creates LIVE prices
  if (process.argv.includes('--apply')) await requireBillingFromEnv(env);   // StripeBillingOn OFF (or unreadable): no price is created
  const stripe = stripeFromEnv(env), couponId = String(env.STRIPE_COUPON_ID || '').trim();
  if (couponId && await ensureCoupon(stripe, account, couponId, process.argv.includes('--apply')) === 'mismatch') process.exitCode = 1;
  await syncCatalog(stripe, account, process.argv.includes('--apply'), console.log, env.LEGACY_PRICES_CSV ? parseCsv(readFileSync(env.LEGACY_PRICES_CSV, 'utf8')) : []);
}
