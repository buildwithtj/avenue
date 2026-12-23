import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import JoinView from './JoinView';
import BillingView from './BillingView';
import WellnessCheck from './WellnessCheck';
import { welcomeSteps } from './WelcomeView';
import { sheetPlans } from '../../../avenue/join';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const wait = (ms = 30): Promise<void> => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });

let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const btn = (label: RegExp): HTMLButtonElement => Array.prototype.slice.call(host.querySelectorAll('button')).filter((b: HTMLElement) => label.test(b.textContent || ''))[0];
const click = async (label: RegExp): Promise<void> => { const b = btn(label); if (!b) { throw new Error(`no button ${label}`); } await act(async () => { b.click(); }); };
const type = async (el: HTMLInputElement, value: string): Promise<void> => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

/** A source whose host request answers with `answer` once it has been sent. */
function joinSource(answer: { outcome?: string; link?: string }): { src: never; sent: Array<[string, Record<string, unknown>]> } {
  const sent: Array<[string, Record<string, unknown>]> = [];
  let id = '';
  const src = {
    listPlans: async () => sheetPlans(),
    listMyHostRequests: async () => (id ? [{ requestId: id, kind: 'Join', ...answer }] : []),
    submitHostRequest: async (kind: string, payload: Record<string, unknown>, requestId: string) => { sent.push([kind, payload]); id = requestId; }
  } as never;
  return { src, sent };
}

async function fillJoin(): Promise<void> {
  await wait();
  await click(/^Emerging-10/);
  await click(/^Next$/);
  const inputs = host.querySelectorAll('input');
  await type(inputs[0] as HTMLInputElement, 'Sweet Maple');
  await type(inputs[1] as HTMLInputElement, 'Ana Ruiz');
  await type(inputs[2] as HTMLInputElement, '301 555 0100');
  await click(/^Next$/);
  await click(/^5$/);
  await click(/^Next$/);
}

describe('join wizard', () => {
  it('will not leave a step with errors and shows them', async () => {
    const { src } = joinSource({});
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" navigate={() => undefined} pollMs={5} />); });
    await wait();
    expect(host.textContent).not.toContain('Legacy');
    await click(/^Next$/);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Choose one of the plans');
    expect(host.textContent).toContain('Step 1 of 4');
  });
  it('sends the join request and opens only a Stripe checkout link', async () => {
    const { src, sent } = joinSource({ link: 'https://checkout.stripe.com/c/pay/cs_test_1', outcome: 'Payment page ready' });
    const went: string[] = [];
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" navigate={u => went.push(u)} pollMs={5} />); });
    await fillJoin();
    expect(host.textContent).toContain('Step 4 of 4');
    await click(/^Card, Apple Pay/);
    expect(host.textContent).toContain('$824.00');
    await click(/Continue to Secure Payment/);
    await wait(60);
    expect(sent[0][0]).toBe('Join');
    expect(sent[0][1]).toMatchObject({ planId: 'emerging-10', businessName: 'Sweet Maple', collectionDay: 5, payMethod: 'Card' });
    expect(went).toEqual(['https://checkout.stripe.com/c/pay/cs_test_1']);
  });
  it('never follows a link to another host and shows a refusal instead', async () => {
    const { src } = joinSource({ link: 'https://evil.example.com/pay', outcome: 'Refused: an application is already open.' });
    const went: string[] = [];
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" navigate={u => went.push(u)} pollMs={5} />); });
    await fillJoin();
    await click(/^Bank Account/);
    await click(/Continue to Secure Payment/);
    await wait(60);
    expect(went).toEqual([]);
    expect(host.textContent).toContain('Refused: an application is already open.');
  });
  it('with payments mocked, the pay button enters the app and never contacts Stripe', async () => {
    const { src, sent } = joinSource({ link: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    const went: string[] = []; let entered = 0;
    await act(async () => { root.render(<JoinView source={src} today="2026-11-21" navigate={u => went.push(u)} pollMs={5} onMockPay={() => { entered += 1; }} />); });
    await fillJoin();
    await click(/^Bank Account/);
    expect(host.textContent).toContain('no money is charged');
    await click(/Pay and Continue to Avenue/);
    await wait(60);
    expect(entered).toBe(1);
    expect(sent).toEqual([]);
    expect(went).toEqual([]);
  });
});

describe('welcome timeline', () => {
  it('fills as the membership appears and becomes active', () => {
    expect(welcomeSteps(undefined).filter(x => x.done)).toHaveLength(0);
    expect(welcomeSteps({ status: 'Onboarding' }).map(x => x.done)).toEqual([true, true, false, false]);
    expect(welcomeSteps({ status: 'Active' }).every(x => x.done)).toBe(true);
  });
});

describe('billing', () => {
  const inv = (o: Record<string, unknown>): unknown => ({ invoiceId: 'in_1', periodStart: '2026-11-05', periodEnd: '2026-12-05', currency: 'usd', amountDueCents: 82400, amountPaidCents: 0, status: 'open', dueDate: '2026-11-05', isEstimate: false, lines: [], ...o });
  const billingSource = (invoices: unknown[], paymentStatus = 'Current'): never => ({
    listMyInvoices: async () => invoices, listMyRequests: async () => [], listPlans: async () => sheetPlans(),
    getMyMembership: async () => ({ status: 'Active', planId: 'emerging-10', planName: 'Emerging-10', collectionDay: 5, payMethod: 'Bank', paymentStatus }),
    listMyHostRequests: async () => [], submitHostRequest: async () => undefined
  }) as never;
  it('pays through the Stripe invoice page only and shows the bank price', async () => {
    const opened: string[] = [];
    await act(async () => { root.render(<BillingView isDemo={false} source={billingSource([inv({ hostedUrl: 'https://invoice.stripe.com/i/acct_1/test_1' }), inv({ invoiceId: 'in_2', hostedUrl: 'https://evil.example.com/x' })])} userEmail="a@b.co" timeZone="America/New_York" openUrl={u => opened.push(u)} />); });
    await wait();
    const pays = Array.prototype.slice.call(host.querySelectorAll('button')).filter((b: HTMLElement) => /^Pay$/.test(b.textContent || ''));
    expect(pays).toHaveLength(1);
    await act(async () => { (pays[0] as HTMLElement).click(); });
    expect(opened).toEqual(['https://invoice.stripe.com/i/acct_1/test_1']);
    expect(host.textContent).toContain('$800.00');
    expect(host.textContent).toContain('Bank payment: no processing fee.');
  });
  it('warns that bookings are paused when the payment is overdue, and says all paid when nothing is owed', async () => {
    await act(async () => { root.render(<BillingView isDemo={false} source={billingSource([inv({ status: 'paid', amountPaidCents: 82400 })], 'PastDue')} userEmail="a@b.co" timeZone="America/New_York" />); });
    await wait();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Reservations are paused until the payment is made');
    expect(host.textContent).toContain('All paid');
  });
});

describe('team wellness (Check-In, client 5 Dec: team, questions, wellness, reminders, sign)', () => {
  it('sends one Wellness submission per person with that person\'s answers, faces, reminders and signature', async () => {
    const calls: Array<Record<string, unknown>> = [];
    const src = { submitCheckIn: async (input: Record<string, unknown>) => { calls.push(input); } } as never;
    const qs = [{ id: 7, kind: 'Wellness' as const, text: 'Feeling well today?', order: 1 }];
    const done: string[][] = [];
    await act(async () => { root.render(<WellnessCheck source={src} facilityId="f" timeZone="America/New_York" bookingId="b1" questions={qs} onDone={n => { done.push(n); }} />); });
    await click(/^Check-In$/);
    // No roster and no lead: Add New Employee (the secondary path) opens a name field; each name joins the ticked choices.
    await click(/^Add New Employee$/); await type(host.querySelector('#wl-name') as HTMLInputElement, 'Ana'); await click(/^Add$/);
    await click(/^Add New Employee$/); await type(host.querySelector('#wl-name') as HTMLInputElement, 'Ben'); await click(/^Add$/);
    await click(/Start Check-In Process/);
    // Check-In Questions (the client's five, 7 Dec): a YES / NO control per person; Next waits for every answer.
    expect(host.querySelector('h4')?.textContent).toBe('Check-In Questions');
    expect(btn(/^Next$/).disabled).toBe(true);
    for (const r of Array.from(host.querySelectorAll('tbody tr'))) { for (const k of [0, 1]) { await act(async () => { (r.querySelectorAll('td[data-person]')[k].querySelectorAll('[role="radio"]')[0] as HTMLElement).click(); }); } }
    await click(/^Next$/);
    // Wellness Check: list questions and the three faces, a column per person, answered with emoji only (4 Dec meeting).
    expect(host.querySelector('h4')?.textContent).toBe('Wellness Check');
    expect(host.textContent).toContain('Feeling well today?');
    expect(Array.from(host.querySelectorAll('table')[0].querySelectorAll('th')).map(t => t.textContent)).toEqual(['#', 'Question', 'Ana', 'Ben']);
    const faces = Array.from(host.querySelectorAll('button[aria-pressed]')) as HTMLElement[];
    expect(faces.length).toBeGreaterThan(0);
    faces.forEach(o => expect(o.querySelector('[aria-hidden="true"]')?.textContent).toMatch(/^(😊|😐|☹️|👍|👎)$/));
    expect(host.textContent).not.toMatch(/\bYES\b|\bNO\b/);
    expect(btn(/^Next$/).disabled).toBe(true);
    const face = (person: string, row: string, at: number): HTMLElement => host.querySelectorAll(`[aria-label="${person}: ${row}"] button`)[at] as HTMLElement;
    await act(async () => { face('Ana', 'Feeling well today?', 0).click(); });
    await act(async () => { face('Ben', 'Feeling well today?', 1).click(); });
    expect(face('Ana', 'Feeling well today?', 0).getAttribute('aria-pressed')).toBe('true');
    expect(face('Ana', 'Feeling well today?', 1).getAttribute('aria-pressed')).toBe('false');
    expect(face('Ana', 'Feeling well today?', 0).closest('[data-chosen]')).not.toBeNull();   // the group knows a face is chosen: the others settle, the ring travels
    for (const k of [0, 1]) { const p: string = ['Ana', 'Ben'][k]; for (const f of ['Mental Wellness', 'Emotional Wellness', 'Physical Wellness']) { await act(async () => { face(p, f, k).click(); }); } }
    await click(/^Next$/);
    // Reminders: one per step, each acknowledged with its own button.
    expect(host.textContent).toContain('Wash your hands before starting your shift.');
    for (let i = 0; i < 4; i++) { await click(/^Acknowledge$/); }
    expect(host.textContent).toContain('By completing this Kitchen Check-In');
    expect(btn(/^Complete Check-In$/).disabled).toBe(true);                     // no signature yet
    await type(host.querySelector('#wl-sign') as HTMLInputElement, 'Ana Diaz');
    await click(/^Complete Check-In$/);
    await wait();
    expect(calls.map(c => [c.personName, c.kind, (c.answers as Record<number, string>)[7], (c.session as Record<string, string>)['Mental Wellness']])).toEqual([['Ana', 'Wellness', 'Yes', 'Good'], ['Ben', 'Wellness', 'No', 'Okay']]);
    expect((calls[0].session as Record<string, string>)['Kitchen Check-In signed by']).toBe('Ana Diaz');
    expect(host.textContent).toContain('Wellness Check-In Sent for 2 People');
    await click(/^Complete Check-In$/);
    expect(done).toEqual([['Ana', 'Ben']]);
  });
  it('without list questions the Check-In Questions and the faces are still asked (the client\'s five are fixed)', async () => {
    await act(async () => { root.render(<WellnessCheck source={{} as never} facilityId="f" timeZone="UTC" bookingId="b1" questions={[]} leadName="Ana" onDone={() => undefined} />); });
    await click(/^Check-In$/);
    await click(/Start Check-In Process/);
    expect(host.querySelector('h4')?.textContent).toBe('Check-In Questions');
    expect(host.textContent).toContain('Step 2 of 5');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });
});
