import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import JoinView from './JoinView';
import BillingView from './BillingView';
import MembershipView from './MembershipView';
import { sheetPlans } from '../../../avenue/join';
import { AvenueReadSource, payMethodOf } from '../../../avenue/readSource';

// 1 Dec: switches contract (DiscountCouponOn), bank members see no card fee, join wait and "not set up" refusal.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const wait = (ms = 30): Promise<void> => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const btn = (label: RegExp): HTMLButtonElement => Array.prototype.slice.call(host.querySelectorAll('button')).filter((b: HTMLElement) => label.test(b.textContent || ''))[0];
const click = async (label: RegExp): Promise<void> => { const b = btn(label); if (!b) { throw new Error(`no button ${label}`); } await act(async () => { b.click(); }); };
const type = async (el: HTMLInputElement, value: string): Promise<void> => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('facility and membership read', () => {
  const row = { FacilityId: 'f1', Title: 'F', TimeZone: 'America/New_York', PaymentsRequired: true, StripeBillingOn: true, TestToolsOn: false };
  it('reads DiscountCouponOn; when the column is missing it is OFF and the 30 Nov switches still read', async () => {
    const on = new AvenueReadSource('https://x', 'f1', () => Promise.resolve({ value: [{ ...row, DiscountCouponOn: true }] }));
    expect(await on.getFacility()).toMatchObject({ discountCouponOn: true, stripeBillingOn: true });
    const missing = new AvenueReadSource('https://x', 'f1', (u: string) => (/DiscountCouponOn/.test(u) ? Promise.reject(new Error('HTTP 400')) : Promise.resolve({ value: [row] })));
    expect(await missing.getFacility()).toMatchObject({ discountCouponOn: false, paymentsRequired: true, stripeBillingOn: true });
  });
  it('pay method text: any case or a copied choice value; anything else is unknown', () => {
    expect(payMethodOf('Bank')).toBe('Bank');
    expect(payMethodOf('bank')).toBe('Bank');
    expect(payMethodOf('{"Value":"Bank"}')).toBe('Bank');
    expect(payMethodOf('CARD')).toBe('Card');
    expect(payMethodOf('')).toBeUndefined();
    expect(payMethodOf('ACH')).toBeUndefined();
  });
});

describe('billing estimate', () => {
  const source = (payMethod?: string): never => ({
    listMyInvoices: async () => [], listMyRequests: async () => [], listPlans: async () => sheetPlans(),
    getMyMembership: async () => ({ status: 'Active', planId: 'emerging-10', collectionDay: 5, payMethod, paymentStatus: 'Current' }),
    listMyHostRequests: async () => [], submitHostRequest: async () => undefined
  }) as never;
  const estimate = (): string => (host.querySelector('[class*="biNext"]') as HTMLElement).textContent || '';
  it('bank member (staging case): $800.00, no card fee', async () => {
    await act(async () => { root.render(<BillingView isDemo={false} source={source('Bank')} userEmail="a@b.co" timeZone="UTC" stripeBillingOn />); });
    await wait();
    expect(estimate()).toContain('$800.00');
    expect(estimate()).not.toContain('Card fee');
    expect(estimate()).not.toContain('$824.00');
    expect(estimate()).toContain('Bank payment: no processing fee.');
  });
  it('unknown method: bank price, card price only in a note', async () => {
    await act(async () => { root.render(<BillingView isDemo={false} source={source(undefined)} userEmail="a@b.co" timeZone="UTC" stripeBillingOn />); });
    await wait();
    expect(estimate()).not.toContain('Card Fee (3%)');
    expect(estimate()).toContain('Bank (ACH) price. By card 3% is added ($824.00 a month).');
  });
  it('100% coupon ON: a Discount (100%) line and a $0.00 total', async () => {
    await act(async () => { root.render(<BillingView isDemo={false} source={source('Bank')} userEmail="a@b.co" timeZone="UTC" stripeBillingOn discountCouponOn />); });
    await wait();
    expect(estimate()).toMatch(/Estimate\$0\.00/);
    expect(estimate()).toContain('Discount (100%) applied.');
    // 9 Dec 2026: the line items are listed once, under Charges This Month, not again under Next Payment.
    expect(estimate()).not.toContain('Discount (100%)-$800.00');
    const lines = (host.querySelector('[class*="biLines"]') as HTMLElement).textContent || '';
    expect(lines).toContain('Discount (100%)-$800.00');
    expect(estimate()).not.toContain('Emerging');
  });
});

describe('membership price chip', () => {
  it('shows the price, and the discount on its own line, while the coupon is ON (9 Dec 2026)', async () => {
    const src = {
      getMyMembership: async () => ({ businessName: 'B', status: 'Active', planId: 'emerging-10', collectionDay: 5, payMethod: 'Bank' }),
      getFacility: async () => ({ facilityId: 'f1', title: 'F', timeZone: 'UTC', stripeBillingOn: true, discountCouponOn: true }),
      listMyRequests: async () => [], listPlans: async () => sheetPlans()
    } as never;
    await act(async () => { root.render(<MembershipView source={src} userEmail="a@b.co" />); });
    await wait();
    expect((host.querySelector('[data-testid="plan-price"]') as HTMLElement).textContent).toBe('$800/month');
    expect((host.querySelector('[data-testid="plan-discount"]') as HTMLElement).textContent).toBe('Discount 100%, you pay $0');
    // 20 Dec 2026 (#5): the card price agrees with the discount (3% on $0), never $824.
    expect(host.textContent).toContain('3% is added: $0.00/month.');
    expect(host.textContent).not.toContain('$824.00/month');
  });
});

describe('paid join', () => {
  const NOW: number = Date.UTC(2026, 10, 30, 18, 31, 8);
  function source(outcome: string | undefined, calls: { n: number }): never {
    let id = '';
    return {
      listPlans: async () => sheetPlans(),
      listMyHostRequests: async () => { calls.n += 1; return id && outcome ? [{ requestId: id, kind: 'Join', outcome }] : []; },
      submitHostRequest: async (_k: string, _p: unknown, rid: string) => { id = rid; }
    } as never;
  }
  const toReview = async (): Promise<void> => {
    await wait();
    await click(/^Emerging-10/); await click(/^Next$/);
    const inputs = host.querySelectorAll('input');
    await type(inputs[0] as HTMLInputElement, 'Sweet Maple'); await type(inputs[1] as HTMLInputElement, 'Ana Ruiz'); await type(inputs[2] as HTMLInputElement, '301 555 0100');
    await click(/^Next$/);
    await act(async () => { (host.querySelector('[aria-label="5th of the month"]') as HTMLButtonElement).click(); });
    await click(/^Next$/);
    await click(/^Bank Account/);
  };
  it('review: the estimate follows the server rule ($126.09 on 30 Nov, day 5), and the coupon shows $0.00 due today', async () => {
    await act(async () => { root.render(<JoinView source={source(undefined, { n: 0 })} today="2026-11-30" paymentsRequired nowMs={NOW} pollMs={5} />); });
    await toReview();
    expect(host.textContent).toContain('Due Today (Estimate)$126.09');
    await act(async () => { root.render(<JoinView source={source(undefined, { n: 0 })} today="2026-11-30" paymentsRequired nowMs={NOW} pollMs={5} discountCouponOn />); });
    expect(host.textContent).toContain('Discount (100%)-$126.09');
    expect(host.textContent).toContain('Due Today (Estimate)$0.00');
  });
  it('"not set up" refusal: calm notice, stays on review, button disabled, no Retry', async () => {
    await act(async () => { root.render(<JoinView source={source('Refused: online payments are not set up yet. Flavors has been told.', { n: 0 })} today="2026-11-30" paymentsRequired nowMs={NOW} pollMs={5} />); });
    await toReview();
    await click(/^Continue to Secure Payment$/); await wait(60);
    const note = Array.prototype.slice.call(host.querySelectorAll('[role="status"]')).filter((e: HTMLElement) => /not set up yet/.test(e.textContent || ''))[0] as HTMLElement;
    expect(note.textContent).toBe('Online payments are not set up yet. Flavors Culinary Hub | Hyattsville has been told.');
    expect(note.className).not.toMatch(/cwErr/);
    expect(host.textContent).toContain('Review and pay');
    expect(btn(/^Continue to Secure Payment$/).disabled).toBe(true);
    expect(btn(/^Retry$/)).toBeUndefined();
  });
  it('keeps asking for at least 150 s at the default 1.5 s interval before "still being prepared"', async () => {
    const calls = { n: 0 };
    await act(async () => { root.render(<JoinView source={source(undefined, calls)} today="2026-11-30" paymentsRequired nowMs={NOW} pollMs={1} />); });
    await toReview();
    const before: number = calls.n;
    await click(/^Continue to Secure Payment$/); await wait(1500);
    expect(host.textContent).toContain('still being prepared');
    expect((calls.n - before) * 1.5).toBeGreaterThanOrEqual(150);
  });
});
