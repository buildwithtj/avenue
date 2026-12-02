// Joining Flavors (ONB-01..03). Pure: validation, prices and the first-payment estimate shown before the member goes to
// Stripe's own checkout page. Nothing here is trusted: the host re-validates the plan and price from its own table and
// Stripe computes the real amount (Q-M5 default: prorated payment now up to the chosen day, then the full price on it).

import type { IPlan, PayMethod } from './contracts';
import { CARD_FEE_RATE, PLAN_PRICES } from './payments';

export interface IJoinInput {
  planId: string;
  businessName: string;
  contactName: string;
  phone: string;
  teamSize: number;
  collectionDay: number;
  payMethod: PayMethod | '';
}

export type JoinField = keyof IJoinInput;
/** Which fields each of the four steps owns (1 plan, 2 business, 3 collection day, 4 review and pay). */
export const STEP_FIELDS: JoinField[][] = [['planId'], ['businessName', 'contactName', 'phone', 'teamSize'], ['collectionDay'], ['payMethod']];

/** Sign-in gate (portal): no membership row and no earlier request of their own = Join; a past request without a row = inactive. After a member reset every row is gone, so the same sign-in lands on Join again. */
export function joinGate(hasMembershipRow: boolean, pastRequests: number): 'member' | 'join' | 'inactive' {
  return hasMembershipRow ? 'member' : pastRequests > 0 ? 'inactive' : 'join';
}

export const MOCK_JOIN_KEY: string = 'avenue.mockJoined';
interface IKv { getItem(k: string): string | null; removeItem(k: string): void }
/** The pilot-preview "I joined" flag lives in the browser, keyed to the sign-in e-mail. It only counts while payments are mocked and no real
 * membership row exists; when the build is real (mockAllowed false) or the row exists, the stale key is removed so a reset member sees Join. */
export function mockJoined(st: IKv | undefined, email: string, mockAllowed: boolean, hasMembershipRow?: boolean): boolean {
  try {
    if (!st) { return false; }
    if (!mockAllowed || hasMembershipRow === true) { st.removeItem(MOCK_JOIN_KEY); return false; }
    return !!email && st.getItem(MOCK_JOIN_KEY) === email;
  } catch { return false; }
}

/** Field -> message for every problem; empty object when valid. `plans` are the plans the member may choose. */
export function joinErrors(input: IJoinInput, plans: IPlan[], payment: boolean = true): Partial<Record<JoinField, string>> {
  const e: Partial<Record<JoinField, string>> = {};
  if (!plans.some(p => p.planId === input.planId && p.openToNew)) { e.planId = 'Choose one of the plans shown.'; }
  const len = (v: string): number => (v || '').trim().length;
  if (len(input.businessName) < 2 || len(input.businessName) > 120) { e.businessName = 'Enter your business name (2 to 120 characters).'; }
  if (len(input.contactName) < 2 || len(input.contactName) > 120) { e.contactName = 'Enter the contact person (2 to 120 characters).'; }
  const digits: string = (input.phone || '').replace(/[\s()+.-]/g, '');
  if (!/^\d{10,15}$/.test(digits)) { e.phone = 'Enter a phone number with 10 to 15 digits.'; }
  if (!Number.isInteger(input.teamSize) || input.teamSize < 1 || input.teamSize > 50) { e.teamSize = 'Team size must be a whole number from 1 to 50.'; }
  if (payment && (!Number.isInteger(input.collectionDay) || input.collectionDay < 1 || input.collectionDay > 15)) { e.collectionDay = 'Choose a payment day from the 1st to the 15th.'; }
  if (payment && input.payMethod !== 'Bank' && input.payMethod !== 'Card') { e.payMethod = 'Choose bank account or card.'; }
  return e;
}

/** Problems that block leaving step `step` (0-based). */
export function stepErrors(step: number, input: IJoinInput, plans: IPlan[]): string[] {
  const e = joinErrors(input, plans);
  return (STEP_FIELDS[step] || []).map(f => e[f]).filter((m): m is string => !!m);
}

/** What the host receives (trimmed). Identity is NOT in it: the host takes the item author. */
export function toJoinPayload(input: IJoinInput, payment: boolean = true): Record<string, unknown> {
  const base: Record<string, unknown> = {
    planId: input.planId, businessName: input.businessName.trim(), contactName: input.contactName.trim(), phone: input.phone.trim(),
    teamSize: input.teamSize
  };
  // PaymentsRequired OFF: no payment day or method is asked, so none is sent; paymentsRequired:false tells a flow what the member saw.
  return payment ? { ...base, collectionDay: input.collectionDay, payMethod: input.payMethod } : { ...base, paymentsRequired: false };
}

/** Monthly price for the chosen method: bank = list price, card = list + 3% (legacy: fee already included). */
export function planPriceCents(plan: IPlan, method: PayMethod | ''): number | undefined {
  return method === 'Bank' ? plan.priceCents : plan.cardPriceCents;
}

/** Plan rows from AvenuePlans, falling back to the client sheet for empty price fields. Unknown plans keep undefined prices. */
export function planFromSheet(planId: string, name: string): Pick<IPlan, 'group' | 'monthlyHours' | 'extraHourRate' | 'priceCents' | 'cardPriceCents' | 'openToNew'> {
  const key: string = planId.trim().toLowerCase();
  const p = PLAN_PRICES[key] || PLAN_PRICES[name.trim().toLowerCase()];
  const legacy: boolean = /^legacy/i.test(key) || /^legacy/i.test(name);
  const group = legacy ? 'Legacy' : /mobile kitchen/i.test(key + ' ' + name) ? 'Mobile Kitchen' : 'Emerging';
  if (!p) { return { group, openToNew: !legacy }; }
  const cents: number = Math.round(p.price * 100);
  return { group, monthlyHours: p.hours, extraHourRate: p.rate, priceCents: cents, cardPriceCents: p.feeIncluded ? cents : Math.round(cents * (1 + CARD_FEE_RATE)), openToNew: !legacy };
}

/** The open plans from the sheet, for when AvenuePlans has none yet. */
export function sheetPlans(): IPlan[] {
  return Object.keys(PLAN_PRICES).map(k => {
    const name: string = k.replace(/(^|[\s-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
    return { planId: k, name, ...planFromSheet(k, k) };
  }).filter(p => p.openToNew);
}

const pad = (n: number): string => (n < 10 ? '0' : '') + n;

/** Same day `n` months later (day is at most 15, so it always exists). */
export function addMonths(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const t: number = (m - 1) + n;
  return `${y + Math.floor(t / 12)}-${pad((((t % 12) + 12) % 12) + 1)}-${pad(d)}`;
}

/** First renewal: the next `day` strictly after today (Stripe needs the anchor in the future). */
export function anchorYmd(day: number, todayYmd: string): string {
  const [y, m, d] = todayYmd.split('-').map(Number);
  const thisMonth: string = `${y}-${pad(m)}-${pad(day)}`;
  return d < day ? thisMonth : addMonths(thisMonth, 1);
}

export interface IFirstPayment { anchorYmd: string; prorationCents: number; charges: string[] }

/** ESTIMATE of today's prorated payment and the next three full charge dates, by the server's rule (integration-host bridge.mjs
 * nextAnchor): the anchor is the chosen day at 12:00 UTC, in this UTC month unless that is less than an hour away, else next month;
 * Stripe prorates by the time left to the anchor over the month ending at it (to the second, not whole days). */
export function firstPaymentPreview(monthlyCents: number, day: number, nowMs: number): IFirstPayment {
  const n: Date = new Date(nowMs);
  let a: number = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), day, 12);
  if (a <= nowMs + 3600000) { a = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, day, 12); }
  const an: Date = new Date(a);
  const prev: number = Date.UTC(an.getUTCFullYear(), an.getUTCMonth() - 1, day, 12);
  const anchor: string = an.toISOString().slice(0, 10);
  return { anchorYmd: anchor, prorationCents: Math.round(monthlyCents * Math.min(1, (a - nowMs) / (a - prev))), charges: [anchor, addMonths(anchor, 1), addMonths(anchor, 2)] };
}
