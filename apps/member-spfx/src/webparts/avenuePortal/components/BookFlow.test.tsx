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
const cart = (): Element => host.querySelector('aside[aria-label="Your reservation"]') as Element;
const pick = async (label: string, i: number): Promise<void> => {
  await click(Array.from(host.querySelectorAll('button')).find(b => (b.textContent || '').startsWith(label)) as Element);
  const hours = Array.from(document.body.querySelectorAll('button[aria-pressed]')).filter(b => /^\d+ (AM|PM)$/.test(b.getAttribute('aria-label') || '') && !(b as HTMLButtonElement).disabled);
  await click(hours[i]);
  const chip = Array.from(document.body.querySelectorAll('button')).find(b => /^:\d\d$/.test(b.textContent || ''));
  if (chip) { await click(chip); }
};
/** Tomorrow (never in the past), then its first free window (two hours). */
const pickHours = async (): Promise<void> => {
  await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[1]);
  await pick('Start', 1);
};

describe('BookFlow (v7 Book)', () => {
  it('3 Dec 2026: a picked piece that is booked at the picked time stays, with a warning and three choices', async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(localDay(new Date(), tz), 1);
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'Other', startUtc: zonedToUtc(tomorrow, '00:00', tz), endUtc: zonedToUtc(addDays(tomorrow, 1), '00:00', tz) };
    const sent: unknown[][] = []; const msgs: unknown[][] = [];
    const src = { ...(source(sent) as unknown as Record<string, unknown>), listCalendar: async () => [busy], submitSupportMessage: async (...a: unknown[]) => { msgs.push(a); } } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[1]);
    const status = (): string => (host.querySelector('[data-unit-row="s1"] [data-testid="unit-status"]') as HTMLElement).textContent || '';
    expect(status()).toBe('Busy all day');
    await pick('Start', 1);
    expect(status()).toMatch(/^Busy at your time · free from 12:00\s?AM [A-Z][a-z]{2}$/);
    // Kept in the cart, not removed; the busy piece can still be added (no disabled +).
    expect(cart().querySelector('ul')!.textContent).toContain('Stove 1');
    expect((host.querySelector('button[data-unit="s1"]') as HTMLButtonElement).disabled).toBe(false);
    const panel = host.querySelector('[data-testid="clash"]') as HTMLElement;
    expect(panel.textContent).toContain('Stove 1 is already booked at this time.');
    expect(Array.from(panel.querySelectorAll('button')).map(b => b.textContent)).toEqual(['Pick another time', 'Pick other equipment', 'Request assistance']);
    expect(btn(/Review request/, cart()).disabled).toBe(true);
    expect(cart().textContent).toContain('Pick another time, other equipment, or request assistance');
    // Request assistance: Review opens, the sheet says what happens, Send sends the reservation and one message to Flavors.
    await click(btn(/^Request assistance$/, panel));
    expect(btn(/Review request/, cart()).disabled).toBe(false);
    await click(btn(/Review request/, cart()));
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect((dialog.querySelector('[data-testid="review-assist"]') as HTMLElement).textContent).toContain('Flavors will ask the member who has it about sharing');
    await click(btn(/Send request/, dialog));
    expect(sent.length).toBe(1);
    expect((sent[0][0] as { equipmentIds: string[] }).equipmentIds).toContain('s1');
    expect(msgs.length).toBe(1);
    const [m] = msgs[0] as [{ category: string; subject: string; body: string }];
    expect([m.category, m.subject]).toEqual(['Booking', 'Request assistance: shared equipment']);
    expect(m.body).toContain(sent[0][1] as string);
    expect(m.body).not.toContain('Other');
  });
  it('3 Dec 2026: "Pick other equipment" takes the booked piece out; "Pick another time" opens the start picker', async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(localDay(new Date(), tz), 1);
    const busy = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'Other', startUtc: zonedToUtc(tomorrow, '00:00', tz), endUtc: zonedToUtc(addDays(tomorrow, 1), '00:00', tz) };
    const src = { ...(source() as unknown as Record<string, unknown>), listCalendar: async () => [busy] } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[1]);
    await pick('Start', 1);
    await click(btn(/^Pick another time$/, host.querySelector('[data-testid="clash"]') as HTMLElement));
    expect(document.body.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Start time');
    await act(async () => { (document.body.querySelector('[role="dialog"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); await flush();
    await click(btn(/^Pick other equipment$/, host.querySelector('[data-testid="clash"]') as HTMLElement));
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
    const people = host.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => { (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') as PropertyDescriptor).set!.call(people, '6'); people.dispatchEvent(new Event('input', { bubbles: true })); }); await flush();
    await click(btn(/Review request/, cart()));
    await click(btn(/Send request/, document.body.querySelector('[role="dialog"]') as HTMLElement));
    expect(sent[0][0]).toMatchObject({ space: 'Dining', peopleCount: 6, reservationType: 'Client Tasting' });
    expect((sent[0][0] as { equipmentIds: string[] }).equipmentIds).toContain('s1');
  });

  it('a member who is still Onboarding is told before booking and cannot send a request', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), getMyMembership: async () => ({ monthlyHours: 10, extraHourRate: 25, status: 'Onboarding' }) } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    expect(host.querySelector('[data-testid="book-hold"]')!.textContent).toContain('Your membership is being set up.');
    expect(btn(/^Review request$/).disabled).toBe(true);
    expect(host.textContent).toContain('Reservations open once Flavors approves your account');
  });
  it('an Active member sees no hold notice', async () => {
    const src = { ...(source() as unknown as Record<string, unknown>), getMyMembership: async () => ({ monthlyHours: 10, extraHourRate: 25, status: 'Active' }) } as never;
    await draw(<BookFlow source={src} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    expect(host.querySelector('[data-testid="book-hold"]')).toBeNull();
  });
  it('start then end time updates the summary line', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await click(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]:not([aria-disabled])')[1]);
    // 1.17.14: the panel names the picked day ("Free on Wed, Dec 2:"); "Free today:" only when today is picked.
    expect(host.textContent).toMatch(/Free (today|on \w{3}, \w{3} \d+):/);
    await pick('Start', 1);
    expect(host.textContent).toContain('2 h · ');
    await pick('End', 0);
    expect(host.textContent).toMatch(/\d+ h( \d+ min)? · .* - /);
  });

  it('shows the intro strip and "How reservations work" opens Policies', async () => {
    const went: string[] = [];
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" onNavigate={t => went.push(t)} />);
    expect(host.textContent).toContain('Pick the type, a day, your hours and the equipment.');
    await click(btn(/How reservations work/));
    expect(went).toEqual(['policies']);
    expect(host.textContent).not.toContain('Confirmed');
  });

  it('cart says what is missing, then shows plan-hours usage', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    expect(cart().textContent).toContain('Pick your hours');
    expect(btn(/Review request/, cart()).disabled).toBe(true);
    await pickHours();
    // The booking's own facility-local month: "this month", or e.g. "in December" when the test day falls in the next month.
    expect(cart().textContent).toMatch(/This booking: 2 h · 0 of 10 plan hours used (this month|in [A-Z][a-z]+)/);
    expect(cart().textContent).not.toContain('estimate');
    expect(btn(/Review request/, cart()).disabled).toBe(false);
  });

  it('asks for an item when nothing is in the cart', async () => {
    await draw(<BookFlow source={source()} facility={facility({ minPrepTables: 0 })} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toContain('Add at least one item');
    expect(btn(/Review request/, cart()).disabled).toBe(true);
  });

  it('adds the extra-hours estimate only over the plan', async () => {
    await draw(<BookFlow source={source([], 1)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    expect(cart().textContent).toContain('1 h of it is extra time: 1 h × $25 = $25.00 (estimate, billed with your next payment)');
  });

  it('Review opens the sheet; Send calls submitRequest with the same payload as before', async () => {
    const sent: unknown[][] = [];
    await draw(<BookFlow source={source(sent)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    expect(cart().textContent).toContain('Stove 1');
    await click(btn(/Review request/, cart()));
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-label')).toBe('Review and send');
    expect(dialog.textContent).toContain('Free to cancel up to 24 hours before. Flavors confirms each request.');
    expect((dialog.querySelector('[data-testid="review-hours"]') as HTMLElement).textContent).toMatch(/^Plan hours (this month|in [A-Z][a-z]+)This booking2 hUsed0 of 10 hLeft after8 h$/);
    await click(btn(/Send request/, dialog));
    expect(sent.length).toBe(1);
    const [body, id, catalog] = sent[0] as [Record<string, unknown>, string, unknown];
    expect(Object.keys(body).sort()).toEqual(['endUtc', 'equipmentIds', 'facilityId', 'reservationType', 'space', 'startUtc']);
    expect(body).toMatchObject({ facilityId: 'fac1', space: 'Kitchen' });
    expect((body.equipmentIds as string[]).slice().sort()).toEqual(['p1', 's1']);
    expect(Date.parse(body.endUtc as string) - Date.parse(body.startUtc as string)).toBe(2 * 3600000);
    expect(id).toMatch(/^req-/);
    expect(catalog).toEqual({ equipmentIds: ['s1', 'p1'], totalSeats: undefined });
    expect(document.body.textContent).toContain('Request sent. Flavors will confirm');
  });

  it('1.17.12 review sheet: day, big time with a length tag, three steps, one Equipment list with tags, plan figures, one footnote', async () => {
    await draw(<BookFlow source={source()} facility={facility({ earlyEntryMinutes: 30, cleanupMinutes: 30 })} resources={resources.concat({ resourceId: 'f1', title: 'Reach-In Fridge #1', kind: 'Equipment', category: 'Fridge', sortOrder: 3 })} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(host.querySelector('button[data-unit="s1"]') as Element);
    await click(btn(/Review request/, cart()));
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    const when = dialog.querySelector('[data-testid="review-when"]') as HTMLElement;
    expect(when.querySelectorAll('p')[0].textContent).toMatch(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/);
    expect(when.querySelector('strong')!.textContent).toMatch(/^\d{1,2}:\d\d\s[AP]M - \d{1,2}:\d\d\s[AP]M$/);
    expect(when.querySelector('em')!.textContent).toBe('2 h');
    const steps = Array.from(dialog.querySelectorAll('ol[aria-label="Your time"] > li')) as HTMLElement[];
    expect(steps.map(li => li.querySelector('span')!.textContent)).toEqual(['Entry', 'Booked', 'Clean-up']);
    expect(steps[2].querySelector('b')!.textContent).toMatch(/^until \d/);
    expect(steps[2].querySelector('em')!.textContent).toBe('free');
    const equip = dialog.querySelector('section[aria-label="Cook Station"]') as HTMLElement;
    expect(btn(/^Edit$/, equip)).toBeDefined();
    expect(dialog.querySelectorAll('section[aria-label="Included"]').length).toBe(0);
    expect(equip.textContent).not.toContain('(included)');
    expect(Array.from(equip.querySelectorAll('li em')).map(e => e.textContent)).toEqual(['included', 'included']);
    expect(dialog.textContent).not.toContain('Nothing to pay now');
    for (const sentence of ['Entry from', 'Clean-up until', 'Cancel 24 hours', '(included)']) { expect(dialog.textContent).not.toContain(sentence); }
    expect(btn(/^Send request$/, dialog).className).toBe(btn(/Review request/, cart()).className.replace(/\s*bk7Go/, ''));
  });

  it('1.17.12 review sheet: over the plan, the extra-hours line stays under the figures and "Nothing to pay now" is said', async () => {
    await draw(<BookFlow source={source([], 1)} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(btn(/Review request/, cart()));
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    const hours = dialog.querySelector('[data-testid="review-hours"]') as HTMLElement;
    expect(hours.textContent).not.toContain('Left after');
    expect(hours.textContent).toContain('1 h of it is extra time: 1 h × $25 = $25.00 (estimate, billed with your next payment)');
    expect(dialog.textContent).toContain('Nothing to pay now. Free to cancel up to 24 hours before.');
  });

  it('phone: the bottom bar shows items and hours and opens the same sheet', async () => {
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />, 'phone');
    expect(cart()).toBeNull();
    expect(host.querySelector('.bfBar')!.textContent).toContain('Pick your hours');
    await pickHours();
    expect(host.querySelector('.bfBar')!.textContent).toContain('1 item · 2 h');
    await click(btn(/^Review$/, host.querySelector('.bfBar') as Element));
    expect(document.body.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Review and send');
  });

  it('reduced motion: no GSAP, the sheet is fully visible and Back closes it at once', async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: /:\s*reduce\)/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined });
    expect(motionAllowed()).toBe(false);
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(btn(/Review request/, cart()));
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.style.opacity).toBe('');
    expect(dialog.style.transform).toBe('');
    expect((dialog.previousElementSibling as HTMLElement).style.opacity).toBe('');
    await click(btn(/^Back$/, dialog));
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('motion on: GSAP opens the sheet, and Back unmounts it after the reverse', async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: /no-preference/.test(q), media: q, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined });
    expect(motionAllowed()).toBe(true);
    await draw(<BookFlow source={source()} facility={facility()} resources={resources} tables={[]} onSent={() => undefined} userEmail="m@x" />);
    await pickHours();
    await click(btn(/Review request/, cart()));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.style.opacity).toBe('1');
    await click(btn(/^Back$/, dialog));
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
    await click(btn(/Review request/, cart()));
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
  };
  it('India: the time panel and Review say GMT+5:30, and Review gives the kitchen clock once', async () => {
    asDevice('Asia/Kolkata');
    const dialog = await review();
    expect(host.querySelector('[data-testid="zone-line"]')!.textContent).toBe('Times are in your time zone (GMT+5:30)');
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
