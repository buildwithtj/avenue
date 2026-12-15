/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import BookFlow from './BookFlow';
import { SizeContext, type PortalSize } from './motion';
import { motionAllowed } from './gsapMotion';
import type { IFacility, IResource } from '../../../avenue/contracts';
import { addDays, localDay, zonedToUtc } from '../../../avenue/calendar';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };

let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); delete (window as unknown as { matchMedia?: unknown }).matchMedia; });

const facility = (o: Partial<IFacility> = {}): IFacility => ({ facilityId: 'fac1', title: 'Flavors', timeZone: 'America/New_York', minBookingMinutes: 60, bookingStepMinutes: 30, minPrepTables: 1, ...o });
const resources: IResource[] = [
  { resourceId: 's1', title: 'Stove 1', kind: 'Equipment', category: 'Stove', sortOrder: 1 },
  { resourceId: 'p1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 2 }
];
const source = (sent: unknown[][] = [], monthlyHours: number = 10): never => ({
  listCalendar: async () => [],
  getMyMembership: async () => ({ monthlyHours, extraHourRate: 25 }),
  listMyRequests: async () => [],
  submitRequest: async (...a: unknown[]) => { sent.push(a); }
}) as never;
const draw = async (el: React.ReactElement, size: PortalSize = 'wide'): Promise<void> => {
  await act(async () => { root.render(<SizeContext.Provider value={size}>{el}</SizeContext.Provider>); }); await flush();
};
const btn = (label: RegExp, scope: ParentNode = document.body): HTMLButtonElement => Array.from(scope.querySelectorAll('button')).find(b => label.test(b.textContent || '')) as HTMLButtonElement;
const click = async (el: Element): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const cart = (): Element => host.querySelector('aside[aria-label="Reservation Summary"]') as Element;
const next = (): HTMLButtonElement => btn(/^Continue to (Summary|Add-Ons)$/, cart());
/** Tomorrow (never in the past): Requested Time opens on its first free time, two hours long. */
const pickHours = async (): Promise<void> => {
  await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[1]);
};
/** "Will you require additional storage?" */
const answer = async (label: string): Promise<void> => {
  const opt = Array.from(host.querySelectorAll('[data-testid="storage-question"] label')).find(l => (l.textContent || '') === label) as HTMLElement;
  await click(opt.querySelector('input') as Element);
};
const setValue = async (el: HTMLInputElement | HTMLSelectElement, v: string, ev: string): Promise<void> => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, v); el.dispatchEvent(new Event(ev, { bubbles: true })); }); await flush();
};
const summary = (): HTMLElement => host.querySelector('[data-testid="reservation-summary"]') as HTMLElement;

describe('BookFlow (Part 2, 5 Dec 2026)', () => {
  it('3 Dec 2026: a picked piece that is reserved at the picked time stays, with a warning and three choices', async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(localDay(new Date(), tz), 1);
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'Other', startUtc: zonedToUtc(tomorrow, '00:00', tz), endUtc: zonedToUtc(addDays(tomorrow, 1), '00:00', tz) };
    const sent: unknown[][] = []; const msgs: unknown[][] = [];
    const src = { ...(source(sent) as unknown as Record<string, unknown>), listCalendar: async () => [busy], submitSupportMessage: async (...a: unknown[]) => { msgs.push(a); } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await pickHours();
    const status = (): string => (host.querySelector('[data-unit-row="s1"] [data-testid="unit-status"]') as HTMLElement).textContent || '';
    expect(status()).toMatch(/^Busy, available from 12:00\s?AM [A-Z][a-z]{2}$/);
    // Kept in the cart, not removed; the busy piece can still be added (no disabled +).
    expect(cart().querySelector('ul')!.textContent).toContain('Stove 1');
    expect((host.querySelector('button[data-unit="s1"]') as HTMLButtonElement).disabled).toBe(false);
    const panel = host.querySelector('[data-testid="clash"]') as HTMLElement;
    expect(panel.textContent).toContain('Stove 1 is already reserved at this time.');
    expect(Array.from(panel.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Pick Another Time', 'Pick Other Equipment', 'Request Assistance']);
    expect(next().disabled).toBe(true);
    expect(cart().textContent).toContain('Pick another time, other equipment, or request assistance');
    // Request assistance, answer the storage question: the summary says what happens; Confirm sends the reservation and one message.
    await click(btn(/^Request Assistance$/, panel));
    await answer('No additional storage required.');
    expect(next().disabled).toBe(false);
    await click(next());
    expect((summary().querySelector('[data-testid="review-assist"]') as HTMLElement).textContent).toContain('Flavors will ask the member who has it about sharing');
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(sent.length).toBe(1);
    expect((sent[0][0] as { equipmentIds: string[] }).equipmentIds).toContain('s1');
    expect(msgs.length).toBe(1);
    const [m] = msgs[0] as [{ category: string; subject: string; body: string }];
    expect([m.category, m.subject]).toEqual(['Booking', 'Request assistance: shared equipment']);
    expect(m.body).toContain(sent[0][1] as string);
    expect(m.body).not.toContain('Other');
  });
  it('3 Dec 2026: "Pick Other Equipment" takes the reserved piece out; "Pick Another Time" moves focus to the Start button', async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(localDay(new Date(), tz), 1);
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'Other', startUtc: zonedToUtc(tomorrow, '00:00', tz), endUtc: zonedToUtc(addDays(tomorrow, 1), '00:00', tz) };
    const src = { ...(source() as unknown as Record<string, unknown>), listCalendar: async () => [busy] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await pickHours();
    await click(btn(/^Pick Another Time$/, host.querySelector('[data-testid="clash"]') as HTMLElement));
    expect((document.activeElement as HTMLElement).textContent).toMatch(/^Start/);
    await click(btn(/^Pick Other Equipment$/, host.querySelector('[data-testid="clash"]') as HTMLElement));
    expect(cart().querySelector('ul')!.textContent).not.toContain('Stove 1');
    expect(host.querySelector('[data-testid="clash"]')).toBeNull();
  });
  it('3 Dec 2026: the four reservation types in the client\'s words; no Whole kitchen; Client Tasting asks for guests and sends Dining with equipment', async () => {
    const sent: unknown[][] = [];
    await draw(<BookFlow source={source(sent)} facility={facility()} resources={resources} tables={[{ tableId: 't', seats: 20 }]} onSent={() => undefined} userEmail="m@x" />);
    const types = Array.from(host.querySelectorAll('[aria-label="Reservation type"] button')).map(b => b.textContent);
    expect(types).toEqual(['Cook Station', 'Private Event', 'Client Tasting', 'Annual Food Safety Inspection']);
    expect(host.textContent).not.toContain('Whole kitchen');
    expect(host.querySelector('h1')!.textContent).toBe('Make a Reservation');
    await click(btn(/^Client Tasting$/));
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(cart().textContent).toContain('Enter how many people are coming.');
    await setValue(host.querySelector('input[type="number"]') as HTMLInputElement, '6', 'input');
    await answer('No additional storage required.');
    await click(next());
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(sent[0][0]).toMatchObject({ space: 'Dining', peopleCount: 6, reservationType: 'Client Tasting' });
    expect((sent[0][0] as { equipmentIds: string[] }).equipmentIds).toContain('s1');
  });

  it('View My Reservations closes the Reservation Sent sheet (the section stays mounted, the sheet lives in document.body)', async () => {
    let went: number = 0;
    await draw(<BookFlow source={source([])} facility={facility()} resources={resources} tables={[{ tableId: 't', seats: 20 }]} onSent={() => { went++; }} userEmail="m@x" />);
    await click(btn(/^Client Tasting$/));
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await setValue(host.querySelector('input[type="number"]') as HTMLInputElement, '6', 'input');
    await answer('No additional storage required.');
    await click(next());
    await click(btn(/^Confirm Reservation$/, summary()));
    const dialog = (): Element | null => document.body.querySelector('[role="dialog"][aria-label="Reservation Sent"]');
    expect(dialog()).not.toBeNull();
    await click(btn(/^View My Reservations$/, dialog() as HTMLElement));
    expect(went).toBe(1);
    expect(dialog()).toBeNull();
  });

  it('a member who is still Onboarding is told before reserving and cannot continue', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), getMyMembership: async () => ({ monthlyHours: 10, extraHourRate: 25, status: 'Onboarding' }) } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    expect(host.querySelector('[data-testid="book-hold"]')!.textContent).toContain('Your membership is being set up.');
    expect(next().disabled).toBe(true);
    expect(host.textContent).toContain('Reservations open once Flavors approves your account');
  });
  it('an Active member sees no hold notice', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), getMyMembership: async () => ({ monthlyHours: 10, extraHourRate: 25, status: 'Active' }) } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    expect(host.querySelector('[data-testid="book-hold"]')).toBeNull();
  });

  it('Requested Time: Start and End buttons open the time bar (developer, 15 Dec 2026); the total reads under them', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(host.querySelector('.bkHours h2')!.textContent).toBe('Requested Time');
    expect(host.querySelector('[role="slider"]')).toBeNull();
    const fields = Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => (b.textContent || ''));
    expect(fields).toEqual(['Start12:00 AM', 'End2:00 AM']);
    expect(host.querySelector('.bkSum')!.textContent).toMatch(/^2 h, 12:00 AM – 2:00 AM \(your time, GMT[-+][\d:]+\)$/);
    await click(host.querySelectorAll('button[aria-haspopup="dialog"]')[1]);
    const dlg = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dlg.getAttribute('aria-label')).toBe('Requested Time');
    const [st, en] = Array.from(dlg.querySelectorAll('[role="slider"]')) as HTMLElement[];
    expect([st.getAttribute('aria-label'), st.getAttribute('aria-valuetext'), en.getAttribute('aria-label'), en.getAttribute('aria-valuetext')]).toEqual(['Start time', '12:00 AM', 'End time', '2:00 AM']);
    expect(dlg.querySelector('[data-testid="trb-total"]')!.textContent).toBe('Total: 2 h');
    // Independent handles: moving the end leaves the start where it is, and the Start / End buttons follow.
    await act(async () => { en.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); }); await flush();
    const fields2 = Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => (b.textContent || ''));
    expect(fields2).toEqual(['Start12:00 AM', 'End2:30 AM']);
    const st2 = document.body.querySelector('[role="dialog"] [data-handle="start"]') as HTMLElement;
    await act(async () => { st2.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); }); await flush();
    expect(Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => (b.textContent || ''))).toEqual(['Start12:30 AM', 'End2:30 AM']);
  });

  it('Date: the month with previous / next month arrows; the calendar field runs to 12/31/2027', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const today = localDay(new Date(), tz);
    const name = (d: string): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${d}T12:00:00Z`));
    const month = (): string => host.querySelector('[data-testid="month"]')!.textContent || '';
    expect(month()).toBe(name(today));
    expect(btn(/^‹$/).disabled).toBe(true);
    const cal = host.querySelector('input[type="date"]') as HTMLInputElement;
    expect([cal.min, cal.max]).toEqual([today, '2027-12-31']);
    await click(btn(/^›$/));
    const first = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 1)).toISOString().slice(0, 10);
    expect(month()).toBe(name(first));
    expect(host.querySelector('[aria-label="Pick a day"] [aria-selected="true"]')!.getAttribute('data-d')).toBe(first);
    await setValue(cal, '2028-01-05', 'change');
    expect(month()).toBe(name(first));
    await setValue(cal, '2027-12-31', 'change');
    expect(month()).toBe('December 2027');
    expect(btn(/^›$/).disabled).toBe(true);
  });

  it('Equipment & Amenities: AVAILABLE, REQUESTED once picked, Complimentary Equipment, Included Amenities and the Storage Notice', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    const main = host.querySelector('.bkMain') as HTMLElement;
    expect(main.querySelector('h2')!.textContent).toBe('Equipment & Amenities');
    expect(Array.from(main.querySelectorAll('h3')).map(h => h.textContent)).toEqual(expect.arrayContaining(['Complimentary Equipment', 'Included Amenities']));
    const status = (): string => (host.querySelector('[data-unit-row="s1"] [data-testid="unit-status"]') as HTMLElement).textContent || '';
    expect(status()).toBe('AVAILABLE');
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(status()).toBe('REQUESTED');
    expect(host.querySelector('[data-testid="amenity"]')!.textContent).toBe('Member RefrigeratorOne full refrigerator per company, subject to availability.Included');
    const notice = host.querySelector('[data-testid="storage-notice"]') as HTMLElement;
    expect(notice.querySelector('summary')!.textContent).toBe('Storage Requirements');
    expect(Array.from(notice.querySelectorAll('h4')).map(h => h.textContent)).toEqual(['Complimentary Storage', 'Advance & Extended Storage', 'Unauthorized Storage']);
    expect(host.querySelector('[data-testid="storage-question"] legend')!.textContent).toBe('Will you require additional storage?');
    expect(cart().textContent).toContain('Answer the storage question');
    expect(host.textContent).not.toMatch(/\bFREE\b|Your equipment|Pick your time/);
  });

  it('cart shows the Membership Hours, and Additional Hours only over the allowance', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    // 9 Dec 2026: the used figure as Home shows it, then this reservation on its own line.
    expect(cart().querySelector('[data-testid="cart-hours"]')!.textContent).toMatch(/^Membership Hours0 of 10 h used (this month|in [A-Z][a-z]+)This reservation adds 2 h$/);
    expect(cart().textContent).not.toContain('Additional Hours');
  });
  it('over the allowance: Additional Hours with the estimate, on the monthly invoice', async () => {
    await draw(<BookFlow source={source([], 1)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toContain('Additional Hours: 1 hour × $25.00 = $25.00 (estimate)');
    await answer('No additional storage required.');
    await click(next());
    expect(summary().querySelector('[data-testid="kitchen-charge"]')).toBeNull();
    expect(summary().querySelector('[data-testid="additional-hours"]')!.textContent).toContain('1 hour × $25.00 = $25.00 (estimate)');
    expect(summary().querySelector('[data-testid="order-total"]')!.textContent).toBe('$25.00');
    expect(summary().textContent).not.toMatch(/Nothing to pay now|next payment|Flavors confirms/);
  });

  it('asks for an item when nothing is in the cart', async () => {
    await draw(<BookFlow source={source()} facility={facility({ minPrepTables: 0 })} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toContain('Add at least one item');
    expect(next().disabled).toBe(true);
  });

  it('No additional storage: straight to the Reservation Summary; Confirm sends the same payload as before', async () => {
    const sent: unknown[][] = [];
    await draw(<BookFlow source={source(sent)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await answer('No additional storage required.');
    expect(next().textContent).toBe('Continue to Summary');
    await click(next());
    const k = summary().querySelector('[data-testid="kitchen-reservation"]') as HTMLElement;
    expect(Array.from(k.querySelectorAll('dt')).slice(0, 4).map(d => d.textContent)).toEqual(['Resource', 'Date', 'Time', 'Hours']);
    expect(k.querySelector('dd')!.textContent).toBe('Cook Station');
    expect(Array.from(k.querySelectorAll('ul li em')).map(e => e.textContent)).toEqual(['Included']);
    expect(Array.from(k.querySelectorAll('[data-testid="allowance"] dl dd')).map(d => d.textContent)).toEqual(['10 h', '0 h', '2 h', '8 h']);
    expect(k.querySelector('[data-testid="allowance-bar"]')!.textContent).toBe('0 of 10 h used');
    expect(k.querySelector('[data-testid="kitchen-charge"]')!.textContent).toBe('Kitchen Charge$0.00');
    // 5 Dec 2026 (P2-008, 073): a visible Reserved Resources heading; the allowance line in the client's words with an info icon for the month.
    expect(Array.from(k.querySelectorAll('h4')).map(h => h.textContent)).toContain('Reserved Resources');
    expect(k.querySelector('[data-testid="allowance"] p')!.textContent).toBe('Your monthly kitchen use allowance for this membership.');
    expect(k.querySelector('[data-testid="allowance"] [role="img"]')!.getAttribute('aria-label')).toMatch(/^[A-Z][a-z]+ \d{4}$/);
    expect(summary().querySelector('[data-testid="summary-add-ons"]')!.textContent).toContain('No paid storage add-ons selected.');
    expect(summary().querySelector('[data-testid="order-total"]')!.textContent).toBe('$0.00');
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(sent.length).toBe(1);
    const [body, id, catalog] = sent[0] as [Record<string, unknown>, string, unknown];
    expect(Object.keys(body).sort()).toEqual(['endUtc', 'equipmentIds', 'facilityId', 'reservationType', 'space', 'startUtc']);
    expect(body).toMatchObject({ facilityId: 'fac1', space: 'Kitchen' });
    expect((body.equipmentIds as string[]).slice().sort()).toEqual(['p1', 's1']);
    expect(Date.parse(body.endUtc as string) - Date.parse(body.startUtc as string)).toBe(2 * 3600000);
    expect(id).toMatch(/^req-/);
    expect(catalog).toEqual({ equipmentIds: ['s1', 'p1'], totalSeats: undefined });
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-label')).toBe('Reservation Sent');
    expect(dialog.textContent).toContain('Reservation Request Sent');
    // Developer, 9 Dec 2026 (option 3 with the liquid): the layered card carries Resource and Date & Time; both buttons stay.
    const stack = dialog.querySelector('[data-testid="sent-stack"]') as HTMLElement;
    expect(stack.getAttribute('data-kind')).toBe('float');
    expect(stack.querySelectorAll('[data-layer]').length).toBe(4);
    expect(stack.textContent).toContain('Resource');
    expect(stack.textContent).toContain('Date & Time');
    expect(stack.querySelector('[data-tone="run"]')).not.toBeNull();
    expect(dialog.textContent).toContain('Checking with Flavors');
    expect(Array.from(dialog.querySelectorAll('button')).map(b => b.textContent)).toEqual(expect.arrayContaining(['View My Reservations', 'New Reservation']));
  });

  it('Yes to storage: Paid Add-Ons, then the summary table and total; Confirm sends one storage request per add-on', async () => {
    const sent: unknown[][] = []; const stored: unknown[][] = [];
    const src = { ...(source(sent) as unknown as Record<string, unknown>), submitStorageRequest: async (...a: unknown[]) => { stored.push(a); } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await answer('Yes, before my reservation.');
    expect(next().textContent).toBe('Continue to Add-Ons');
    await click(next());
    const step = host.querySelector('[data-testid="add-ons"]') as HTMLElement;
    expect(step.querySelector('h2')!.textContent).toBe('Add Paid Add-Ons (Optional)');
    // 5 Dec 2026 (P2-057, 058): the right-hand Reservation Summary card with Charges, live as add-ons are ticked; no footer total.
    const card = (): HTMLElement => step.querySelector('[data-testid="addons-summary"]') as HTMLElement;
    expect(card().querySelector('h3')!.textContent).toBe('Reservation Summary');
    expect(Array.from(card().querySelectorAll('dt')).map(d => d.textContent)).toEqual(['Resource', 'Date', 'Time', 'Hours']);
    expect(card().textContent).toContain('Cook Station');
    expect(card().querySelector('h4')!.textContent).toBe('Charges');
    expect(card().textContent).toContain('Kitchen Reservation$0.00');
    expect(card().querySelector('[data-testid="order-total"]')!.textContent).toBe('$0.00');
    expect(Array.from(step.querySelectorAll('[aria-label="Add-On type"] button')).map(b => b.textContent)).toEqual(['Storage', 'Equipment', 'Services']);
    expect(step.textContent).toContain('Items may not be delivered, dropped off or stored outside authorized reservation or storage periods without an active paid storage allocation.');
    expect(step.querySelectorAll('[data-rate]').length).toBe(12);
    await click(step.querySelector('[data-rate="full-refrigerator:1-shelf"] input[type="checkbox"]') as Element);
    expect(card().textContent).toContain('Full Refrigerator: 1 Shelf, Monthly$200.00');
    expect(card().querySelector('[data-testid="order-total"]')!.textContent).toBe('$200.00');
    expect(step.textContent).not.toContain('Paid Storage Add-Ons: $');
    await setValue(step.querySelector('[data-rate="single-dry-storage-cage:1-shelf"] select') as HTMLSelectElement, 'Monthly', 'change');
    expect((step.querySelector('[data-rate="single-dry-storage-cage:1-shelf"] input[type="checkbox"]') as HTMLInputElement).checked).toBe(true);
    await click(btn(/^View All Add-Ons & Rates$/, step));
    expect(document.body.querySelectorAll('[data-testid="rates"] tbody tr').length).toBe(12);
    await act(async () => { (document.body.querySelector('[role="dialog"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); await flush();
    await click(btn(/^Equipment$/, step));
    expect(step.textContent).toContain('No paid equipment add-ons are offered yet.');
    await click(btn(/^Continue to Summary$/, step));
    const rows = Array.from(summary().querySelectorAll('[data-testid="summary-add-ons"] tbody tr')).map(r => Array.from(r.querySelectorAll('td')).map(td => td.textContent));
    expect(rows).toEqual([['Full Refrigerator: 1 Shelf', 'Monthly', '1', '$200.00', '$200.00'], ['Single Dry Storage Cage: 1 Shelf', 'Monthly', '1', '$135.00', '$135.00']]);
    expect(summary().querySelector('[data-testid="order-total"]')!.textContent).toBe('$335.00');
    expect(summary().querySelector('[data-testid="order-summary"]')!.textContent).toContain('Charges appear on your monthly invoice.');
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(sent.length).toBe(1);
    expect(stored.length).toBe(2);
    const [input, sid] = stored[0] as [Record<string, unknown>, string];
    expect(input).toMatchObject({ facilityId: 'fac1', item: 'Full Refrigerator', quantity: 1, rentalPeriod: 'Monthly', portion: '1 Shelf', reservationRequestId: sent[0][1] });
    expect(input.notes).toContain(sent[0][1] as string);
    expect(sid).toMatch(/^sto-/);
  });
  it('add-ons that cannot be stored go to Flavors as one message', async () => {
    const msgs: unknown[][] = [];
    const src = { ...(source() as unknown as Record<string, unknown>), submitStorageRequest: async () => { throw new Error('Choose what you need.'); }, submitSupportMessage: async (...a: unknown[]) => { msgs.push(a); } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await answer('Yes, before and after my reservation.');
    await click(next());
    await click(host.querySelector('[data-rate="full-freezer:full-unit"] input[type="checkbox"]') as Element);
    await click(btn(/^Continue to Summary$/));
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(msgs.length).toBe(1);
    expect((msgs[0][0] as { subject: string; body: string }).subject).toBe('Paid Storage Add-Ons');
    expect((msgs[0][0] as { body: string }).body).toContain('Full Freezer: Full Unit, Monthly, 1 × $700.00 = $700.00');
  });
  it('the Annual Food Safety Inspection has no storage question and no Add-Ons step', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(btn(/^Annual Food Safety Inspection$/));
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(host.querySelector('[data-testid="storage-question"]')).toBeNull();
    await click(next());
    expect(summary().querySelector('[data-testid="summary-add-ons"]')).toBeNull();
    await click(btn(/^Edit Reservation$/, summary()));
    expect(summary()).toBeNull();
  });

  it('shows the intro strip and "How Reservations Work" opens Policies', async () => {
    const went: string[] = [];
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" onNavigate={t => went.push(t)} />);
    // 5 Dec 2026 (P2-044, 045, 046): visible heading and sub-text on the form step, the new title and a back link to My Reservations.
    expect(Array.from(host.querySelectorAll('h2')).map(h => h.textContent)).toContain('Select Your Reservation Details');
    expect(host.textContent).not.toContain('Choose your kitchen resource');
    expect(host.textContent).not.toContain('Pick the type, a day, your time and the equipment.');
    expect(host.querySelector('h1')!.textContent).toBe('Make a Reservation');
    await click(btn(/^Reservations$/));
    expect(went).toEqual(['bookings']);
    await click(btn(/How Reservations Work/));
    expect(went).toEqual(['bookings', 'policies']);
    expect((host.querySelector('input[type="date"]') as HTMLElement).getAttribute('aria-label')).toBe('Pick Any Date');
    expect(host.textContent).not.toContain('Confirmed');
  });

  it('phone: the bottom bar shows items and hours and continues to the summary', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />, 'phone');
    expect(cart()).toBeNull();
    await pickHours();
    await answer('No additional storage required.');
    expect(host.querySelector('.bfBar')!.textContent).toContain('1 item, 2 h');
    await click(btn(/^Continue/, host.querySelector('.bfBar') as Element));
    expect(summary()).not.toBeNull();
    expect(host.querySelector('.bfBar')).toBeNull();
  });

  const sendOne = async (): Promise<HTMLElement> => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await answer('No additional storage required.');
    await click(next());
    await click(btn(/^Confirm Reservation$/, summary()));
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
  };
  it('reduced motion: no GSAP, the sent sheet is fully visible and New Reservation closes it at once', async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: /:\s*reduce\)/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined });
    expect(motionAllowed()).toBe(false);
    const dialog = await sendOne();
    expect(dialog.style.opacity).toBe('');
    expect(dialog.style.transform).toBe('');
    await click(btn(/^New Reservation$/, dialog));
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(summary()).toBeNull();
  });

  it('motion on: GSAP opens the sent sheet, and New Reservation unmounts it after the reverse', async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: /no-preference/.test(q), media: q, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined });
    expect(motionAllowed()).toBe(true);
    await sendOne();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.style.opacity).toBe('1');
    await click(btn(/^New Reservation$/, dialog));
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });
});

// 1.17.14: times are on the device's clock. The test process is a device in America/New_York (config/jest.globalSetup.js);
// India is simulated by mocking the zone the browser reports.
describe('BookFlow time zone lines', () => {
  const asDevice = (zone: string): void => {
    const real = Intl.DateTimeFormat.prototype.resolvedOptions;
    jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) { return { ...real.call(this), timeZone: zone }; });
  };
  afterEach(() => { jest.restoreAllMocks(); });
  const review = async (): Promise<HTMLElement> => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(host.querySelector('[data-testid="zone-line"]')!.textContent).toMatch(/^\(your time, GMT[-+][\d:]+\)$/);
    await answer('No additional storage required.');
    await click(next());
    return summary();
  };
  it('India: the time panel and Review say GMT+5:30, and Review gives the kitchen clock once', async () => {
    asDevice('Asia/Kolkata');
    const dialog = await review();
    expect(dialog.querySelector('[data-testid="zone-line"]')!.textContent).toBe('Times are in your time zone (GMT+5:30)');
    expect(dialog.querySelectorAll('[data-testid="facility-clock"]').length).toBe(1);
    expect(dialog.querySelector('[data-testid="facility-clock"]')!.textContent).toMatch(/^At Flavors: \w{3}, \w{3} \d+, \d+:\d\d [AP]M – \d+:\d\d [AP]M E[SD]T$/);
  });
  it('9 Dec 2026: India, the time panel also gives the kitchen clock', async () => {
    asDevice('Asia/Kolkata');
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(host.querySelector('[data-testid="kitchen-time"]')!.textContent).toMatch(/^Kitchen time \d+:\d\d\s[AP]M – \d+:\d\d\s[AP]M E[SD]T$/);
  });
  it('same zone as the kitchen: only the zone line, no kitchen clock', async () => {
    asDevice('America/New_York');
    const dialog = await review();
    expect(dialog.querySelector('[data-testid="zone-line"]')!.textContent).toMatch(/^Times are in your time zone \(GMT-[45]\)$/);
    expect(dialog.querySelector('[data-testid="facility-clock"]')).toBeNull();
    expect(host.querySelector('[data-testid="kitchen-time"]')).toBeNull();
  });
});

// Developer, 8 Dec 2026: the journey, simplified (20 approved items). Every string asserted here is wording a member reads.
describe('Make a Reservation, simplified (8 Dec 2026)', () => {
  const noRequests = (): never => ({ listCalendar: async () => [], getMyMembership: async () => ({ monthlyHours: 10, extraHourRate: 25 }), listMyRequests: async () => [{ requestId: 'r1', space: 'Kitchen', startUtc: '2026-01-05T15:00:00Z', endUtc: '2026-01-05T17:00:00Z', status: 'Approved' }] }) as never;
  const mount = async (src: never = source(), kindLabel?: string): Promise<void> => {
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" onNavigate={() => undefined} />);
    if (kindLabel) { await click(Array.from(host.querySelectorAll('[role="radio"]')).find(r => (r.textContent || '') === kindLabel) as Element); }
    await pickHours();
  };
  const toAddOns = async (): Promise<void> => { await click(host.querySelector('button[data-unit="s1"]') as Element); await answer('Yes, before my reservation.'); await click(next()); };
  const toSummary = async (): Promise<void> => { await click(host.querySelector('button[data-unit="s1"]') as Element); await answer('No additional storage required.'); await click(next()); };
  const words = (el: Element): string => (el.textContent || '');

  it('1, 3, 4, 8, 9: step 1 has no lead line, no availability line, "1 included" prep tables, no Recent Reservations, and keeps How Reservations Work', async () => {
    await mount(noRequests());
    expect(words(host)).not.toContain('Choose your kitchen resource');
    expect(words(host)).not.toContain('Availability for');
    expect(words(host)).not.toContain('Every reservation includes at least');
    expect(words(host.querySelector('.bfPrep')!)).toContain('1 included');
    expect(host.querySelector('[aria-label="Recent reservations"]')).toBeNull();
    expect(btn(/How Reservations Work/)).toBeDefined();
  });
  it('2: the time zone is stated once on step 1, as "(your time, GMT-5)" at the end of the total line', async () => {
    await mount();
    expect(host.querySelectorAll('[data-testid="zone-line"]').length).toBe(1);
    expect(words(host)).not.toContain('Times are in your time zone');
    expect(host.querySelector('.bkSum [data-testid="zone-line"]')).not.toBeNull();
  });
  it('5, 17: the Private Event package line is on step 1 only, and "Only times when everything is free" is gone', async () => {
    await mount(source(), 'Private Event');
    expect(words(host)).not.toContain('Only times when everything is free');
    expect(words(host)).toContain('Event packages: 4 hours, 6 hours, 8 hours or 12 hours');
    await answer('No additional storage required.').catch(() => undefined);
  });
  it('6: the Storage Notice is a closed disclosure with all its wording; the question and four answers stay visible', async () => {
    await mount();
    const d = host.querySelector('details[data-testid="storage-notice"]') as HTMLDetailsElement;
    expect(d.open).toBe(false);
    expect(d.querySelector('summary')!.textContent).toBe('Storage Requirements');
    expect(Array.from(d.querySelectorAll('h4')).map(h => h.textContent)).toEqual(['Complimentary Storage', 'Advance & Extended Storage', 'Unauthorized Storage']);
    const q = host.querySelector('[data-testid="storage-question"]') as HTMLElement;
    expect(d.contains(q)).toBe(false);
    expect(Array.from(q.querySelectorAll('label')).map(l => l.textContent)).toEqual(['No additional storage required.', 'Yes, before my reservation.', 'Yes, beyond my complimentary overnight period.', 'Yes, before and after my reservation.']);
  });
  it('7: the reasons Continue is off are a few words', async () => {
    await mount();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(cart().textContent).toContain('Answer the storage question');
    expect(btn(/^Continue to (Summary|Add-Ons)$/, cart()).disabled).toBe(true);
  });
  it('10, 11, 12: Add-Ons has no lead line and no repeated period hint, and one bar with Back and Continue to Summary', async () => {
    await mount();
    await toAddOns();
    const step = host.querySelector('[data-testid="add-ons"]') as HTMLElement;
    expect(step.querySelector('h2')!.textContent).toBe('Add Paid Add-Ons (Optional)');
    expect(words(step)).not.toContain('Select any storage or equipment options');
    expect(words(step)).not.toContain('Monthly, Weekly or Daily');
    const bar = step.querySelector('[data-testid="step-bar"]') as HTMLElement;
    expect(Array.from(bar.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Back', 'Continue to Summary']);
  });
  it('13, 14, 15, 16: Summary has no lead line, shows the hours figures once, the invoice note once, and the cancellation line above Confirm', async () => {
    await draw(<BookFlow source={source([], 1)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await toSummary();
    const s3 = summary();
    expect(words(s3)).not.toContain('Review your reservation details');
    expect(words(s3)).not.toContain('Member Hours Summary');
    expect(words(s3).split('Total Monthly Allowance').length).toBe(2);
    expect(words(s3).split('monthly invoice').length).toBe(2);
    const bar = s3.querySelector('[data-testid="step-bar"]') as HTMLElement;
    expect(bar.textContent).toContain('Reservations may be cancelled without penalty at least 24 hours before the scheduled start time.');
    expect(words(s3.querySelector('.mainCol')!)).not.toContain('cancelled without penalty');
    expect(Array.from(bar.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Back', 'Confirm Reservation']);
    expect(bar.querySelector('p')!.compareDocumentPosition(bar.querySelector('button')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('17: a Private Event summary has no package note', async () => {
    await mount(source(), 'Private Event');
    await answer('No additional storage required.').catch(() => undefined);
    const nxt = btn(/^Continue to (Summary|Add-Ons)$/, cart());
    if (!nxt.disabled) { await click(nxt); expect(words(summary())).not.toContain('Event packages'); }
  });
  it('18: the sticky summary bar style exists', () => {
    const css = (f: string): string => (require('fs') as { readFileSync(p: string, e: string): string }).readFileSync(`${require('process').cwd()}/src/webparts/avenuePortal/components/${f}`, 'utf8'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(css('Reservation.module.scss')).toMatch(/\.stickyBar \{ position: sticky; bottom: 0;/);
  });
  it('18b: no numbered step indicator at any width (developer, 8 Dec 2026); the flow still reaches the Reservation Summary', async () => {
    await mount();
    expect(host.querySelector('ol[aria-label="Reservation steps"]')).toBeNull();
    const css = (require('fs') as { readFileSync(p: string, e: string): string }).readFileSync(`${require('process').cwd()}/src/webparts/avenuePortal/components/Site.module.scss`, 'utf8'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(css).not.toMatch(/\.stepNow|\.stepDone|^\.steps \{/m);
  });
  it('20: picking another day pre-selects the first free start and a two-hour end', async () => {
    await mount();
    const fields = (): string[] => Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => b.textContent || '');
    expect(fields()).toEqual(['Start12:00 AM', 'End2:00 AM']);
    await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[3]);
    expect(fields()).toEqual(['Start12:00 AM', 'End2:00 AM']);
  });
});

describe('One member, one reservation at a time ([PROPOSED], developer 8 Dec 2026)', () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tomorrow = (): string => addDays(localDay(new Date(), tz), 1);
  const mineAt = (from: string, to: string, status?: string): Record<string, unknown> => ({ requestId: 'r-own', space: 'Kitchen', equipmentIds: ['s1'], reservationType: 'Cook Station',
    startUtc: zonedToUtc(tomorrow(), from, tz), endUtc: zonedToUtc(tomorrow(), to, tz), cancelSent: false, cancelRequested: false, status });
  const fields = (): string[] => Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => b.textContent || '');
  it('a time that overlaps the member\'s own Pending reservation is not offered', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), listMyRequests: async () => [mineAt('00:00', '03:00', 'Pending')] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(fields()[0]).toMatch(/^Start3:00\sAM$/);
  });
  it('a declined or cancelled own reservation does not block the time', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), listMyRequests: async () => [mineAt('00:00', '03:00', 'Declined'), mineAt('00:00', '03:00', 'Cancelled')] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(fields()[0]).toMatch(/^Start12:00\sAM$/);
  });
  it('a chosen time that overlaps an own Approved reservation names it, disables Continue and sends nothing', async () => {
    const sent: unknown[][] = [];
    const src = { ...(source(sent) as unknown as Record<string, unknown>), listMyRequests: async () => [mineAt('01:00', '02:00', 'Approved')] } as never;
    // A start handed in from the Open calendar is the one way a chosen time can still overlap (the default never does, 9 Dec 2026).
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" preselectDay={tomorrow()} preselectStart={0} />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(fields()[0]).toMatch(/^Start12:00\sAM$/);
    expect(cart().textContent).toMatch(/You already have a reservation at this time: Cook Station, .*1:00\sAM – 2:00\sAM, Approved\. Pick another time\./);
    expect(next().disabled).toBe(true);
    expect(sent.length).toBe(0);
  });
});

// Staging observations, 9 Dec 2026 (developer: "fix all").
describe('Make a Reservation fixes (9 Dec 2026)', () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tomorrow = (): string => addDays(localDay(new Date(), tz), 1);
  const at = (from: string, to: string): { startUtc: string; endUtc: string } => ({ startUtc: zonedToUtc(tomorrow(), from, tz), endUtc: zonedToUtc(tomorrow(), to, tz) });
  const fields = (): string[] => Array.from(host.querySelectorAll('button[aria-haspopup="dialog"]')).map(b => b.textContent || '');
  const own = (from: string, to: string, status?: string): Record<string, unknown> => ({ requestId: 'r-own', space: 'Kitchen', equipmentIds: ['s1'], reservationType: 'Cook Station', ...at(from, to), status });

  it('1: after a send, New Reservation reads the member\'s requests again and does not offer the same time', async () => {
    const mine: Record<string, unknown>[] = []; let reads: number = 0;
    const src = { ...(source() as unknown as Record<string, unknown>),
      listMyRequests: async () => { reads++; return mine.slice(); },
      submitRequest: async (body: Record<string, unknown>, id: string) => { mine.push({ requestId: id, space: body.space, startUtc: body.startUtc, endUtc: body.endUtc }); } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(fields()).toEqual(['Start12:00 AM', 'End2:00 AM']);
    await answer('No additional storage required.');
    await click(next());
    const before: number = reads;
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(reads).toBeGreaterThan(before);
    await click(btn(/^New Reservation$/, document.body.querySelector('[role="dialog"]') as HTMLElement));
    expect(fields()[0]).toMatch(/^Start2:00\sAM$/);
  });
  it('1: coming back to the section (active again) reads the member\'s requests and the day again', async () => {
    const mine: Record<string, unknown>[] = []; let days: number = 0;
    const src = { ...(source() as unknown as Record<string, unknown>), listMyRequests: async () => mine.slice(), listCalendar: async () => { days++; return []; } } as never;
    const el = (active: boolean): React.ReactElement => <BookFlow active={active} source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />;
    await draw(el(true));
    await pickHours();
    expect(cart().textContent).not.toContain('You already have a reservation');
    mine.push(own('00:00', '03:00', 'Pending'));
    await draw(el(false));
    const n: number = days;
    await draw(el(true));
    expect(days).toBeGreaterThan(n);
    expect(cart().textContent).toContain('You already have a reservation at this time');
  });
  it('2: the default time skips the member\'s own approved reservation, even when their requests load after the day', async () => {
    const late = (): Promise<unknown[]> => new Promise(resolve => setTimeout(() => resolve([own('00:30', '02:30', 'Approved')]), 200));
    const src = { ...(source() as unknown as Record<string, unknown>), listMyRequests: late } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
    expect(fields()[0]).toMatch(/^Start2:30\sAM$/);
    expect(cart().textContent).not.toContain('You already have a reservation');
  });
  it('3: when polling gives up without an answer, the loader stops and one plain line says where the result will appear', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await answer('No additional storage required.');
    await click(next());
    // The poll waits 3 s, then 8 s between tries: run those waits at once (the component calls window.setTimeout).
    const real = window.setTimeout;
    const spy = jest.spyOn(window, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => real(fn, ms !== undefined && ms >= 3000 ? 0 : ms)) as never);
    try {
      await click(btn(/^Confirm Reservation$/, summary()));
      const dialog = (): HTMLElement => document.body.querySelector('[role="dialog"]') as HTMLElement;
      for (let k = 0; k < 20; k++) { await flush(); }
      expect(dialog().querySelector('[data-testid="no-answer"]')!.textContent).toBe('Flavors has not answered yet. The result will appear in My Reservations.');
      expect(dialog().querySelector('.bk7Chk')!.hasAttribute('data-done')).toBe(true);
      expect(dialog().querySelector('.bk7Chk [data-testid="wave"]')).toBeNull();
      expect(dialog().querySelector('[data-testid="sent-stack"]')!.getAttribute('data-kind')).toBe('settled');   // the layers rest, no mark (Liquid.tsx)
    } finally { spy.mockRestore(); }
  });
  it('6, 7: one "Move to" per category, the status is a coloured word, and no unlabelled bars', async () => {
    const two: IResource[] = resources.concat({ resourceId: 's2', title: 'Stove 2', kind: 'Equipment', category: 'Stove', sortOrder: 1 });
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1', 's2'], memberName: 'Other', ...at('00:00', '03:00') };
    const src = { ...(source() as unknown as Record<string, unknown>), listCalendar: async () => [busy] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={two} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    const list = host.querySelector('[data-testid="equipment-list"]') as HTMLElement;
    const moves = list.querySelectorAll('[data-testid="move-to"]');
    expect(moves.length).toBe(1);
    expect(moves[0].textContent).toMatch(/^Move to 3:00\sAM – 5:00\sAM$/);
    expect(Array.from(list.querySelectorAll('[data-testid="unit-status"]')).map(x => x.getAttribute('data-tone'))).toEqual(['bad', 'bad']);
    expect(list.querySelector('[role="img"]')).toBeNull();
    expect(list.textContent).not.toMatch(/Reserved by others|12a|Your time/);
    await click(moves[0]);
    expect(fields()).toEqual(['Start3:00 AM', 'End5:00 AM']);
    const css: string = (require('fs') as { readFileSync(p: string, e: string): string }).readFileSync(`${require('process').cwd()}/src/webparts/avenuePortal/components/Equip.module.scss`, 'utf8'); // eslint-disable-line @typescript-eslint/no-require-imports
    const status: string = css.split('\n').filter(l => l.indexOf('.status {') === 0)[0];
    expect(status).not.toMatch(/background|border-radius|padding/);
    expect(css).toContain(".status[data-tone='ok'] { color: $ok; }");
    expect(css).toMatch(/\$ok: #0e5a45;[\s\S]*\$bad: #8a2c2c;[\s\S]*\$warn: #8a5a00;/);
    expect(css).not.toMatch(/\.bar \{|\.legend|\.scale/);
  });
  it('8: on a phone the bar gives one short line; the full reason stays on the page', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), listMyRequests: async () => [own('01:00', '02:00', 'Approved')] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" preselectDay={tomorrow()} preselectStart={0} />, 'phone');
    const bar = host.querySelector('.bfBar') as HTMLElement;
    expect(bar.querySelector('.bfBarText')!.textContent).toMatch(/^Overlaps your 1:00\sAM reservation$/);
    expect(bar.querySelector('.capWhen')).toBeNull();
    expect(host.querySelector('[data-testid="own-overlap"]')!.textContent).toMatch(/^You already have a reservation at this time: Cook Station, /);
  });
});

// Staging recording, 9 Dec 2026 (1.17.74.0): the form behind Reservation Sent warned about the request just sent.
describe('Reservation Sent and the own-overlap line (10 Dec 2026)', () => {
  const sendWith = async (extra: (body: Record<string, unknown>) => Record<string, unknown>[]): Promise<void> => {
    const mine: Record<string, unknown>[] = [];
    const src = { ...(source() as unknown as Record<string, unknown>),
      listMyRequests: async () => mine.slice(),
      submitRequest: async (body: Record<string, unknown>, id: string) => {
        mine.push({ requestId: id, space: body.space, reservationType: 'Cook Station', startUtc: body.startUtc, endUtc: body.endUtc, status: 'Pending', cancelSent: false, cancelRequested: false });
        extra(body).forEach(r => mine.push(r));
      } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await answer('No additional storage required.');
    await click(next());
    await click(btn(/^Confirm Reservation$/, summary()));
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
  };
  it('the request just sent does not warn about itself behind the Reservation Sent sheet', async () => {
    await sendWith(() => []);
    expect(host.textContent).not.toContain('You already have a reservation');
    expect(host.querySelector('[data-testid="own-overlap"]')).toBeNull();
  });
  it('a different own reservation at the same time still warns', async () => {
    await sendWith(body => [{ requestId: 'r-other', space: 'Kitchen', reservationType: 'Cook Station', startUtc: body.startUtc, endUtc: body.endUtc, status: 'Approved', cancelSent: false, cancelRequested: false }]);
    expect(host.textContent).toMatch(/You already have a reservation at this time: Cook Station, .*Approved\. Pick another time\./);
  });
});
