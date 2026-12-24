// What the profile drawer shows, as plain data (see docs/PROFILE_DRAWER_PLAN.md). Pure: no React, no fetching, no invented values.
// Order is fixed: needs attention, at a glance, account destinations, getting started. A row is left out when its module is off or its data is unknown.

import type { DocType, IMyDocumentSubmission, IMyFlag, IMyMembership, IMyRequest, IPlan } from './contracts';
import { actionItems, hoursSummary } from './home';
import { hoursUsed } from './booking';
import { onboarding, requiredRows, requiredSummary, type IOnboarding } from './compliance';
import { requiredTypesFor, type RequiredEntry } from './onboardingDocs';
import { dueInfo, paymentEstimate } from './payments';
import { memberPlan } from './plans';
import { formatCents, isOverdue } from './billing';
import type { TabKey } from '../webparts/avenuePortal/components/AvenuePortal';

function ord(n: number): string { const t: number = n % 100; return `${n}${t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`; }

export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

export interface IProfileRow { key: string; label: string; detail?: string; tone?: Tone; target: TabKey }
export interface IGlance { key: 'hours' | 'payment' | 'balance'; label: string; value: string; note?: string; tone?: Tone }
export interface IProfileModel { attention: IProfileRow[]; glance: IGlance[]; account: IProfileRow[]; help: IProfileRow[]; onboarding?: IOnboarding }

export interface IProfileInput {
  membership?: IMyMembership;
  requests: IMyRequest[];
  documents: IMyDocumentSubmission[];
  flags: IMyFlag[];
  /** Active AvenueRequiredDocTypes rows; undefined when the read failed. */
  required?: RequiredEntry[];
  timeZone: string;
  /** Facility-local YYYY-MM-DD. */
  todayYmd: string;
  now: Date;
  /** Whether a screen is in this release (the portal's tabOn). */
  on: (tab: TabKey) => boolean;
  /** Cents owed on open invoices, or 'not-connected' when the invoice list cannot be read. */
  balance: number | 'not-connected';
  /** Staff have answered the newest message of a conversation the member has not followed up (see support.ts). */
  replyWaiting?: boolean;
  /** AvenuePlans rows (listPlans), so Next payment is the same estimate as Billing. */
  plans?: IPlan[];
  /** Reads that failed ('membership', 'requests', 'documents'): said so, never shown as empty. */
  failed?: string[];
  /** Facility switch DiscountCouponOn (100% coupon: estimate $0, as on Billing). */
  discountOn?: boolean;
}

const MAX_ATTENTION = 3;

function nextBookingText(requests: IMyRequest[], now: Date, timeZone: string): string | undefined {
  const next: IMyRequest | undefined = requests
    .filter(r => r.status === 'Approved' && Date.parse(r.startUtc) > now.getTime())
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))[0];
  return next ? new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(next.startUtc)) : undefined;
}

export function profileModel(i: IProfileInput): IProfileModel {
  const lost = (...what: string[]): boolean => what.some(w => (i.failed || []).indexOf(w) >= 0);
  const attention: IProfileRow[] = lost('membership', 'requests', 'documents') ? [] : actionItems(i.documents, i.requests, i.todayYmd, i.flags, requiredTypesFor(i.required, i.membership))
    .filter(a => a.target === 'documents' ? i.on('documents') : i.on('bookings'))
    .sort((a, b) => rank(a.kind) - rank(b.kind))
    .slice(0, MAX_ATTENTION)
    .map(a => ({ key: a.key, label: a.title, detail: a.consequence, tone: (a.kind === 'compliance-hold' || a.kind === 'document-expired') ? 'bad' : 'warn', target: a.target } as IProfileRow));
  if (i.on('billing') && i.membership && isOverdue(i.membership.paymentStatus)) {
    attention.unshift({ key: 'payment-overdue', label: 'Payment overdue', detail: 'Reservations are paused until the payment is made.', tone: 'bad', target: 'billing' });
    attention.splice(MAX_ATTENTION);
  }

  const glance: IGlance[] = [];
  const m: IMyMembership | undefined = i.membership;
  const used: number = hoursUsed(i.requests, i.timeZone, i.now, m && m.hoursByPeriod);
  const h = hoursSummary(used, m && m.monthlyHours);
  if (i.on('bookings') || i.on('billing')) {
    glance.push(lost('membership', 'requests')
      ? { key: 'hours', label: 'Hours This Month', value: 'Not available', note: 'Your hours could not be loaded', tone: 'muted' }
      : h.allowance === undefined
      ? { key: 'hours', label: 'Hours This Month', value: `${h.used} h`, note: 'Membership hours not set yet' }
      : { key: 'hours', label: h.over > 0 ? 'Hours This Month' : 'Remaining Hours', value: h.over > 0 ? `${h.over} h over` : `${h.left} h`, note: `${h.used} of ${h.allowance} h used`, tone: h.over > 0 ? 'bad' : 'ok' });
  }
  if (i.on('billing')) {
    // Same estimate as Billing's Next payment: plan + extra hours x rate (+ card fee), minus the discount when it is on.
    const plan: IPlan | undefined = memberPlan(m, i.plans || []);
    const c = plan && plan.priceCents !== undefined ? paymentEstimate(plan.priceCents, plan.cardPriceCents, h.over, plan.extraHourRate, m && m.payMethod, i.discountOn === true) : undefined;
    const d = m && m.collectionDay !== undefined ? dueInfo(m.collectionDay, i.todayYmd) : undefined;
    // Payment day always comes from the membership record (CollectionDay), with or without a known price.
    const dueText: string | undefined = d ? `Due ${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${d.dueYmd}T12:00:00Z`))}` : undefined;
    glance.push(lost('membership', 'requests')
      ? { key: 'payment', label: 'Next Payment', value: 'Not available', note: 'Your plan could not be loaded', tone: 'muted' }
      : c
      ? { key: 'payment', label: 'Next Payment', value: formatCents(c.totalCents), note: dueText || 'Due date not set yet' }
      : { key: 'payment', label: 'Next Payment', value: dueText || 'Not set yet', note: dueText ? 'Amount shown once Flavors Culinary Hub | Hyattsville confirms your plan' : 'Due date not set yet', tone: 'muted' });
    glance.push(i.balance === 'not-connected'
      ? { key: 'balance', label: 'Balance Due', value: 'Not available', note: 'Invoices could not be loaded', tone: 'muted' }
      : { key: 'balance', label: 'Balance Due', value: formatCents(i.balance), tone: i.balance > 0 ? 'warn' : 'ok' });
  }

  const required: DocType[] = requiredTypesFor(i.required, i.membership);
  // Same computation as the Documents page and Home.
  const reqRows = requiredRows(required, i.documents, i.todayYmd);
  const reqN = requiredSummary(reqRows);
  const docsNeed: boolean = reqN.missing + reqN.expired > 0;
  const next: string | undefined = nextBookingText(i.requests, i.now, i.timeZone);
  const account: IProfileRow[] = [];
  const add = (tab: TabKey, row: Omit<IProfileRow, 'target'>): void => { if (i.on(tab)) { account.push({ ...row, target: tab }); } };
  add('membership', { key: 'membership', label: 'Membership', detail: m && m.planName ? `${m.planName}${m.collectionDay !== undefined ? `, monthly payment due on the ${ord(m.collectionDay)}` : ''}` : undefined });
  add('documents', { key: 'documents', label: 'Documents', detail: lost('documents', 'membership') ? 'Could not be loaded' : `${reqN.current} of ${reqRows.length} current`, tone: docsNeed && !lost('documents', 'membership') ? 'warn' : undefined });
  add('billing', { key: 'billing', label: 'Billing', detail: m && m.collectionDay !== undefined ? `Monthly payment due on the ${ord(m.collectionDay)}` : lost('membership') ? 'Could not be loaded' : 'Due date not set yet' });
  add('bookings', { key: 'bookings', label: 'My Reservations', detail: next ? `Next: ${next}` : undefined });
  add('checkin', { key: 'checkin', label: 'Check-In/Check-Out' });
  add('events', { key: 'events', label: 'Events', detail: 'Reserve the entire facility for a private event' });
  add('storage', { key: 'storage', label: 'Storage', detail: 'Fridge, freezer and dry storage on request' });
  add('team', { key: 'team', label: 'My Team', detail: 'Names for the wellness check' });
  const help: IProfileRow[] = [];
  if (i.on('support')) { help.push({ key: 'support', label: 'Messages', detail: i.replyWaiting ? 'Reply received' : 'Ask a question or report a problem', tone: i.replyWaiting ? 'warn' : undefined, target: 'support' }); }

  const ob: IOnboarding | undefined = m && i.on('documents') ? onboarding(m, i.documents, required, i.todayYmd) : undefined;
  return { attention, glance, account, help, onboarding: ob && !ob.complete ? ob : undefined };
}

function rank(kind: string): number {
  return ({ 'compliance-hold': 0, 'document-expired': 1, 'compliance-info': 2, 'document-expiring': 3, 'onboarding-docs': 4, 'cancel-pending': 5 } as Record<string, number>)[kind] ?? 9;
}
