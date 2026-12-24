import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import JoinView, { waitText } from './JoinView';
import BillingView from './BillingView';
import { joinGate, MOCK_JOIN_KEY, mockJoined, sheetPlans, toJoinPayload } from '../../../avenue/join';
import { AvenueReadSource, toFacility } from '../../../avenue/readSource';

// 30 Nov contract: PaymentsRequired / StripeBillingOn switches and the member-reset sign-in.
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

describe('settings read', () => {
  const row = { FacilityId: 'f1', Title: 'F', TimeZone: 'America/New_York' };
  it('a missing column means OFF', () => {
    expect(toFacility(row, 'f1')).toMatchObject({ paymentsRequired: false, stripeBillingOn: false, testToolsOn: false });
    expect(toFacility({ ...row, PaymentsRequired: true, StripeBillingOn: 'Yes', TestToolsOn: 1 }, 'f1')).toMatchObject({ paymentsRequired: true, stripeBillingOn: true, testToolsOn: true });
  });
  it('reads again without the switch columns when SharePoint refuses the select', async () => {
    const urls: string[] = [];
    const src = new AvenueReadSource('https://x', 'f1', (u: string) => { urls.push(u); return /PaymentsRequired/.test(u) ? Promise.reject(new Error('HTTP 400')) : Promise.resolve({ value: [row] }); });
    expect(await src.getFacility()).toMatchObject({ paymentsRequired: false });
    expect(urls).toHaveLength(3);   // with DiscountCouponOn, without it, without any switch
  });
});

describe('join with PaymentsRequired OFF', () => {
  function source(outcome: string | ((n: number) => string)): { src: never; sent: Array<[string, Record<string, unknown>]>; ids: string[] } {
    const sent: Array<[string, Record<string, unknown>]> = []; const ids: string[] = []; let id = '';
    const src = {
      listPlans: async () => sheetPlans(),
      listMyHostRequests: async () => (id ? [{ requestId: id, kind: 'Join', outcome: typeof outcome === 'function' ? outcome(ids.length) : outcome }] : []),
      submitHostRequest: async (k: string, p: Record<string, unknown>, rid: string) => { sent.push([k, p]); id = rid; ids.push(rid); }
    } as never;
    return { src, sent, ids };
  }
  it('asks for no payment, never opens checkout, sends the join request, then continues to onboarding', async () => {
    const { src, sent } = source('Payment not required: nothing was charged. Refresh this page to open your account.');
    const went: string[] = []; let joined = 0;
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} navigate={u => went.push(u)} pollMs={5} onJoined={() => { joined += 1; }} />); });
    await wait();
    expect(host.textContent).toContain('Step 1 of 3');
    expect(host.querySelector('details summary')?.textContent).toBe('How Joining Works, Fees and Storage Rates');   // 3 Dec onboarding document
    expect(host.querySelector('details')?.textContent).toContain('Annual Membership Admin & Technology Fee');
    await click(/^Emerging-10/); await click(/^Next$/);
    const inputs = host.querySelectorAll('input');
    await type(inputs[0] as HTMLInputElement, 'Sweet Maple'); await type(inputs[1] as HTMLInputElement, 'Ana Ruiz'); await type(inputs[2] as HTMLInputElement, '301 555 0100');
    await click(/^Next$/);
    expect(host.textContent).toContain('Step 3 of 3');
    expect(host.textContent).toContain('No payment is needed right now.');
    expect(host.textContent).toContain('Annual Admin & Technology Fee $500, by a separate link from Flavors Culinary Hub | Hyattsville (not in this payment)');
    expect(host.textContent).not.toMatch(/Stripe|payment day|Card, Apple/i);
    await click(/^Send My Request$/); await wait(60);
    expect(sent).toHaveLength(1);
    expect(sent[0][0]).toBe('Join');
    expect(sent[0][1]).toMatchObject({ planId: 'emerging-10', businessName: 'Sweet Maple', paymentsRequired: false });
    expect(sent[0][1]).not.toHaveProperty('payMethod');
    expect(sent[0][1]).not.toHaveProperty('collectionDay');
    expect(host.textContent).not.toContain('Refresh this page');
    expect(went).toEqual([]);
    await click(/^Continue to Onboarding$/);
    expect(joined).toBe(1);
  });
  it('shows a refusal and does not continue', async () => {
    const { src } = source('Refused: an application is already open.');
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={5} />); });
    await wait();
    await click(/^Emerging-10/); await click(/^Next$/);
    const inputs = host.querySelectorAll('input');
    await type(inputs[0] as HTMLInputElement, 'Sweet Maple'); await type(inputs[1] as HTMLInputElement, 'Ana Ruiz'); await type(inputs[2] as HTMLInputElement, '301 555 0100');
    await click(/^Next$/); await click(/^Send My Request$/); await wait(60);
    expect(host.textContent).toContain('Refused: an application is already open.');
    expect(btn(/Continue to Onboarding/)).toBeUndefined();
  });
  const fill = async (): Promise<void> => {
    await wait();
    await click(/^Emerging-10/); await click(/^Next$/);
    const inputs = host.querySelectorAll('input');
    await type(inputs[0] as HTMLInputElement, 'Sweet Maple'); await type(inputs[1] as HTMLInputElement, 'Ana Ruiz'); await type(inputs[2] as HTMLInputElement, '301 555 0100');
    await click(/^Next$/);
  };
  it('audit 8 Dec 2026: when every status read fails, the wait ends with a line instead of staying busy', async () => {
    const { src } = source('');
    (src as unknown as { listMyHostRequests: () => Promise<never> }).listMyHostRequests = async () => { throw new Error('HTTP 500'); };
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={1} />); });
    await fill(); await click(/^Send My Request$/); await wait(1500);
    expect(host.textContent).toContain('Your request is still being processed.');
  });
  it('"Try again" is retryable, never success, and Retry sends a NEW request id', async () => {
    const { src, sent, ids } = source(n => (n < 2 ? 'Try again in a minute: the payment settings could not be read, so nothing was created and nothing was charged.' : 'Payment not required: nothing was charged.'));
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={5} />); });
    await fill(); await click(/^Send My Request$/); await wait(60);
    expect(host.textContent).toContain('Please try again in a minute.');
    expect(btn(/Continue to Onboarding/)).toBeUndefined();
    await click(/^Retry$/); await wait(60);
    expect(sent).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
    expect(btn(/Continue to Onboarding/)).toBeTruthy();
  });
  it('a server error is never shown as success', async () => {
    const { src } = source(() => 'Error: could not complete the request. Please try again later.');
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={5} />); });
    await fill(); await click(/^Send My Request$/); await wait(60);
    expect(host.textContent).toContain('Please try again in a minute.'); expect(btn(/Continue to Onboarding/)).toBeUndefined();
  });
  it('billing off while payment required: calm "paused" message and no retry', async () => {
    const { src } = source('Refused: payment is required but Stripe billing is switched off by Flavors staff. Nothing was created.');
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={5} />); });
    await fill(); await click(/^Send My Request$/); await wait(60);
    expect(host.textContent).toContain('Joining is paused. Please contact Flavors Culinary Hub | Hyattsville.');
    expect(btn(/^Send My Request$/).disabled).toBe(true);
  });
  it('stale switch: host says payment day is needed -> payment steps appear and settings are re-read', async () => {
    const { src } = source('Refused: Payment day must be the 1st to the 15th. Choose bank account or card.');
    let reread = 0;
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={false} pollMs={5} onStaleSwitch={() => { reread += 1; }} />); });
    await fill(); await click(/^Send My Request$/); await wait(60);
    expect(reread).toBe(1);
    expect(host.textContent).toContain('Step 3 of 4');
    expect(host.textContent).toContain('Which Day of the Month Should We Collect?');
  });
  it('payload keeps the payment fields when payment is required', () => {
    const p = toJoinPayload({ planId: 'x', businessName: 'B', contactName: 'C', phone: '1', teamSize: 1, collectionDay: 5, payMethod: 'Bank' });
    expect(p).toMatchObject({ collectionDay: 5, payMethod: 'Bank' });
  });
});

describe('join waits and opens the account by itself (1.17.1)', () => {
  it('names what is happening while waiting', () => {
    expect(waitText(0)).toBe('Sending your details…');
    expect(waitText(10)).toMatch(/setting up your account/);
    expect(waitText(40)).toBe('This step can take up to two minutes.');
  });
  it('paid path: a test-mode answer without a checkout link ends the wait and calls onJoined without a refresh', async () => {
    let id = ''; let joined = 0; const went: string[] = [];
    const src = {
      listPlans: async () => sheetPlans(),
      listMyHostRequests: async () => (id ? [{ requestId: id, kind: 'Join', outcome: 'Test mode: payment skipped, nothing was charged. Refresh this page to open your account.' }] : []),
      submitHostRequest: async (_k: string, _p: unknown, rid: string) => { id = rid; }
    } as never;
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" paymentsRequired={true} navigate={u => went.push(u)} pollMs={5} onJoined={() => { joined += 1; }} />); });
    await wait();
    await click(/^Emerging-10/); await click(/^Next$/);
    const inputs = host.querySelectorAll('input');
    await type(inputs[0] as HTMLInputElement, 'Sweet Maple'); await type(inputs[1] as HTMLInputElement, 'Ana Ruiz'); await type(inputs[2] as HTMLInputElement, '301 555 0100');
    await click(/^Next$/); await click(/^Next$/);
    await click(/^Bank Account/);
    await click(/^Continue to Secure Payment$/); await wait(60);
    expect(host.textContent).toContain('Opening your account');
    expect(host.textContent).not.toContain('Refresh this page');
    expect(went).toEqual([]);
    await wait(1400);
    expect(joined).toBe(1);
  });
});

describe('billing with StripeBillingOn OFF', () => {
  it('shows plan hours and one calm line, no pay actions, no payment calls', async () => {
    const calls: string[] = [];
    const src = {
      listMyInvoices: async () => [{ invoiceId: 'in_1', periodStart: '2026-11-01', periodEnd: '2026-11-30', currency: 'usd', amountDueCents: 100, amountPaidCents: 0, status: 'open', dueDate: '2026-12-01', isEstimate: false, lines: [], hostedUrl: 'https://invoice.stripe.com/i/x' }],
      listMyRequests: async () => [], listPlans: async () => sheetPlans(),
      getMyMembership: async () => ({ status: 'Active', planId: 'emerging-10', collectionDay: 5, payMethod: 'Card', paymentStatus: 'PastDue' }),
      listMyHostRequests: async () => { calls.push('list'); return []; }, submitHostRequest: async () => { calls.push('submit'); }
    } as never;
    await act(async () => { root.render(<BillingView isDemo={false} source={src} userEmail="a@b.co" timeZone="UTC" stripeBillingOn={false} />); });
    await wait();
    expect(host.textContent).toContain('Online payments are switched off. Flavors Culinary Hub | Hyattsville will bill you directly.');
    expect(host.textContent).toContain('Charges This Month');
    expect(host.textContent).not.toMatch(/Manage payment method|Pay Invoice|Payment overdue|Test mode/);
    expect(btn(/^Pay$/)).toBeUndefined();
    expect(calls).toEqual([]);
  });
});

describe('member reset: same sign-in lands on Join, no cached joined state', () => {
  const mem = (init: Record<string, string>): { getItem: (k: string) => string | null; removeItem: (k: string) => void; d: Record<string, string> } => {
    const d = { ...init };
    return { d, getItem: k => (k in d ? d[k] : null), removeItem: k => { delete d[k]; } };
  };
  it('member row gone and no earlier requests -> join', () => {
    expect(joinGate(false, 0)).toBe('join');
    expect(joinGate(false, 2)).toBe('inactive');
    expect(joinGate(true, 0)).toBe('member');
  });
  it('a stale browser "joined" flag is cleared when the build is real or a row exists, so Join shows', () => {
    const st = mem({ [MOCK_JOIN_KEY]: 'a@b.co' });
    expect(mockJoined(st, 'a@b.co', false)).toBe(false);
    expect(st.d[MOCK_JOIN_KEY]).toBeUndefined();
    const st2 = mem({ [MOCK_JOIN_KEY]: 'a@b.co' });
    expect(mockJoined(st2, 'a@b.co', true)).toBe(true);
    expect(mockJoined(st2, 'a@b.co', true, true)).toBe(false);
    expect(st2.d[MOCK_JOIN_KEY]).toBeUndefined();
    expect(mockJoined(mem({ [MOCK_JOIN_KEY]: 'other@b.co' }), 'a@b.co', true)).toBe(false);
  });
});
