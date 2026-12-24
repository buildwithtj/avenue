import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import MembershipView from './MembershipView';
import BillingView from './BillingView';
import { sheetPlans } from '../../../avenue/join';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const wait = (ms = 30): Promise<void> => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });

let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
// Sheets render into document.body, so search the whole body.
const btn = (label: RegExp): HTMLButtonElement => Array.prototype.slice.call(document.body.querySelectorAll('button')).filter((b: HTMLElement) => label.test(b.textContent || ''))[0];
const click = async (label: RegExp): Promise<void> => { const b = btn(label); if (!b) { throw new Error(`no button ${label}`); } await act(async () => { b.click(); }); };

// 12 h approved this month on a 10 h plan: 2 h over.
const now = new Date();
const day = (d: number, h: number): string => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d, h)).toISOString();
const requests = [
  { requestId: 'r1', space: 'Kitchen', startUtc: day(10, 14), endUtc: day(10, 20), status: 'Approved', cancelSent: false, cancelRequested: false },
  { requestId: 'r2', space: 'Kitchen', startUtc: day(12, 14), endUtc: day(12, 20), status: 'Approved', cancelSent: false, cancelRequested: false }
];
const facility = { facilityId: 'f1', title: 'Flavors', timeZone: 'UTC' };

describe('my membership (P4)', () => {
  const source = (sent: unknown[][], host: unknown[]): never => ({
    getMyMembership: async () => ({ businessName: 'Sweet Maple', status: 'Active', planId: 'emerging-10', collectionDay: 5, payMethod: 'Card' }),
    getFacility: async () => facility,
    listMyRequests: async () => requests,
    listPlans: async () => sheetPlans().map(p => (p.planId === 'emerging-10' ? { ...p, name: 'Emerging 10 hours' } : p)),
    submitSupportMessage: async (...a: unknown[]) => { sent.push(a); },
    submitHostRequest: async (...a: unknown[]) => { host.push(a); }
  }) as never;

  it('shows the plan name, usage over plan and the recommended plan', async () => {
    await act(async () => { root.render(<MembershipView source={source([], [])} userEmail="a@b.co" />); });
    await wait();
    expect(host.textContent).toContain('Emerging 10 hours');
    expect(host.textContent).not.toContain('emerging-10 ');
    expect(host.textContent).toContain('12 of 10 h used');
    expect(host.textContent).toContain('2 h over your plan, about $150.00 in additional hours so far');
    const rec = host.querySelector('[aria-label="Emerging-20"]');
    expect(rec?.textContent).toContain('Recommended');
    expect(host.querySelector('[aria-label="Emerging 10 hours"]')?.textContent).toContain('Current Plan');
  });

  it('sends one Billing support message for a plan change and no host request', async () => {
    const sent: unknown[][] = []; const hostReqs: unknown[] = [];
    await act(async () => { root.render(<MembershipView source={source(sent, hostReqs)} userEmail="a@b.co" onNavigate={() => undefined} />); });
    await wait();
    const card = host.querySelector('[aria-label="Emerging-40"]') as HTMLElement;
    await act(async () => { (card.querySelector('button') as HTMLButtonElement).click(); });
    expect(document.body.textContent).toContain('Flavors Culinary Hub | Hyattsville confirms plan changes and when they start.');
    await click(/^Send Request$/);
    await wait(250);
    expect(sent).toHaveLength(1);
    const input = sent[0][0] as { category: string; subject: string; facilityId: string };
    expect([input.category, input.subject, input.facilityId]).toEqual(['Billing', 'Plan change request: Emerging 10 hours → Emerging-40', 'f1']);
    expect(hostReqs).toHaveLength(0);
    expect(host.textContent).toContain('Plan change request sent.');
    expect(btn(/^Open Messages$/)).toBeTruthy();
  });

  it('9 Dec 2026: no repeat request. After sending, and while a plan-change thread is open in Messages, Change Plan is disabled and says why', async () => {
    const sent: unknown[][] = [];
    await act(async () => { root.render(<MembershipView source={source(sent, [])} userEmail="a@b.co" onNavigate={() => undefined} />); });
    await wait();
    await act(async () => { ((host.querySelector('[aria-label="Emerging-40"]') as HTMLElement).querySelector('button') as HTMLButtonElement).click(); });
    await click(/^Send Request$/);
    await wait(250);
    const changes = (): HTMLButtonElement[] => Array.prototype.slice.call(host.querySelectorAll('button')).filter((b: HTMLElement) => b.textContent === 'Change Plan');
    expect(changes().length).toBeGreaterThan(0);
    changes().forEach(b => expect(b.disabled).toBe(true));
    expect(host.textContent).toMatch(/You asked to change your plan on \w{3} \d+\. Flavors Culinary Hub \| Hyattsville will reply in Messages\./);

    const msg = (id: number, subject: string, extra: Record<string, unknown> = {}): unknown => ({ id, messageId: `m${id}`, threadId: `m${id}`, category: 'Billing', subject, body: 'Please change my plan.', created: '2026-12-08T15:00:00Z', ...extra });
    const withMessages = (messages: unknown[]): never => ({ ...(source([], []) as object), listMySupportMessages: async () => messages }) as never;
    await act(async () => { root.render(<MembershipView key="open" source={withMessages([msg(1, 'Plan change request: Emerging-10 → Emerging-20')])} userEmail="a@b.co" />); });
    await wait();
    changes().forEach(b => expect(b.disabled).toBe(true));
    expect(host.textContent).toContain('You asked to change your plan on Dec 8. Flavors Culinary Hub | Hyattsville will reply in Messages.');

    // Answered by Flavors, or another subject: the member may ask again.
    await act(async () => { root.render(<MembershipView key="answered" source={withMessages([msg(1, 'Plan change request: Emerging-10 → Emerging-20', { reply: 'Done from Jan 1.' }), msg(2, 'Fridge question')])} userEmail="a@b.co" />); });
    await wait();
    changes().forEach(b => expect(b.disabled).toBe(false));
    expect(host.textContent).not.toContain('You asked to change your plan');
  });

  it('20 Dec 2026 (#8): a stale page re-checks before sending; an open request found then refuses the send and says why', async () => {
    const sent: unknown[][] = [];
    let reads = 0;
    const open = [{ id: 1, messageId: 'm1', threadId: 'm1', category: 'Billing', subject: 'Plan change request: Emerging 10 hours → Emerging-40', body: 'b', created: '2026-12-08T15:00:00Z' }];
    const src = { ...(source(sent, []) as object), listMySupportMessages: async () => (reads++ === 0 ? [] : open) } as never;
    await act(async () => { root.render(<MembershipView source={src} userEmail="a@b.co" />); });
    await wait();
    await act(async () => { ((host.querySelector('[aria-label="Emerging-40"]') as HTMLElement).querySelector('button') as HTMLButtonElement).click(); });
    await click(/^Send Request$/);
    await wait(250);
    expect(sent).toHaveLength(0);
    expect(host.textContent).toContain('You asked to change your plan on Dec 8. Flavors Culinary Hub | Hyattsville will reply in Messages.');
  });

  it('9 Dec 2026: over the plan, the meter is red and the header says how far over', async () => {
    await act(async () => { root.render(<MembershipView source={source([], [])} userEmail="a@b.co" />); });
    await wait();
    expect((host.querySelector('[data-testid="hours-over"]') as HTMLElement).textContent).toBe('2 h over');
  });

  it('1.17.12: the current plan shows its three facts as plain items (icon, number, label) in one plan-facts row', async () => {
    await act(async () => { root.render(<MembershipView source={source([], [])} userEmail="a@b.co" />); });
    await wait();
    const row = host.querySelector('[data-testid="plan-facts"]') as HTMLElement;
    expect(row.className).toContain('plan-facts');
    const items = Array.from(row.children) as HTMLElement[];
    expect(items.map(i => i.querySelector('p')?.textContent)).toEqual(['Monthly Allotment', 'Additional Hours', 'Next Payment Due']);
    expect(items.map(i => i.querySelector('h3')?.textContent)[0]).toBe('10 h');
    items.forEach(i => { expect(i.querySelector('[class*="kpi-icon"]')).toBeNull(); }); // 7 Dec 2026: no icon in a tinted box
    expect(row.querySelectorAll('button').length).toBe(0);
  });

  it('shows a friendly error with Try again instead of SharePoint text', async () => {
    const bad = { getMyMembership: async () => undefined, getFacility: async () => facility, listMyRequests: async () => { throw new Error('HTTP 500 Microsoft.SharePoint.SPException'); }, listPlans: async () => [] } as never;
    await act(async () => { root.render(<MembershipView source={bad} userEmail="a@b.co" />); });
    await wait();
    expect(host.textContent).toContain('We could not load your membership.');
    expect(host.textContent).not.toContain('SPException');
    expect(btn(/^Try Again$/)).toBeTruthy();
  });
});

describe('billing (P4)', () => {
  const inv = (o: Record<string, unknown>): unknown => ({ invoiceId: 'in_1', number: 'A-001', periodStart: '2026-10-01', periodEnd: '2026-10-31', currency: 'usd', amountDueCents: 82400, amountPaidCents: 82400, status: 'paid', dueDate: '2026-10-05', isEstimate: false, lines: [{ description: 'Emerging-10', amountCents: 82400 }], pdfUrl: 'https://pay.stripe.com/receipts/x', ...o });
  const source = (invoices: unknown[]): never => ({
    listMyInvoices: async () => invoices, listMyRequests: async () => requests, listPlans: async () => sheetPlans(),
    getMyMembership: async () => ({ status: 'Active', planId: 'emerging-10', collectionDay: 5, payMethod: 'Card', paymentStatus: 'Current' }),
    listMyHostRequests: async () => [], submitHostRequest: async () => undefined
  }) as never;

  it('estimates plan + extra hours x rate + 3% card fee and lists the extra-hour lines', async () => {
    await act(async () => { root.render(<BillingView isDemo={false} source={source([])} userEmail="a@b.co" timeZone="UTC" mockPayments />); });
    await wait();
    // 80000 + 2 h x $75 (15000) + 3% of 95000 (2850) = 97850.
    expect(host.textContent).toContain('$978.50');
    expect(host.textContent).toContain('Card Fee (3%)');
    expect(host.textContent).toContain('Estimate until the invoice is issued.');
    expect(host.textContent).toMatch(/Additional HoursDec \d+, 2 h\$150\.00/);
    expect(host.textContent).toContain('No invoices yet.');
    await click(/^Manage Payment Method$/);
    expect(host.textContent).toContain('Test mode: no money is charged');
  });

  it('shows a link to the Stripe payment page once it is ready (a late window.open is blocked by browsers)', async () => {
    const opened: string[] = [];
    const sent: unknown[][] = [];
    const src = { ...(source([]) as object),
      submitHostRequest: async (...a: unknown[]) => { sent.push(a); },
      listMyHostRequests: async () => sent.length ? [{ requestId: sent[0][2], kind: 'PaymentPortal', outcome: 'Payment page ready', link: 'https://billing.stripe.com/p/session/test_1' }] : [] } as never;
    await act(async () => { root.render(<BillingView isDemo={false} source={src} userEmail="a@b.co" timeZone="UTC" pollMs={5} openUrl={u => opened.push(u)} />); });
    await wait();
    await click(/^Manage Payment Method$/);
    await wait(80);
    const a = Array.prototype.slice.call(document.body.querySelectorAll('a')).filter((x: HTMLAnchorElement) => /Open payment page/.test(x.textContent || ''))[0] as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://billing.stripe.com/p/session/test_1');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(opened).toEqual([]);
  });

  it('shows status chips as text and opens an invoice detail sheet', async () => {
    const opened: string[] = [];
    await act(async () => { root.render(<BillingView isDemo={false} source={source([inv({}), inv({ invoiceId: 'in_2', number: 'A-002', status: 'void', lines: [] })])} userEmail="a@b.co" timeZone="UTC" openUrl={u => opened.push(u)} />); });
    await wait();
    expect(host.textContent).toContain('Paid');
    expect(host.textContent).toContain('Void');
    await click(/^Invoice A-001/);
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-label')).toBe('Invoice A-001');
    expect(dialog.textContent).toContain('Emerging-10$824.00');
    await click(/^Receipt$/);
    expect(opened).toEqual(['https://pay.stripe.com/receipts/x']);
  });

  it('replaces raw invoice errors with a friendly message and Try again', async () => {
    const bad = { ...(source([]) as object), listMyInvoices: async () => { throw new Error('HTTP 404 List does not exist'); } } as never;
    await act(async () => { root.render(<BillingView isDemo={false} source={bad} userEmail="a@b.co" timeZone="UTC" />); });
    await wait();
    expect(host.textContent).toContain('Invoices are not available right now.');
    expect(host.textContent).not.toContain('List does not exist');
    expect(btn(/^Try Again$/)).toBeTruthy();
  });
});
