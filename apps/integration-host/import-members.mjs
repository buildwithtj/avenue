// Existing members for January billing (ONB-05, Q-21). CSV header: email,businessName,planId,collectionDay,payMethod[,amount] (no quoted commas).
// planId may be the member sheet's label ("Legacy: Launch", "Legacy- Mobile Kitchen- 10A", "Emerging-10"). `amount` (dollars per month) is optional: when it differs from the
// plan's list price a fixed-amount price is used (catalog.mjs creates it from the same CSV via LEGACY_PRICES_CSV). Subscriptions are send_invoice: in live mode the script refuses
// to --apply unless customer e-mail is allowed or the Stripe invoice e-mail settings are confirmed off (mode.mjs invoiceEmailsOk).
// Dry run unless --apply. Per member: Stripe customer + subscription (send_invoice, 7 days to pay, anchored to their day in January 2027, no proration)
// on the connected account, then AvenueMembers Active / Current through the bridge. Idempotency keys make a re-run safe within Stripe's 24 h window.
// Run on the server with the host env loaded (see README): `node import-members.mjs members.csv [--apply]`.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolvePlan, memberLookupKey, parseAmountCents } from './plans.mjs';
import { stripeFromEnv, stripeMode, modeLine } from './mode.mjs';
import { bridgeFromEnv, requireBillingFromEnv, FACILITY } from './bridge.mjs';
import { invoiceEmailsOk } from './switches.mjs';

export function parseCsv(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/).map(l => l.split(',').map(c => c.trim()));
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function checkRow(r) {
  const email = String(r.email || '').toLowerCase(), day = Number(r.collectionDay), plan = resolvePlan(r.planId), amountCents = parseAmountCents(r.amount);
  const errors = [];
  if (Number.isNaN(amountCents)) errors.push('amount');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email');
  if (!plan) errors.push('planId');
  if (!Number.isInteger(day) || day < 1 || day > 15) errors.push('collectionDay');
  if (r.payMethod !== 'Bank' && r.payMethod !== 'Card') errors.push('payMethod');
  if (!r.businessName) errors.push('businessName');
  return { email, day, plan, amountCents, errors };
}

export async function importMembers(rows, { stripe, bridge, account, apply, log = console.log, invoiceEmailsOk = true }) {
  if (apply && !invoiceEmailsOk) throw new Error('refused: send_invoice subscriptions can be e-mailed by Stripe; set SEND_EMAILS=1 or confirm the Stripe invoice e-mail settings are off (STRIPE_EMAIL_SETTINGS_VERIFIED=1)');
  let ok = 0;
  for (const r of rows) {
    const { email, day, plan, amountCents, errors } = checkRow(r);
    if (errors.length) { log(`skip ${r.email || '(no email)'}: bad ${errors.join(', ')}`); continue; }
    const key = memberLookupKey(plan.planId, r.payMethod, amountCents);
    log(`${apply ? 'import' : 'would import'} ${email} ${plan.name} day ${day} ${key}`);
    ok++;
    if (!apply) continue;
    const [price] = await stripe.pricesByLookupKeys(account, [key]);
    if (!price) throw new Error(`no Stripe price ${key}: run catalog.mjs --apply first (with LEGACY_PRICES_CSV for fixed amounts)`);
    const customer = (await stripe.customersByEmail(account, email))[0] || await stripe.createCustomer(account, { email, name: r.businessName, metadata: { source: 'import' } }, `import-${email}-customer`);
    const s = await stripe.createSubscription(account, {
      customer: customer.id, items: [{ price: price.id }], collection_method: 'send_invoice', days_until_due: 7,
      billing_cycle_anchor: Date.UTC(2027, 0, day, 12) / 1000, proration_behavior: 'none', metadata: { planId: plan.planId, payMethod: r.payMethod, source: 'import' }
    }, `import-${email}-subscription`);
    await bridge.upsert('AvenueMembers', 'MemberId', email, { FacilityId: FACILITY, MemberId: email, BusinessName: r.businessName, PlanId: plan.planId, CollectionDay: day,
      Status: 'Active', StripeCustomerId: customer.id, SubscriptionId: s.id, PayMethod: r.payMethod, PaymentStatus: 'Current' });
  }
  log(`${ok} of ${rows.length} rows ${apply ? 'imported' : 'valid (dry run)'}`);
  return ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env, file = process.argv[2];
  if (!file) { console.error('usage: node import-members.mjs members.csv [--apply]'); process.exit(2); }
  const m = stripeMode(env); console.log(modeLine(m));
  const sw = process.argv.includes('--apply') ? await requireBillingFromEnv(env) : undefined;   // StripeBillingOn OFF (or unreadable): no customer or subscription is created
  const list = sw?.source === 'list';   // staff switches StripeEmailsOn / DiscountCouponOn decide; env SEND_EMAILS / always-coupon only without the facilities flow
  await importMembers(parseCsv(readFileSync(file, 'utf8')), {
    invoiceEmailsOk: list ? invoiceEmailsOk({ live: m.live, emailSettingsVerified: m.emailSettingsVerified }, sw) : m.invoiceEmailsOk,
    stripe: stripeFromEnv(env, fetch, list ? async () => sw.discountCouponOn : undefined), bridge: bridgeFromEnv(env, fetch).bridge,
    account: env.STRIPE_ACCOUNT || (env.ALLOWED_ACCOUNTS || '').split(',')[0], apply: process.argv.includes('--apply')
  });
}
