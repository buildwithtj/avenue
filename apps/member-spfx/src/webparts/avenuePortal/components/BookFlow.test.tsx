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
    expect(status()).toMatch(/^Busy · free from 12:00\s?AM [A-Z][a-z]{2}$/);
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
  it('3 Dec 2026: "Pick Other Equipment" takes the reserved piece out; "Pick Another Time" moves focus to the time slider', async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(localDay(new Date(), tz), 1);
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'Other', startUtc: zonedToUtc(tomorrow, '00:00', tz), endUtc: zonedToUtc(addDays(tomorrow, 1), '00:00', tz) };
    const src = { ...(source() as unknown as Record<string, unknown>), listCalendar: async () => [busy] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await pickHours();
    await click(btn(/^Pick Another Time$/, host.querySelector('[data-testid="clash"]') as HTMLElement));
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Start Time');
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
    expect(host.querySelector('h1')!.textContent).toBe('Reservations');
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

  it('Requested Time: the slider with large start and end times and live total hours; no clock', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(host.querySelector('.bkHours h2')!.textContent).toBe('Requested Time');
    expect(host.textContent).toMatch(/Free on \w{3}, \w{3} \d+:/);
    const big = (): string[] => Array.from(host.querySelectorAll('[data-testid="time-big"] dd')).map(d => (d.textContent || '').replace(/\s/g, ' '));
    expect(big()).toEqual(['12:00 AM', '2:00 AM', '2 hours']);
    const end = host.querySelector('[role="slider"][aria-label="End Time"]') as HTMLElement;
    await act(async () => { end.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); }); await flush();
    expect(big()).toEqual(['12:00 AM', '2:30 AM', '2.5 hours']);
    expect(host.querySelector('[aria-haspopup="dialog"]')).toBeNull();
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
    expect(Array.from(main.querySelectorAll('h3')).map(h => h.textContent)).toEqual(expect.arrayContaining(['Complimentary Equipment', 'Included Amenities', 'Storage Requirements']));
    const status = (): string => (host.querySelector('[data-unit-row="s1"] [data-testid="unit-status"]') as HTMLElement).textContent || '';
    expect(status()).toBe('AVAILABLE');
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(status()).toBe('REQUESTED');
    expect(host.querySelector('[data-testid="amenity"]')!.textContent).toBe('Member RefrigeratorOne full refrigerator per company, subject to availability.Included');
    const notice = host.querySelector('[data-testid="storage-notice"]') as HTMLElement;
    expect(Array.from(notice.querySelectorAll('h4')).map(h => h.textContent)).toEqual(['Complimentary Storage', 'Advance & Extended Storage', 'Unauthorized Storage']);
    expect(host.querySelector('[data-testid="storage-question"] legend')!.textContent).toBe('Will you require additional storage?');
    expect(cart().textContent).toContain('Answer "Will you require additional storage?"');
    expect(host.textContent).not.toMatch(/\bFREE\b|Your equipment|Pick your time/);
  });

  it('cart shows the Membership Hours, and Additional Hours only over the allowance', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toMatch(/Membership Hours (this month|in [A-Z][a-z]+): 2 of 10 hours allocated · 8 hours remaining/);
    expect(cart().textContent).not.toContain('Additional Hours');
  });
  it('over the allowance: Additional Hours with the estimate, on the monthly invoice', async () => {
    await draw(<BookFlow source={source([], 1)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toContain('Additional Hours: 1 hour × $25.00 = $25.00 (estimate, appears on your monthly invoice)');
    await answer('No additional storage required.');
    await click(next());
    expect(summary().querySelector('[data-testid="kitchen-charge"]')).toBeNull();
    expect(summary().querySelector('[data-testid="additional-hours"]')!.textContent).toContain('1 hour × $25.00 = $25.00 (estimate, appears on your monthly invoice)');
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
    expect(Array.from(host.querySelectorAll('ol[aria-label="Reservation steps"] li')).map(li => li.textContent)).toEqual(['✓Resource', '✓Date & Time', '✓Add-Ons', '4Reservation Summary']);
    const k = summary().querySelector('[data-testid="kitchen-reservation"]') as HTMLElement;
    expect(Array.from(k.querySelectorAll('dt')).slice(0, 4).map(d => d.textContent)).toEqual(['Resource', 'Date', 'Time', 'Hours']);
    expect(k.querySelector('dd')!.textContent).toBe('Cook Station');
    expect(Array.from(k.querySelectorAll('ul li em')).map(e => e.textContent)).toEqual(['Included']);
    expect(Array.from(k.querySelectorAll('[data-testid="allowance"] dl dd')).map(d => d.textContent)).toEqual(['10 hours', '0 hours', '2 hours', '8 hours']);
    expect(k.querySelector('[data-testid="allowance-bar"]')!.textContent).toBe('2 of 10 hours allocated · 8 hours remaining');
    expect(k.querySelector('[data-testid="kitchen-charge"]')!.textContent).toBe('Kitchen Charge$0.00');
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
    expect(Array.from(step.querySelectorAll('[aria-label="Add-On type"] button')).map(b => b.textContent)).toEqual(['Storage', 'Equipment', 'Services']);
    expect(step.textContent).toContain('Items may not be delivered, dropped off or stored outside authorized reservation or storage periods without an active paid storage allocation.');
    expect(step.querySelectorAll('[data-rate]').length).toBe(12);
    await click(step.querySelector('[data-rate="full-refrigerator:1-shelf"] input[type="checkbox"]') as Element);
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
    expect(Array.from(host.querySelectorAll('ol[aria-label="Reservation steps"] li')).map(li => (li.textContent || '').replace(/^[✓\d]/, ''))).toEqual(['Resource', 'Date & Time', 'Reservation Summary']);
    await click(next());
    expect(summary().querySelector('[data-testid="summary-add-ons"]')).toBeNull();
    await click(btn(/^Edit Reservation$/, summary()));
    expect(summary()).toBeNull();
  });

  it('shows the intro strip and "How Reservations Work" opens Policies', async () => {
    const went: string[] = [];
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" onNavigate={t => went.push(t)} />);
    expect(host.textContent).toContain('Pick the type, a day, your time and the equipment.');
    await click(btn(/How Reservations Work/));
    expect(went).toEqual(['policies']);
    expect(host.textContent).not.toContain('Confirmed');
  });

  it('phone: the bottom bar shows items and hours and continues to the summary', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />, 'phone');
    expect(cart()).toBeNull();
    await pickHours();
    await answer('No additional storage required.');
    expect(host.querySelector('.bfBar')!.textContent).toContain('1 item · 2 h');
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
    expect(host.querySelector('[data-testid="zone-line"]')!.textContent).toMatch(/^Times are in your time zone \(GMT[-+][\d:]+\)$/);
    await pickHours();
    await answer('No additional storage required.');
    await click(next());
    return summary();
  };
  it('India: the time panel and Review say GMT+5:30, and Review gives the kitchen clock once', async () => {
    asDevice('Asia/Kolkata');
    const dialog = await review();
    expect(dialog.querySelector('[data-testid="zone-line"]')!.textContent).toBe('Times are in your time zone (GMT+5:30)');
    expect(dialog.querySelectorAll('[data-testid="facility-clock"]').length).toBe(1);
    expect(dialog.querySelector('[data-testid="facility-clock"]')!.textContent).toMatch(/^At Flavors: \w{3}, \w{3} \d+ · \d+:\d\d [AP]M - \d+:\d\d [AP]M E[SD]T$/);
  });
  it('same zone as the kitchen: only the zone line, no kitchen clock', async () => {
    asDevice('America/New_York');
    const dialog = await review();
    expect(dialog.querySelector('[data-testid="zone-line"]')!.textContent).toMatch(/^Times are in your time zone \(GMT-[45]\)$/);
    expect(dialog.querySelector('[data-testid="facility-clock"]')).toBeNull();
  });
});
