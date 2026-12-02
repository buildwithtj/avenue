// Stripe mode switch (docs/GO_LIVE_RUNBOOK_29NOV.md). The key prefix decides the mode; a live key needs an explicit STRIPE_LIVE_APPROVED=1 AND a
// complete live configuration, otherwise the host refuses to start (fail closed). Customer e-mail, the coupon and overage billing are staff switches (switches.mjs);
// SEND_EMAILS / OVERAGE_BILLING below are only the fallback when the facilities flow is not configured.
// Nothing here reads a key value into a message: errors name the setting, never the secret.
import { createStripeClient } from './stripeClient.mjs';
export { redact } from './stripeClient.mjs';

/** Throwaway hostnames that cannot be a production webhook / checkout origin. */
const TEST_ONLY_HOST = /(^|\.)(sslip\.io|nip\.io|traefik\.me|localhost|local|test|example\.(com|org|net))$|^\d{1,3}(\.\d{1,3}){3}$|^\[/i;

function httpsOrigin(v) {
  try { const u = new URL(v); return u.protocol === 'https:' && !TEST_ONLY_HOST.test(u.hostname); } catch { return false; }
}

/** -> {mode: 'off'|'test'|'live', live, sendEmails, invoiceEmailsOk, overageBilling}. Throws one Error listing every problem when a live key is not fully approved. */
export function stripeMode(env = {}) {
  const key = String(env.STRIPE_SECRET_KEY || '');
  const sendEmails = env.SEND_EMAILS === '1';
  const emailSettingsVerified = env.STRIPE_EMAIL_SETTINGS_VERIFIED === '1';
  const base = { sendEmails, emailSettingsVerified, coupon: !!String(env.STRIPE_COUPON_ID || '').trim() };   // [PROPOSED] 100%-off coupon on every chargeable object (stripeClient.mjs); same rules in test and live
  if (!key) return { mode: 'off', live: false, ...base, invoiceEmailsOk: true, overageBilling: env.OVERAGE_BILLING !== '0' };
  if (/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key)) return { mode: 'test', live: false, ...base, invoiceEmailsOk: true, overageBilling: env.OVERAGE_BILLING !== '0' };
  if (!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key)) throw new Error('STRIPE_SECRET_KEY is not a Stripe test or live secret/restricted key: refusing to start');
  const p = [];
  if (env.STRIPE_LIVE_APPROVED !== '1') p.push('STRIPE_LIVE_APPROVED=1 is not set');
  if (!/^whsec_[A-Za-z0-9]+$/.test(String(env.STRIPE_WEBHOOK_SECRET || ''))) p.push('STRIPE_WEBHOOK_SECRET (the LIVE destination signing secret) is missing or malformed');
  const allowed = String(env.ALLOWED_ACCOUNTS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.length) p.push('ALLOWED_ACCOUNTS is empty (the live connected account id is required)');
  if (!env.STRIPE_ACCOUNT || (allowed.length && !allowed.includes(env.STRIPE_ACCOUNT))) p.push('STRIPE_ACCOUNT must be set and listed in ALLOWED_ACCOUNTS');
  if (!env.BRIDGE_KEY) p.push('BRIDGE_KEY is not set');
  if (!httpsOrigin(env.PUBLIC_BASE_URL)) p.push('PUBLIC_BASE_URL must be an https URL on a real client-owned domain (not sslip.io, nip.io, an IP or localhost)');
  if (!httpsOrigin(env.PORTAL_URL)) p.push('PORTAL_URL must be an https URL on a real domain');
  // The staff switches (PaymentsRequired, StripeBillingOn) are the authority and are read through this flow; PAYMENTS_REQUIRED is then ignored. A live host without it would have no staff off-switch.
  if (!env.SP_BRIDGE_FACILITIES) p.push('SP_BRIDGE_FACILITIES (the read-only flow for the staff PaymentsRequired / StripeBillingOn switches) is not set');
  if (p.length) throw new Error(`live Stripe mode refused: ${p.join('; ')}`);
  return { mode: 'live', live: true, ...base, invoiceEmailsOk: sendEmails || emailSettingsVerified, overageBilling: env.OVERAGE_BILLING === '1' };
}

/** Stripe client for the host and the scripts (catalog, pmconfig, import-members): the key's mode is checked by stripeMode first. */
export function stripeFromEnv(env, fetchImpl = fetch, couponOn) {
  const m = stripeMode(env);
  return createStripeClient({ secretKey: env.STRIPE_SECRET_KEY, fetch: fetchImpl, allowLive: m.live, apiVersion: env.STRIPE_API_VERSION || undefined, couponId: String(env.STRIPE_COUPON_ID || '').trim() || undefined, couponOn });
}

/** fetch with a hard timeout so a hung Stripe, Swift or flow call cannot freeze a request or the sensor poll (which skips while one is running). */
export const withTimeout = (fetchImpl, ms = 20000) => (url, opts = {}) => fetchImpl(url, { signal: AbortSignal.timeout(ms), ...opts });

/** One start-up line: mode and switches only, never a key. */
export const modeLine = (m) => `stripe mode=${m.mode}${m.live ? ' (LIVE, real charges)' : ''}${m.coupon ? '; 100% coupon configured (attached while DiscountCouponOn is ON)' : '; no coupon configured'}`;
