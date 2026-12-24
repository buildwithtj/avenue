// Membership plans for the member's own pages (My membership, Billing). Pure. Nothing here charges anyone or changes a plan:
// a plan change is a support message Flavors acts on (no proration or start date is invented; Q-R2).
import type { IMyMembership, IMyRequest, IMySupportMessage, IPlan, PlanGroup } from './contracts';
import { planFromSheet } from './join';
import { localDay } from './calendar';
import { formatCents } from './billing';
import { groupThreads, threadStatus, type IThread, type ISupportInput } from './support';

/** Every plan-change message's subject starts with this (planChangeMessage); openPlanChange looks for it. */
export const PLAN_CHANGE_SUBJECT: string = 'Plan change request:';

/**
 * The member's plan as a plan record: the AvenuePlans row from listPlans when it is there, otherwise the membership's own plan
 * row (name, hours, rate, prices; e.g. legacy plans listPlans never returns). FALLBACK: a value that row leaves empty comes from
 * the client sheet (join.ts PLAN_PRICES), display only; the host charges from AvenuePlans and Stripe, never from this.
 */
export function memberPlan(m: IMyMembership | undefined, plans: IPlan[]): IPlan | undefined {
  if (!m || !m.planId) { return undefined; }
  const found: IPlan | undefined = plans.filter(p => p.planId === m.planId)[0];
  // Shown to members: a plan id is never a display name.
  const name: string = found?.name || m.planName || 'Plan not named yet';
  if (found) { return { ...found, monthlyHours: found.monthlyHours ?? m.monthlyHours, extraHourRate: found.extraHourRate ?? m.extraHourRate }; }
  const sheet = planFromSheet(m.planId, m.planName || m.planId);
  return {
    planId: m.planId, name, ...sheet,
    monthlyHours: m.monthlyHours ?? sheet.monthlyHours, extraHourRate: m.extraHourRate ?? sheet.extraHourRate,
    priceCents: m.planPriceCents ?? sheet.priceCents, cardPriceCents: m.planCardPriceCents ?? m.planPriceCents ?? sheet.cardPriceCents
  };
}

/** The group a member may move within. A legacy plan offers the current plans of its kind; legacy plans are never offered. */
export function offerGroup(p: IPlan): PlanGroup {
  return p.group !== 'Legacy' ? p.group : /mobile kitchen/i.test(`${p.planId} ${p.name}`) ? 'Mobile Kitchen' : 'Emerging';
}

/** Plans open to new members in the current plan's group, smallest first. */
export function planChoices(current: IPlan, plans: IPlan[]): IPlan[] {
  const g: PlanGroup = offerGroup(current);
  return plans.filter(p => p.openToNew && p.group === g && p.group !== 'Legacy' && p.monthlyHours !== undefined)
    .sort((a, b) => (a.monthlyHours as number) - (b.monthlyHours as number));
}

/** [PROPOSED] The smallest plan whose hours cover this month's usage; undefined when none does. */
export function recommendPlan(choices: IPlan[], usedHours: number): IPlan | undefined {
  return choices.filter(p => (p.monthlyHours as number) >= usedHours)[0];
}

export type UsageLevel = 'ok' | 'high' | 'over';

/** Meter colour (amber from 80%, red over the plan) and the extra so far: hours over × rate, before any card fee. */
export function usageState(used: number, allowance: number | undefined, rate: number | undefined): { level: UsageLevel; overHours: number; extraCents: number } {
  if (allowance === undefined || allowance <= 0) { return { level: 'ok', overHours: 0, extraCents: 0 }; }
  const overHours: number = Math.max(0, Math.round((used - allowance) * 10) / 10);
  const extraCents: number = rate !== undefined ? Math.round(overHours * rate * 100) : 0;
  return { level: overHours > 0 ? 'over' : used / allowance >= 0.8 ? 'high' : 'ok', overHours, extraCents };
}

export interface IExtraLine { ymd: string; hours: number; cents: number }

/**
 * Extra-hour lines by booking date: the member's approved bookings this month (same rule as hoursThisMonth), in start
 * order, and the part of each that falls over the allowance. Estimate only; the hours ledger is the record (A5).
 */
export function extraHourLines(requests: IMyRequest[], allowance: number | undefined, rate: number | undefined, timeZone: string, now: Date): IExtraLine[] {
  if (allowance === undefined || rate === undefined) { return []; }
  const month: string = localDay(now, timeZone).slice(0, 7);
  const by: Record<string, number> = {};
  const days: string[] = [];
  let used: number = 0;
  requests.filter(r => (r.status === 'Approved' || r.hoursKept) && localDay(r.startUtc, timeZone).slice(0, 7) === month)
    .sort((a, b) => a.startUtc.localeCompare(b.startUtc))
    .forEach(r => {
      const h: number = Math.max(0, Date.parse(r.endUtc) - Date.parse(r.startUtc)) / 3600000;
      const over: number = Math.min(h, Math.max(0, used + h - allowance));
      used += h;
      if (over > 0) {
        const d: string = localDay(r.startUtc, timeZone);
        if (by[d] === undefined) { days.push(d); by[d] = 0; }
        by[d] += over;
      }
    });
  // Round the running total, not each day (audit 8 Dec 2026): the lines then add up to usageState's rounded over-hours and its cents.
  let cum: number = 0;
  let shown: number = 0;
  return days.map(ymd => {
    cum += by[ymd];
    const tenths: number = Math.round(cum * 10) - shown;
    shown += tenths;
    return { ymd, hours: tenths / 10, cents: Math.round(tenths * rate * 10) };
  });
}

/** "1 Dec" style reset day: the 1st of the next month (sheet: hours reset on the 1st; no rollover for any member, new members included: developer, 2 Dec 2026). */
export function firstOfNextMonth(todayYmd: string): string {
  const [y, m] = todayYmd.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${m < 9 ? '0' : ''}${m + 1}-01`;
}

/** "$800.00/month, 10 h, $75.00 per extra hour" (bank price). */
export function planLine(p: IPlan): string {
  const price: string = p.priceCents !== undefined ? `${formatCents(p.priceCents)}/month` : 'price not set';
  const hours: string = p.monthlyHours !== undefined ? `${p.monthlyHours} h` : 'hours not set';
  const rate: string = p.extraHourRate !== undefined ? `${formatCents(Math.round(p.extraHourRate * 100))} per additional hour` : 'additional hour rate not set';
  return `${price}, ${hours}, ${rate}`;
}

/** The support message for a plan change. Flavors confirms the change and when it starts; nothing is charged by it. */
export function planChangeMessage(facilityId: string, from: IPlan, to: IPlan, note: string): ISupportInput {
  const n: string = note.trim().slice(0, 1000);
  return {
    facilityId, category: 'Billing',
    subject: `${PLAN_CHANGE_SUBJECT} ${from.name} → ${to.name}`.slice(0, 120),
    body: [`Please change my plan.`, `Current: ${from.name} (${planLine(from)})`, `Requested: ${to.name} (${planLine(to)})`, n ? `Note: ${n}` : ''].filter(Boolean).join('\n')
  };
}

/**
 * The member's newest plan-change conversation that Flavors has not yet answered or closed (status Open), or undefined.
 * Read from the member's own messages; while one is open the portal does not offer another request.
 */
export function openPlanChange(messages: IMySupportMessage[]): IMySupportMessage | undefined {
  const t: IThread | undefined = groupThreads(messages).filter(x => x.subject.indexOf(PLAN_CHANGE_SUBJECT) === 0 && threadStatus(x) === 'Open')[0];
  return t ? t.messages[0] : undefined;
}
