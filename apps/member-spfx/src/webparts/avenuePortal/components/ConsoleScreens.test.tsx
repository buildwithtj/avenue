/** @jest-environment jsdom */
// Must stay above the imports (tests are precompiled, so jest.mock is not hoisted). Equipment photos: drawing tests run with no bundled photo; one test below switches a photo on.
const mockArtPhoto = jest.fn((_k: string): string | undefined => undefined);
jest.mock('../assets', () => ({ ...jest.requireActual('../assets'), artPhoto: (k: string) => mockArtPhoto(k) }));
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import s from './Site.module.scss';
import ds from './DateSelect.module.scss';
import { addDays, localDay, zonedToUtc } from '../../../avenue/calendar';
import type { ICalendarEntry, IFacility, INotice, IMyRequest, IResource } from '../../../avenue/contracts';
import { IMMERSIVE_CLASS, forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';
import CalendarView from './CalendarView';
import { EquipmentArt, equipmentArt } from './EquipmentArt';
import HomeView from './HomeView';
import MyBookings from './MyBookings';
import NoticesView from './NoticesView';
import { SizeContext } from './motion';
import { NOTICES_READ_KEY } from '../../../avenue/ui-helpers';


(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TZ = 'America/New_York';
const facility: IFacility = { facilityId: 'f', title: 'Flavors Hub', timeZone: TZ, earlyEntryMinutes: 30, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
const U = (id: string, title: string, category: IResource['category'], sortOrder: number, extra: Partial<IResource> = {}): IResource =>
  ({ resourceId: id, title, kind: category === 'Prep table' ? 'Prep table' : 'Equipment', category, sortOrder, bookable: true, ...extra });
const resources: IResource[] = [
  U('stove-1', 'Stove #1', 'Stove', 1), U('stove-2', 'Stove #2', 'Stove', 2), U('grill-1', 'Flat Top Gas Grill #1', 'Grill', 3),
  U('prep-1', 'Prep table 1', 'Prep table', 4), U('prep-2', 'Prep table 2', 'Prep table', 5), U('prep-3', 'Prep table 3', 'Prep table', 6)
];

const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
const click = async (el: unknown): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); };
const button = (re: RegExp, within: ParentNode = document.body): HTMLButtonElement | undefined => Array.from(within.querySelectorAll('button')).find(b => re.test(b.textContent || '') || re.test(b.getAttribute('aria-label') || ''));
const setReduced = (reduced: boolean): void => {
  (window as unknown as { matchMedia: unknown }).matchMedia = (): unknown => ({ matches: reduced, addEventListener: (): void => undefined, removeEventListener: (): void => undefined });
};

let host: HTMLDivElement;
let root: Root;
let rect: jest.SpyInstance;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear();
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return (this.hasAttribute('data-track') ? { left: 0, width: 960, top: 0, height: 52, right: 960, bottom: 52, x: 0, y: 0 } : { left: 0, width: 1200, top: 0, height: 10, right: 1200, bottom: 10, x: 0, y: 0 }) as DOMRect;
  });
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); forceReleaseImmersive(); delete (window as unknown as { matchMedia?: unknown }).matchMedia; });

describe('top bar and shell', () => {
  const notices: INotice[] = [{ id: 1, title: 'Stove #2 serviced', body: 'x', category: 'Maintenance', pinned: true, publishedUtc: '2026-11-10T15:00:00Z' }];
  const source = {
    getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => notices,
    listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => []
  } as never;
  const mountPortal = async (immersive: boolean): Promise<void> => {
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" immersive={immersive} />); });
    await flush();
  };
  it('someone signed in without a membership sees the join screen instead of booking', async () => {
    const none = { ...(source as object), getMyMembership: async () => undefined, listPlans: async () => [], listMyHostRequests: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={none} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(host.textContent).toContain('Become a member');
    expect(host.querySelector('[data-section="home"]')).toBeNull();
  });
  it('a former member (no membership row, earlier requests on record) sees the inactive screen, not Join', async () => {
    const gone = { ...(source as object), getMyMembership: async () => undefined, listMyRequests: async () => [{ requestId: 'r1', status: 'Approved' }], listPlans: async () => [], listMyHostRequests: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={gone} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(host.textContent).toContain('Your membership is not active');
    expect(host.textContent).not.toContain('Become a member');
    expect(host.querySelector('[data-section="home"]')).toBeNull();
  });
  it('a failed membership read never shows the join screen', async () => {
    const broken = { ...(source as object), getMyMembership: async () => { throw new Error('400'); } } as never;
    await act(async () => { root.render(<AvenuePortal source={broken} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(host.textContent).not.toContain('Become a member');
  });
  it('sidebar (wide layout) lists the member and account pages with the active page marked', async () => {
    await mountPortal(false);
    const side = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    const labels: string[] = Array.from(side.querySelectorAll('button')).map(b => (b.textContent || '').trim());
    expect(labels.slice(0, 4)).toEqual(['Home', 'Reservations', 'My reservations', 'Schedule']);
    expect(side.querySelector('[aria-current="page"]')?.textContent).toContain('Home');
    expect(document.body.textContent).toContain('Need a hand?');
  });
  it('moves the active state with navigation and shows initials (sidebar, wide layout)', async () => {
    await mountPortal(false);
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    expect(Array.from(nav.querySelectorAll('button')).map(b => (b.textContent || '').trim()).slice(0, 4)).toEqual(['Home', 'Reservations', 'My reservations', 'Schedule']);
    const current = (): string => (nav.querySelector('[aria-current="page"]')?.textContent || '').trim();
    expect(current()).toBe('Home');
    await click(button(/^Reservations$/, nav));
    expect(current()).toBe('Reservations');
    expect(document.querySelector('[aria-label="Make a reservation"]')).not.toBeNull();
    await click(button(/^Schedule$/, nav));
    expect(current()).toBe('Schedule');
    expect(document.querySelector('button[aria-label$="account menu"]')?.textContent).toContain('AC');
  });
  it('works with and without full screen: the menu toggles the page chrome', async () => {
    await mountPortal(true);
    expect(document.body.classList.contains(IMMERSIVE_CLASS)).toBe(true);
    await click(document.querySelector('button[aria-label$="account menu"]'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
    const full = (): HTMLElement => Array.prototype.slice.call(document.querySelectorAll('[role="switch"]')).filter((b: HTMLElement) => /Full screen/.test(b.textContent || ''))[0] as HTMLElement;
    expect(full().getAttribute('aria-checked')).toBe('true');
    await click(full());
    expect(document.body.classList.contains(IMMERSIVE_CLASS)).toBe(false);
    await click(full());
    expect(document.body.classList.contains(IMMERSIVE_CLASS)).toBe(true);
  });
});

describe('my bookings', () => {
  const start = new Date(Date.now() + 2 * 86400000).toISOString();
  const req: IMyRequest = { requestId: 'req-1', space: 'Kitchen', equipmentIds: ['stove-1', 'prep-1'], startUtc: start, endUtc: new Date(Date.parse(start) + 3 * 3600000).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved', note: 'See you then' };
  const src = { listMyRequests: async () => [req], submitCancel: async () => undefined, submitExtension: async () => undefined } as never;
  const mount = async (deepLink?: { bookingId: string; action?: string }): Promise<void> => {
    await act(async () => { root.render(<MyBookings source={src} facility={facility} resources={resources} onBook={() => undefined} deepLink={deepLink} />); });
    await flush();
  };
  it('groups by day and the drawer shows the three windows, Extend, Cancel and a calendar download', async () => {
    await mount();
    expect(document.querySelector('[data-booking="req-1"]')).not.toBeNull();
    expect(document.querySelectorAll('[aria-label^="Next 31 days"] .' + ds.ok).length).toBe(1);
    await click(document.querySelector('[data-booking="req-1"] button'));
    const sheet = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(sheet.textContent).toContain('Entry');
    expect(sheet.textContent).toContain('Start');
    expect(sheet.textContent).toContain('Clean-up until');
    expect(sheet.textContent).toContain('See you then');
    expect(button(/^Extend$/, sheet)).toBeDefined();
    expect((document.querySelector('aside[aria-label="Your booking"]') || sheet).getBoundingClientRect).toBeDefined();
    expect(button(/Cancel reservation/, sheet)).toBeDefined();
    let href = '';
    const spy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { href = this.href; });
    await click(button(/Add to calendar/, sheet));
    spy.mockRestore();
    expect(decodeURIComponent(href)).toContain('BEGIN:VCALENDAR');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  // Types into whatever has focus, one key at a time, like a person: a sheet that steals focus after a key loses the rest.
  const typeKeys = async (el: HTMLTextAreaElement, text: string): Promise<void> => {
    await act(async () => { el.focus(); });
    for (const ch of text) {
      const target = document.activeElement as HTMLTextAreaElement;
      if (target.tagName !== 'TEXTAREA') { return; }
      await act(async () => {
        (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value') as PropertyDescriptor).set!.call(target, target.value + ch);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
  };
  const soon = (o: Partial<IMyRequest>): IMyRequest => ({ ...req, startUtc: new Date(Date.now() + 5 * 3600000).toISOString(), endUtc: new Date(Date.now() + 7 * 3600000).toISOString(), ...o });
  it('Ask to cancel (under 24 h) sends the whole typed message, not just its first letter', async () => {
    const sent: unknown[][] = [];
    const s2 = { listMyRequests: async () => [soon({})], submitCancel: async (...a: unknown[]) => { sent.push(a); }, submitExtension: async () => undefined } as never;
    await act(async () => { root.render(<MyBookings source={s2} facility={facility} resources={resources} onBook={() => undefined} />); });
    await flush();
    await click(document.querySelector('[data-booking="req-1"] button'));
    await click(button(/^Ask to cancel$/, document.querySelector('[role="dialog"]') as HTMLElement));
    await typeKeys(document.querySelector('textarea') as HTMLTextAreaElement, 'gaptest cancel, the delivery fell through');
    expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('gaptest cancel, the delivery fell through');
    await click(button(/^Yes, send$/));
    await flush();
    expect(sent[0][0]).toBe('req-1');
    expect(sent[0][2]).toBe('gaptest cancel, the delivery fell through');
  });
  it('a Pending request offers a plain Withdraw request (no message), sent as the cancel item', async () => {
    const sent: unknown[][] = [];
    const s2 = { listMyRequests: async () => [soon({ status: 'Pending' })], submitCancel: async (...a: unknown[]) => { sent.push(a); }, submitExtension: async () => undefined } as never;
    await act(async () => { root.render(<MyBookings source={s2} facility={facility} resources={resources} onBook={() => undefined} />); });
    await flush();
    await click(document.querySelector('[data-booking="req-1"] button'));
    const drawer = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(button(/Ask to cancel/, drawer)).toBeUndefined();
    await click(button(/^Withdraw request$/, drawer));
    expect(document.body.textContent).toContain('Withdraw this request?');
    expect(document.querySelector('textarea')).toBeNull();
    await click(button(/^Yes, withdraw$/));
    await flush();
    expect(sent[0][0]).toBe('req-1');
    expect(sent[0][2]).toBeUndefined();
  });
  it('more than 5 units: shows 5 rows and a Show all button that reveals the rest', async () => {
    const many: IResource[] = Array.from({ length: 7 }, (_, i) => U(`u-${i}`, `Unit ${i}`, 'Stove', i));
    const big: IMyRequest = { ...req, equipmentIds: many.map(m => m.resourceId) };
    const bigSrc = { listMyRequests: async () => [big], submitCancel: async () => undefined, submitExtension: async () => undefined } as never;
    await act(async () => { root.render(<MyBookings source={bigSrc} facility={facility} resources={many} onBook={() => undefined} />); });
    await flush();
    await click(document.querySelector('[data-booking="req-1"] button'));
    const rows = (): number => document.querySelectorAll('[data-testid="equipment-rows"] li').length;
    expect(rows()).toBe(5);
    await click(button(/^Show all 7 items$/));
    expect(rows()).toBe(7);
    expect(button(/^Show fewer$/)?.getAttribute('aria-expanded')).toBe('true');
  });
  it('the details sheet offers Check in only for an approved booking starting within 24 h, and passes its id', async () => {
    const soon: IMyRequest = { ...req, requestId: 'req-soon', startUtc: new Date(Date.now() + 3 * 3600000).toISOString(), endUtc: new Date(Date.now() + 6 * 3600000).toISOString() };
    const picked: (string | undefined)[] = [];
    const two = { listMyRequests: async () => [soon, req], submitCancel: async () => undefined, submitExtension: async () => undefined } as never;
    await act(async () => { root.render(<MyBookings source={two} facility={facility} resources={resources} onBook={() => undefined} onCheckIn={id => picked.push(id)} />); });
    await flush();
    await click(document.querySelector('[data-booking="req-1"] button'));
    expect(button(/^Check in$/, document.querySelector('[role="dialog"]') as HTMLElement)).toBeUndefined();
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    await click(document.querySelector('[data-booking="req-soon"] button'));
    await click(button(/^Check in$/, document.querySelector('[role="dialog"]') as HTMLElement));
    expect(picked).toEqual(['req-soon']);
  });
  it('the Upcoming and Past switch changes the list', async () => {
    await mount();
    await click(button(/^Past$/));
    expect(document.querySelector('[data-booking="req-1"]')).toBeNull();
  });
  it('?booking=<id>&action=extend opens the drawer and the Extend dialog', async () => {
    await mount({ bookingId: 'req-1', action: 'extend' });
    const titles = Array.from(document.querySelectorAll('[role="dialog"]')).map(d => d.getAttribute('aria-label'));
    expect(titles).toEqual(['Reservation details', 'Extend your reservation']);
  });
});

describe('home (client feedback, 3 Dec 2026)', () => {
  const now = Date.now();
  const R = (id: string, startH: number, lenH: number, status: IMyRequest['status'] = 'Approved'): IMyRequest => ({ requestId: id, space: 'Kitchen', equipmentIds: ['stove-1'], startUtc: new Date(now + startH * 3600000).toISOString(), endUtc: new Date(now + (startH + lenH) * 3600000).toISOString(), cancelSent: false, cancelRequested: false, status });
  const src = (requests: IMyRequest[], calendar: ICalendarEntry[] = []): never => ({ listMyRequests: async () => requests, listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => calendar, listNotices: async () => [], getMyMembership: async () => ({ monthlyHours: 10 }), listMyInvoices: async () => [] }) as never;
  const mountAt = async (source: never, size: 'wide' | 'mid' | 'phone' = 'wide', onBook?: (k?: string, day?: string) => void, onNavigate: (t: string) => void = () => undefined): Promise<void> => {
    await act(async () => { root.render(<SizeContext.Provider value={size}><HomeView source={source} data={{ facility, resources, tables: [] }} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={onNavigate as never} onBook={onBook as never} /></SizeContext.Provider>); });
    await flush();
  };
  it('uses the client\'s words: time-of-day greeting, title, the line under it, Make a Reservation and View My Reservations', async () => {
    const went: string[] = []; const booked: unknown[][] = [];
    await mountAt(src([]), 'wide', (...a) => booked.push(a), t => went.push(t));
    expect(document.querySelector('[data-testid="home-greeting"]')!.textContent).toMatch(/^Good (morning|afternoon|evening), Ana\.$/);
    expect(document.querySelector('h1')!.textContent).toBe('Your Business. Your Workspace.');
    expect(document.body.textContent).toContain('Manage your reservations, access facility resources, maintain your compliance, and stay connected to your culinary community.');
    await click(button(/^Make a Reservation$/));
    await click(button(/^View My Reservations$/));
    expect([booked.length, went]).toEqual([1, ['bookings']]);
  });
  it('removed: month KPI cards, plan card, notices, shortcuts and the kitchen photo tiles; one Make a Reservation at every width', async () => {
    for (const size of ['wide', 'mid', 'phone'] as const) {
      await mountAt(src([]), size);
      for (const gone of ['[data-testid="hours-block"]', '[aria-label="My plan"]', '[aria-label="Latest notices"]', '[aria-label="Notices from Flavors"]', 'nav[aria-label="Quick actions"]', 'ul[class*="kbSlider"]']) { expect([size, gone, document.querySelector(gone)]).toEqual([size, gone, null]); }
      expect(Array.from(document.querySelectorAll('button')).filter(b => /Make a Reservation|Book/.test(b.textContent || '')).length).toBe(1);
      expect(document.querySelector('[data-testid="upcoming-empty"]')!.textContent).toBe('No upcoming reservations.');
    }
  });
  it('Upcoming Reservations: the next one with Starts in, Entry opens, the day and times, +N more and View Booking', async () => {
    const opened: string[] = [];
    await act(async () => { root.render(<HomeView source={src([R('a', 2, 3), R('b', 30, 2), R('c', 50, 2, 'Pending'), R('old', -5, 1, 'Declined')])} data={{ facility, resources, tables: [] }} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={() => undefined} onOpenBooking={id => opened.push(id)} />); });
    await flush();
    const card = document.querySelector('[data-testid="next-reservation"]') as HTMLElement;
    const lines = Array.from(card.querySelectorAll('p')).map(p => p.textContent);
    expect(lines[0]).toMatch(/^Starts in (1 h 5\d min|2 h( \d+ min)?)$/);
    expect(lines[1]).toMatch(/^Entry opens \d{1,2}:\d\d\s[AP]M$/);
    expect(lines[2]).toMatch(/^(Today|Tomorrow), \d{1,2}:\d\d\s[AP]M – \d{1,2}:\d\d\s[AP]M$/);
    expect(card.textContent).toContain('+2');
    await click(button(/^View Booking$/, card));
    expect(opened).toEqual(['a']);
  });
  it('Open calendar: seven days in words, and a day opens Reservations on that day', async () => {
    const booked: unknown[][] = [];
    const dtz: string = Intl.DateTimeFormat().resolvedOptions().timeZone; // Home shows the device clock
    const d3: string = addDays(localDay(new Date(), dtz), 3);
    const e: ICalendarEntry = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['stove-1'], memberName: 'Sample Bakery', startUtc: zonedToUtc(d3, '10:00', dtz), endUtc: zonedToUtc(d3, '12:00', dtz) };
    await mountAt(src([], [e]), 'wide', (...a) => booked.push(a));
    const rows = Array.from(document.querySelectorAll('[data-testid="open-calendar"] button')) as HTMLElement[];
    expect(rows.length).toBe(7);
    const texts = rows.map(r => r.querySelector('span')!.textContent || '');
    for (const t of texts) { expect(t).toMatch(/^(Free all day|Open all day · some equipment busy .+|Busy .+)$/); }
    expect(texts[3]).toMatch(/^Open all day · some equipment busy 10:00 – 12:00 PM$|^Open all day · some equipment busy 10:00 AM – 12:00 PM$/);
    expect(texts[4]).toBe('Free all day');
    await click(rows[3]);
    expect(booked[0]).toEqual([undefined, d3]);
  });
});

describe('bell panel', () => {
  it('opens below the bell with a notch, and Escape closes it', async () => {
    const source = { getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    await click(document.querySelector('button[aria-label^="Notifications"]') as HTMLElement);
    expect(document.querySelector('[role="menu"][aria-label="Notifications"]')).not.toBeNull();
    expect(document.querySelector('[class*="bellNotch"]')).not.toBeNull();
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await new Promise(resolve => setTimeout(resolve, 300)); });
    expect(document.querySelector('[role="menu"][aria-label="Notifications"]')).toBeNull();
  });
});

describe('shell wordmark', () => {
  it('renders once on Book, Schedule and My bookings, and not on Home', async () => {
    const source = { getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const marks = (): number => document.querySelectorAll('[data-testid="shell-wordmark"]').length;
    expect(marks()).toBe(0);
    for (const name of [/^Reservations$/, /^Schedule$/, /^My reservations$/]) {
      const b = Array.from(document.querySelectorAll('nav button, nav a')).filter(x => name.test((x.textContent || '').trim()))[0] as HTMLElement;
      expect(b).toBeDefined();
      await click(b); await flush();
      expect(marks()).toBe(1);
    }
  });
});

describe('footer More links', () => {
  it('opens a sheet titled More links with the policy rows, and a row closes it', async () => {
    const source = { getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyEventRequests: async () => [], listMyEventChecklists: async () => [], listMyStorage: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(document.querySelector('details')).toBeNull();
    const open = Array.from(document.querySelectorAll('button')).filter(b => b.textContent === 'More links')[0] as HTMLButtonElement;
    await click(open);
    const dlg = document.querySelector('[role="dialog"][aria-label="More links"]') as HTMLElement;
    expect(dlg).not.toBeNull();
    const rows = dlg.querySelectorAll('nav[aria-label="More links"] button');
    expect(rows.length).toBeGreaterThan(0);
    await click(rows[0] as HTMLElement);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
    expect(document.querySelector('[role="dialog"][aria-label="More links"]')).toBeNull();
  });
});

describe('schedule', () => {
  const today = localDay(new Date(), TZ);
  const e: ICalendarEntry = { bookingId: 'b', resourceId: '', space: 'Kitchen', equipmentIds: ['stove-1'], memberName: 'Sample Bakery', startUtc: zonedToUtc(today, '12:00', TZ), endUtc: zonedToUtc(today, '14:00', TZ) };
  const src = { listCalendar: async () => [e] } as never;
  it('shows the board with a lane per unit and switches to the week heat view', async () => {
    await act(async () => { root.render(<CalendarView source={src} facility={facility} resources={resources} />); });
    await flush();
    await click(button(/^Equipment$/));
    await flush();
    expect(document.querySelector('[data-unit="stove-1"]')?.textContent).toMatch(/Next booking|In use|bookings?|Free for the rest of today/);   // the sample bookings end at 18:00 UTC, so later in the day a unit reads Free
    await click(button(/^Week$/));
    await flush();
    const boxes = Array.from(document.querySelectorAll('[aria-label="Week calendar"] [role="gridcell"]'));
    expect(boxes.length).toBe(7);
    const box = boxes.filter(b => /, 1 booking$/.test(b.getAttribute('aria-label') || ''))[0] as HTMLElement;
    expect(box).toBeDefined();
    expect(box.textContent).toMatch(/\d{1,2}:\d{2} [AP]M - \d{1,2}:\d{2} [AP]M/);
    expect(box.textContent).not.toContain('Sample Bakery');
    await click(box);
    await flush();
    expect(box.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('[aria-label="Selected day"]')?.textContent).toContain('Sample Bakery');
    expect(document.body.textContent).not.toContain('Timeline');
  });
  it('opens a booked day in a sheet on phones, so the member does not scroll past the month grid', async () => {
    await act(async () => { root.render(<SizeContext.Provider value="phone"><CalendarView source={src} facility={facility} resources={resources} /></SizeContext.Provider>); });
    await flush();
    const cell = Array.from(document.querySelectorAll('[role="gridcell"]')).find(c => /, [1-9]\d* booking/.test(c.getAttribute('aria-label') || ''));
    expect(cell).toBeDefined();
    await click(cell);
    await flush();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Sample Bakery');
  });
  it('shows an error instead of an empty schedule when loading fails', async () => {
    const bad = { listCalendar: async () => { throw new Error('offline'); } } as never;
    await act(async () => { root.render(<CalendarView source={bad} facility={facility} resources={resources} />); });
    await flush();
    expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/could not load the (schedule|calendar)/);
  });
});

describe('notices', () => {
  const n = (id: number, title: string, category: INotice['category'], pinned: boolean, body: string, day: number): INotice => ({ id, title, body, category, pinned, publishedUtc: `2026-11-${10 + day}T15:00:00Z` });
  const list: INotice[] = [
    n(1, 'Newest general', 'General', false, 'Short body', 5),
    n(2, 'Old pinned', 'Maintenance', true, 'x'.repeat(100) + '\n\n<b>bold?</b> <img src=x onerror=alert(1)>' + 'y'.repeat(100), 1),
    n(3, 'Urgent one', 'Urgent', false, 'Water off', 3)
  ];
  it('lists pinned first in groups, filters, opens a notice in the drawer, tracks unread and shows markup as text', async () => {
    const src = { listNotices: async () => list } as never;
    await act(async () => { root.render(<NoticesView source={src} facility={facility} />); });
    await flush();
    const titles = (): string[] => Array.from(document.querySelectorAll('[data-notice] strong')).map(h => h.textContent || '');
    expect(titles()).toEqual(['Old pinned', 'Newest general', 'Urgent one']);
    expect(Array.from(document.querySelectorAll('h3')).map(h => h.textContent)[0]).toBe('Pinned');
    expect(document.querySelectorAll('[data-testid="unread-dot"]').length).toBe(3);
    await click(button(/^Urgent/));
    expect(titles()).toEqual(['Urgent one']);
    await click(button(/^Urgent/)); // 1.10: tapping the active chip again clears the filter (no separate "All" chip)
    await act(async () => { (document.querySelector('[data-notice="2"] button') as HTMLButtonElement).click(); });
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-label')).toBe('Old pinned');
    expect(dialog.querySelector('b')).toBeNull();
    expect(dialog.textContent).toContain('<b>bold?</b>');
    expect(document.querySelectorAll('[data-testid="unread-dot"]').length).toBe(2);
    expect(JSON.parse(localStorage.getItem(NOTICES_READ_KEY) as string)).toEqual([2]);
    await act(async () => { (dialog.querySelector('[aria-label="Close"]') as HTMLButtonElement).click(); });
    await click(button(/^Unread/));
    expect(titles()).toEqual(['Newest general', 'Urgent one']);
    await click(button(/Mark all as read/));
    expect(document.querySelectorAll('[data-testid="unread-dot"]').length).toBe(0);
    expect(document.body.textContent).toContain('You are all caught up.');
  });
  it('shows an empty state', async () => {
    await act(async () => { root.render(<NoticesView source={{ listNotices: async () => [] } as never} facility={facility} />); });
    await flush();
    expect(document.body.textContent).toContain('No notices right now.');
  });
});

describe('equipment artwork', () => {
  it('picks artwork by category, id or title', () => {
    expect(equipmentArt('Stove')).toBe('stove');
    expect(equipmentArt('oven-low', 'Convection Oven (Lower)', 'Oven')).toBe('oven-lower');
    expect(equipmentArt('pizza-up', 'Pizza Oven 1 (Upper)', 'Pizza oven')).toBe('pizza');
    expect(equipmentArt('stove-1', 'Gas Stove w/Under Oven #1', 'Stove')).toBe('stove');
    expect(equipmentArt('fryer-table', 'Open Equipment Table Under Hood for Fryer', 'Other')).toBe('fryer');
    expect(equipmentArt('rack-1', "Baker's Rack #1", 'Other')).toBe('rack');
    expect(equipmentArt('fridge-1', 'Reach-In Double Door Refrigerator #1', 'Fridge')).toBe('fridge');
  });
  it('draws the SVG, and a non-empty PhotoUrl overrides it with an img that has alt text', async () => {
    await act(async () => { root.render(<><EquipmentArt unit={resources[0]} /><EquipmentArt unit={{ ...resources[1], photoUrl: 'https://example.com/s2.jpg' }} /></>); });
    expect(host.querySelector('[data-art="stove"] svg')?.getAttribute('aria-label')).toBe('Stove #1');
    const img = host.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('alt')).toBe('Stove #2');
    expect(img.getAttribute('src')).toBe('https://example.com/s2.jpg');
    expect(host.querySelectorAll('svg').length).toBe(1);
  });
  it('shows the bundled photo for its kind (alt = unit title) when the unit has no PhotoUrl', async () => {
    mockArtPhoto.mockImplementation((k: string) => (k === 'stove' ? 'data:image/jpeg;base64,AAAA' : undefined));
    await act(async () => { root.render(<EquipmentArt unit={resources[0]} />); });
    const img = host.querySelector('[data-m="small"] img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');
    expect(img.getAttribute('alt')).toBe('Stove #1');
    expect(host.querySelector('svg')).toBeNull();
    mockArtPhoto.mockImplementation(() => undefined);
  });
  it('photos go through the Media slot: a sized box, and on a load error the drawing fills the same box (1.17.17)', async () => {
    mockArtPhoto.mockImplementation(() => 'data:image/jpeg;base64,AAAA');
    await act(async () => { root.render(<EquipmentArt unit={resources[0]} size="md" />); });
    const slot = host.querySelector('[data-m="thumb"]') as HTMLElement;
    expect(slot.getAttribute('data-state')).toBe('loading');
    await act(async () => { (slot.querySelector('img') as HTMLImageElement).dispatchEvent(new Event('error')); });
    expect(host.querySelector('[data-m="thumb"]')).toBe(slot);
    expect(slot.getAttribute('data-state')).toBe('failed');
    expect(slot.querySelector('img')).toBeNull();
    expect(slot.querySelector('[data-art="stove"] svg')).not.toBeNull();
    mockArtPhoto.mockImplementation(() => undefined);
  });
  it('bundles a photo for every equipment kind the client has', () => {
    const real = jest.requireActual('../assets') as { artPhoto: (k: string) => string | undefined };
    for (const k of ['stove', 'flattop', 'oven', 'oven-upper', 'oven-lower', 'warmer', 'pizza', 'prep', 'fryer', 'rack', 'fridge']) { expect(real.artPhoto(k)).toMatch(/^data:image\/jpeg;base64,/); }
    expect(real.artPhoto('home')).toBeUndefined();
  });
  it('animates only when motion is allowed', async () => {
    setReduced(false);
    await act(async () => { root.render(<EquipmentArt unit={resources[0]} />); });
    expect(host.querySelector('.' + s.aFlame)).not.toBeNull();
    act(() => root.unmount()); root = createRoot(host);
    setReduced(true);
    await act(async () => { root.render(<EquipmentArt unit={resources[0]} />); });
    expect(host.querySelector('.' + s.aFlame)).toBeNull();
    expect(host.querySelector('.' + s.aSteam)).toBeNull();
  });
});
