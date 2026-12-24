import { extraHourLines, firstOfNextMonth, memberPlan, openPlanChange, planChangeMessage, planChoices, recommendPlan, usageState } from './plans';
import { memberText } from './support';
import { paymentEstimate } from './payments';
import { invoiceChip, type IInvoice } from './billing';
import { sheetPlans } from './join';
import type { IMyRequest, IMySupportMessage, IPlan } from './contracts';

const plans: IPlan[] = sheetPlans();
const req = (start: string, end: string, o: Partial<IMyRequest> = {}): IMyRequest => ({ requestId: start, space: 'Kitchen', startUtc: start, endUtc: end, cancelSent: false, cancelRequested: false, status: 'Approved', ...o } as IMyRequest);

describe('member plans (P4)', () => {
  it('names the plan from the plan record, never the raw id unless nothing matches', () => {
    const std: IPlan = { planId: 'demo-plan-std', name: 'Standard', group: 'Emerging', monthlyHours: 10, priceCents: 50000, openToNew: true };
    expect(memberPlan({ planId: 'demo-plan-std' }, [std])?.name).toBe('Standard');
    expect(memberPlan({ planId: 'demo-plan-std', planName: 'Standard row' }, [])?.name).toBe('Standard row');
    expect(memberPlan({ planId: 'demo-plan-std' }, [])?.name).toBe('Plan not named yet');
    expect(memberPlan({}, [std])).toBeUndefined();
  });
  it('falls back to the sheet price for a legacy plan listPlans does not return', () => {
    const p = memberPlan({ planId: 'legacy-launch', planName: 'Legacy-Launch' }, plans);
    expect([p?.priceCents, p?.cardPriceCents, p?.monthlyHours, p?.group]).toEqual([42400, 42400, 5, 'Legacy']);
    expect(planChoices(p as IPlan, plans).map(x => x.planId)).toEqual(['emerging-10', 'emerging-20', 'emerging-40', 'emerging-80']);
  });
  it('a legacy plan takes its AvenuePlans row values first, the sheet only for what the row leaves empty', () => {
    const p = memberPlan({ planId: 'legacy-launch', planName: 'Legacy-Launch', monthlyHours: 6, planPriceCents: 45000 }, plans);
    expect([p?.priceCents, p?.cardPriceCents, p?.monthlyHours, p?.extraHourRate, p?.group]).toEqual([45000, 45000, 6, 35, 'Legacy']);
  });
  it('offers only open plans in the same group, smallest first', () => {
    const mk = memberPlan({ planId: 'mobile kitchen-20' }, plans) as IPlan;
    expect(planChoices(mk, plans).map(x => x.monthlyHours)).toEqual([10, 20, 40, 80]);
    expect(planChoices(mk, plans).every(x => x.group === 'Mobile Kitchen')).toBe(true);
  });
  it('recommends the smallest plan that covers this month', () => {
    const em = planChoices(memberPlan({ planId: 'emerging-10' }, plans) as IPlan, plans);
    expect(recommendPlan(em, 0)?.planId).toBe('emerging-10');
    expect(recommendPlan(em, 10)?.planId).toBe('emerging-10');
    expect(recommendPlan(em, 12.5)?.planId).toBe('emerging-20');
    expect(recommendPlan(em, 81)).toBeUndefined();
  });
  it('colours usage amber from 80% and red over, with hours over x rate', () => {
    expect(usageState(7.9, 10, 75).level).toBe('ok');
    expect(usageState(8, 10, 75).level).toBe('high');
    expect(usageState(12.5, 10, 75)).toEqual({ level: 'over', overHours: 2.5, extraCents: 18750 });
    expect(usageState(3, undefined, 75)).toEqual({ level: 'ok', overHours: 0, extraCents: 0 });
  });
  it('estimates the next payment: plan + extra hours x rate + 3% by card', () => {
    // Emerging-10 by card, 2.5 h over at $75: 80000 + 18750 + 3% of both (2400 + 563).
    expect(paymentEstimate(80000, 82400, 2.5, 75, 'Card')).toEqual({ planCents: 80000, extraCents: 18750, feeCents: 2963, totalCents: 101713, feeIncluded: false, discountCents: 0 });
    expect(paymentEstimate(80000, 82400, 2.5, 75, 'Bank').totalCents).toBe(98750);
    expect(paymentEstimate(42400, 42400, 0, 35, 'Card')).toEqual({ planCents: 42400, extraCents: 0, feeCents: 0, totalCents: 42400, feeIncluded: true, discountCents: 0 });
    expect(paymentEstimate(80000, undefined, 0, 75, 'Card').feeCents).toBe(2400);
  });
  it('never adds the card fee when the method is unknown or bank (staging: bank member saw $824)', () => {
    expect(paymentEstimate(80000, 82400, 0, 75)).toMatchObject({ feeCents: 0, totalCents: 80000 });
    expect(paymentEstimate(80000, 82400, 0, 75, 'Bank')).toMatchObject({ feeCents: 0, totalCents: 80000 });
  });
  it('a 100% discount coupon makes the total $0 and shows what it takes off', () => {
    expect(paymentEstimate(80000, 82400, 2.5, 75, 'Bank', true)).toMatchObject({ planCents: 80000, extraCents: 18750, totalCents: 0, discountCents: 98750 });
    // 20 Dec 2026 (#5): the discount comes off before the card fee, so a card member pays no fee on $0.
    expect(paymentEstimate(80000, 82400, 2.5, 75, 'Card', true)).toMatchObject({ feeCents: 0, totalCents: 0, discountCents: 98750 });
  });
  it('splits extra hours by booking date once the allowance is used', () => {
    const rs = [
      req('2026-11-03T14:00:00Z', '2026-11-03T20:00:00Z'),
      req('2026-11-10T14:00:00Z', '2026-11-10T19:00:00Z'),
      req('2026-11-12T14:00:00Z', '2026-11-12T16:00:00Z'),
      req('2026-11-13T14:00:00Z', '2026-11-13T18:00:00Z', { status: 'Declined' }),
      req('2026-10-30T14:00:00Z', '2026-10-30T20:00:00Z')
    ];
    expect(extraHourLines(rs, 10, 75, 'America/New_York', new Date('2026-11-20T12:00:00Z'))).toEqual([
      { ymd: '2026-11-10', hours: 1, cents: 7500 }, { ymd: '2026-11-12', hours: 2, cents: 15000 }
    ]);
    expect(extraHourLines(rs, undefined, 75, 'America/New_York', new Date('2026-11-20T12:00:00Z'))).toEqual([]);
  });
  it('audit 8 Dec 2026: the extra-hour lines add up to the usageState figure (rounded on the running total)', () => {
    const rs = [req('2026-11-03T14:00:00Z', '2026-11-04T00:00:00Z'), req('2026-11-05T14:00:00Z', '2026-11-05T14:20:00Z'),
      req('2026-11-06T14:00:00Z', '2026-11-06T14:20:00Z'), req('2026-11-07T14:00:00Z', '2026-11-07T14:20:00Z')];
    const lines = extraHourLines(rs, 10, 75, 'America/New_York', new Date('2026-11-20T12:00:00Z'));
    expect(lines.reduce((a, l) => a + l.cents, 0)).toBe(usageState(11, 10, 75).extraCents);
    expect(lines.map(l => l.hours)).toEqual([0.3, 0.4, 0.3]);
  });
  it('resets on the 1st of next month', () => {
    expect(firstOfNextMonth('2026-11-23')).toBe('2026-12-01');
    expect(firstOfNextMonth('2026-12-02')).toBe('2027-01-01');
    expect(firstOfNextMonth('2026-08-31')).toBe('2026-09-01');
  });
  it('writes the plan-change message as a Billing support message', () => {
    const from = memberPlan({ planId: 'emerging-10' }, plans) as IPlan;
    const to = memberPlan({ planId: 'emerging-20' }, plans) as IPlan;
    const msg = planChangeMessage('f1', from, to, '  more evenings ');
    expect(msg.category).toBe('Billing');
    expect(msg.subject).toBe('Plan change request: Emerging-10 → Emerging-20');
    expect(msg.body).toContain('Current: Emerging-10 ($800.00/month, 10 h, $75.00 per additional hour)');
    expect(msg.body).toContain('Requested: Emerging-20 ($1,400.00/month, 20 h, $65.00 per additional hour)');
    expect(msg.body).toContain('Note: more evenings');
  });
  it('9 Dec 2026: plan-change text never has a mid-dot; older messages built with " · " read with commas', () => {
    const from = memberPlan({ planId: 'emerging-10' }, plans) as IPlan;
    const to = memberPlan({ planId: 'emerging-80' }, plans) as IPlan;
    expect(planChangeMessage('f1', from, to, '').body).not.toContain('·');
    expect(memberText('Current: Emerging-10 ($800.00/month · 10 h · $75.00 per extra hour)')).toBe('Current: Emerging-10 ($800.00/month, 10 h, $75.00 per extra hour)');
  });
  it('9 Dec 2026: finds the newest plan-change thread Flavors has not answered or closed', () => {
    const m = (id: number, threadId: string, subject: string, o: Partial<IMySupportMessage> = {}): IMySupportMessage => ({ id, messageId: `m${id}`, threadId, category: 'Billing', subject, body: 'b', ...o });
    expect(openPlanChange([])).toBeUndefined();
    expect(openPlanChange([m(1, 'm1', 'Fridge question')])).toBeUndefined();
    expect(openPlanChange([m(1, 'm1', 'Plan change request: A → B', { reply: 'Done.' })])).toBeUndefined();
    expect(openPlanChange([m(1, 'm1', 'Plan change request: A → B', { outcome: 'Closed by Flavors' })])).toBeUndefined();
    expect(openPlanChange([m(1, 'm1', 'Plan change request: A → B'), m(2, 'm2', 'Plan change request: A → C')])?.messageId).toBe('m2');
  });
  it('labels invoices Paid / Open / Past due / Void', () => {
    const inv = (o: Partial<IInvoice>): IInvoice => ({ invoiceId: 'i', periodStart: '2026-11-01', periodEnd: '2026-11-30', currency: 'usd', amountDueCents: 1, amountPaidCents: 0, status: 'open', dueDate: '2026-12-01', isEstimate: false, lines: [], ...o });
    expect(invoiceChip(inv({ status: 'paid' }), '2026-11-23')).toBe('Paid');
    expect(invoiceChip(inv({}), '2026-11-23')).toBe('Open');
    expect(invoiceChip(inv({}), '2026-12-02')).toBe('Past due');
    expect(invoiceChip(inv({ status: 'uncollectible' }), '2026-11-23')).toBe('Past due');
    expect(invoiceChip(inv({ status: 'void' }), '2026-11-23')).toBe('Void');
    expect(invoiceChip(inv({ status: 'draft' }), '2026-11-23')).toBe('Open');
  });
});
