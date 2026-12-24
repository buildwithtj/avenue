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
import { requiredTypesFor } from '../../../avenue/onboardingDocs';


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
    expect(host.textContent).toContain('Become a Member');
  });
  it('a former member (no membership row, earlier requests on record) sees the inactive screen, not Join', async () => {
    const gone = { ...(source as object), getMyMembership: async () => undefined, listMyRequests: async () => [{ requestId: 'r1', status: 'Approved' }], listPlans: async () => [], listMyHostRequests: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={gone} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(host.textContent).toContain('Your Membership Is Not Active');
    expect(host.textContent).not.toContain('Become a Member');
  });
  it('a failed membership read never shows the join screen', async () => {
    const broken = { ...(source as object), getMyMembership: async () => { throw new Error('400'); } } as never;
    await act(async () => { root.render(<AvenuePortal source={broken} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    expect(host.textContent).not.toContain('Become a Member');
  });
  it('sidebar (wide layout) lists the member and account pages with the active page marked', async () => {
    await mountPortal(false);
    const side = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    const labels: string[] = Array.from(side.querySelectorAll('button')).map(b => (b.textContent || '').trim());
    expect(labels.slice(0, 4)).toEqual(['Home', 'Reservations', 'My Reservations', 'Calendar']);
    expect(side.querySelector('[aria-current="page"]')?.textContent).toContain('Home');
    expect(document.body.textContent).toContain('Need a hand?');
  });
  it('moves the active state with navigation and shows initials (sidebar, wide layout)', async () => {
    await mountPortal(false);
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    expect(Array.from(nav.querySelectorAll('button')).map(b => (b.textContent || '').trim()).slice(0, 4)).toEqual(['Home', 'Reservations', 'My Reservations', 'Calendar']);
    const current = (): string => (nav.querySelector('[aria-current="page"]')?.textContent || '').trim();
    expect(current()).toBe('Home');
    await click(button(/^Reservations$/, nav));
    expect(current()).toBe('Reservations');
    expect(document.querySelector('[aria-label="Make a reservation"]')).not.toBeNull();
    await click(button(/^Calendar$/, nav));
    expect(current()).toBe('Calendar');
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
  const start = new Date(Math.floor(Date.now() / 86400000) * 86400000 + 2 * 86400000 + 17 * 3600000).toISOString(); // 12:00 New York, never crosses midnight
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
    expect(button(/Cancel Reservation/, sheet)).toBeDefined();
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
    await click(button(/^Ask to Cancel$/, document.querySelector('[role="dialog"]') as HTMLElement));
    await typeKeys(document.querySelector('textarea') as HTMLTextAreaElement, 'gaptest cancel, the delivery fell through');
    expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('gaptest cancel, the delivery fell through');
    expect(button(/^No, Keep My Reservation$/)).toBeDefined();
    await click(button(/^Yes, Cancel this Reservation$/));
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
    expect(button(/Ask to Cancel/, drawer)).toBeUndefined();
    await click(button(/^Withdraw Request$/, drawer));
    expect(document.body.textContent).toContain('Withdraw This Request?');
    expect(button(/^No, Keep My Request$/)).toBeDefined();
    expect(document.querySelector('textarea')).toBeNull();
    await click(button(/^Yes, Withdraw This Request$/));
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
    await click(button(/^Show All 7 Items$/));
    expect(rows()).toBe(7);
    expect(button(/^Show Fewer$/)?.getAttribute('aria-expanded')).toBe('true');
  });
  it('the details sheet offers Check-In only for an approved reservation that is open today (early window or running), and passes its id', async () => {
    const H = 3600000;
    const open: IMyRequest = { ...req, requestId: 'req-open', startUtc: new Date(Date.now() + 10 * 60000).toISOString(), endUtc: new Date(Date.now() + 3 * H).toISOString() };   // inside the 30 min early window
    const tomorrow: IMyRequest = { ...req, requestId: 'req-tmrw', startUtc: new Date(Date.now() + 30 * H).toISOString(), endUtc: new Date(Date.now() + 33 * H).toISOString() };
    const pending: IMyRequest = { ...open, requestId: 'req-pend', status: 'Pending' };
    const picked: (string | undefined)[] = [];
    const three = { listMyRequests: async () => [open, tomorrow, pending], submitCancel: async () => undefined, submitExtension: async () => undefined } as never;
    await act(async () => { root.render(<MyBookings source={three} facility={facility} resources={resources} onBook={() => undefined} checkIns={[]} onCheckIn={id => picked.push(id)} />); });
    await flush();
    const sheetCheckIn = (): HTMLButtonElement | undefined => button(/^Check-In$/, document.querySelector('[role="dialog"]') as HTMLElement);
    const esc = async (): Promise<void> => { await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); }); };
    await click(document.querySelector('[data-booking="req-tmrw"] button'));
    expect(sheetCheckIn()).toBeUndefined();                       // tomorrow: not offered
    await esc();
    await click(document.querySelector('[data-booking="req-pend"] button'));
    expect(sheetCheckIn()).toBeUndefined();                       // not approved: not offered
    await esc();
    await click(document.querySelector('[data-booking="req-open"] button'));
    await click(sheetCheckIn());
    expect(picked).toEqual(['req-open']);
  });
  it('after the Entry is sent the details sheet offers Check-Out, not Check-In; after the Exit it shows Checked out and no action; progress follows', async () => {
    const H = 3600000;
    const live: IMyRequest = { ...req, requestId: 'req-live', startUtc: new Date(Date.now() - 20 * 60000).toISOString(), endUtc: new Date(Date.now() + 3 * H).toISOString() };
    const entry = { submissionId: 'e1', bookingId: 'req-live', kind: 'Entry', outcome: 'Recorded.' } as never;
    const exit = { submissionId: 'x1', bookingId: 'req-live', kind: 'Exit', outcome: 'Recorded.' } as never;
    const picked: (string | undefined)[] = [];
    const src = { listMyRequests: async () => [live], submitCancel: async () => undefined, submitExtension: async () => undefined } as never;
    const draw = async (checkIns: unknown[]): Promise<void> => { await act(async () => { root.render(<MyBookings source={src} facility={facility} resources={resources} onBook={() => undefined} checkIns={checkIns as never} onCheckIn={(id, k) => picked.push(`${id}:${k}`)} />); }); await flush(); };
    const sheet = (): HTMLElement => document.querySelector('[role="dialog"]') as HTMLElement;
    const esc = async (): Promise<void> => { await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); }); };
    await draw([]);
    await click(document.querySelector('[data-booking="req-live"] button'));
    expect(button(/^Check-In$/, sheet())).toBeDefined();
    await esc();
    await draw([entry]);
    await click(document.querySelector('[data-booking="req-live"] button'));
    expect(button(/^Check-In$/, sheet())).toBeUndefined();
    await click(button(/^Check-Out$/, sheet()));
    expect(picked).toEqual(['req-live:Exit']);
    expect(document.querySelector('[aria-label="Progress: In Progress"]')).not.toBeNull();
    await draw([entry, exit]);
    await click(document.querySelector('[data-booking="req-live"] button'));
    expect(button(/^Check-(In|Out)$/, sheet())).toBeUndefined();
    expect(sheet().textContent).toContain('Checked out');
    expect(document.querySelector('[aria-label="Progress: Done"]')).not.toBeNull();
  });
  it('the Upcoming and Past switch changes the list', async () => {
    await mount();
    await click(button(/^Reservation History$/));
    expect(document.querySelector('[data-booking="req-1"]')).toBeNull();
  });
  it('5 Dec Reservation Guidelines: six headed sections with an icon each and the client\'s text, word for word; no "More details"', async () => {
    await mount();
    await click(document.querySelector('[data-booking="req-1"] button'));
    const sheet = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(sheet.textContent).not.toContain('More details');
    const more = sheet.querySelector('details') as HTMLElement;
    expect(more.querySelector('summary')!.textContent).toBe('Reservation Guidelines');
    const heads = Array.from(more.querySelectorAll('h4'));
    expect(heads.map(h => h.textContent)).toEqual(['Early Access', 'Post-Reservation Cleanup', 'Membership Utilization', 'Reservation Management & Accountability', 'Reservation Extensions', 'Cancellation Policy']);
    heads.forEach(h => expect(h.querySelector('svg')).not.toBeNull());
    const paras: string[] = Array.from(more.querySelectorAll('p')).map(p => p.textContent || '');
    expect(paras).toEqual([
      'Members may access the facility up to 30 minutes before their scheduled reservation for preparation and setup. This time is complimentary and may not be used for production.',
      'Members have 30 complimentary minutes following their scheduled reservation to complete cleanup, sanitize equipment and restore their assigned workspace. All production activities must conclude by the scheduled reservation end time.',
      'Complimentary setup and cleanup periods do not count toward your monthly membership-hour allowance.',
      'Members are responsible for reserving sufficient time to complete their production activities, arriving on time and adhering to their scheduled reservation period. Late arrivals and production overruns must not interfere with another member\'s reservation.',
      'Reserved time represents a commitment of facility capacity, equipment and workspace that would otherwise be available to other members. Accordingly, reservations will not be reduced, credited or refunded due to late arrival, early completion or unused reserved time.',
      'Once a reservation has commenced, requests to reduce or otherwise adjust the original reserved hours will only be considered under extenuating circumstances and are subject to facility management approval.',
      'Members requiring additional production time must request an extension through Avenue before their scheduled reservation ends. Extensions are subject to equipment and workspace availability and must not interfere with subsequent reservations. Applicable additional charges will be reflected on your monthly invoice.',
      'Reservations may be cancelled without penalty at least 24 hours before the scheduled start time. Cancellation requests within 24 hours are subject to facility management approval and applicable policies.'
    ]);
  });
  it('?booking=<id>&action=extend opens the drawer and the Extend dialog', async () => {
    await mount({ bookingId: 'req-1', action: 'extend' });
    const titles = Array.from(document.querySelectorAll('[role="dialog"]')).map(d => d.getAttribute('aria-label'));
    expect(titles).toEqual(['Reservation Details', 'Extend Your Reservation']);
  });
});

describe('home (client feedback, 3 Dec 2026)', () => {
  const now = Date.now();
  const R = (id: string, startH: number, lenH: number, status: IMyRequest['status'] = 'Approved'): IMyRequest => ({ requestId: id, space: 'Kitchen', equipmentIds: ['stove-1'], startUtc: new Date(now + startH * 3600000).toISOString(), endUtc: new Date(now + (startH + lenH) * 3600000).toISOString(), cancelSent: false, cancelRequested: false, status });
  const src = (requests: IMyRequest[], calendar: ICalendarEntry[] = []): never => ({ listMyRequests: async () => requests, listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => calendar, listNotices: async () => [], getMyMembership: async () => ({ monthlyHours: 10 }), listMyInvoices: async () => [] }) as never;
  const mountAt = async (source: never, size: 'wide' | 'mid' | 'phone' = 'wide', onBook?: (k?: string, day?: string) => void, onNavigate: (t: string) => void = () => undefined, onOpenCalendar?: (day?: string) => void): Promise<void> => {
    await act(async () => { root.render(<SizeContext.Provider value={size}><HomeView source={source} data={{ facility, resources, tables: [] }} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={onNavigate as never} onBook={onBook as never} onOpenCalendar={onOpenCalendar} /></SizeContext.Provider>); });
    await flush();
  };
  it('uses the client\'s words: time-of-day greeting, title, the line under it and Make a Reservation and View My Reservations (the client\'s two hero buttons; restored 9 Dec 2026)', async () => {
    const went: string[] = []; const booked: unknown[][] = [];
    await mountAt(src([]), 'wide', (...a) => booked.push(a), t => went.push(t));
    expect(document.querySelector('[data-testid="home-greeting"]')!.textContent).toMatch(/^Good (morning|afternoon|evening), Ana\.$/);
    expect(document.querySelector('h1')!.textContent).toBe('Your Business. Your Workspace.');
    // The hero paragraph was removed on the developer's word (4 Dec 2026): the title and the two buttons only.
    expect(document.body.textContent).not.toContain('Manage your reservations, access facility resources, maintain your compliance, and stay connected to your culinary community.');
    await click(button(/^Make a Reservation$/));
    await click(button(/^View My Reservations$/));
    expect([booked.length, went]).toEqual([1, ['bookings']]);
  });
  it('removed: month KPI cards, the old plan card and notices list, shortcuts and the kitchen equipment slider; one Make a Reservation at every width', async () => {
    for (const size of ['wide', 'mid', 'phone'] as const) {
      await mountAt(src([]), size);
      for (const gone of ['[data-testid="hours-block"]', '[aria-label="My plan"]', '[aria-label="Latest notices"]', '[aria-label="Notices from Flavors"]', 'nav[aria-label="Quick actions"]', 'ul[class*="kbSlider"]']) { expect([size, gone, document.querySelector(gone)]).toEqual([size, gone, null]); }
      // One Make a Reservation on Home, the hero's (rule: no redundant controls; 4 Dec audit removed the empty card's own link).
      expect(Array.from(document.querySelectorAll('section[class*="hero"] button')).filter(b => /Make a Reservation|Book/.test(b.textContent || '')).length).toBe(1);
      expect(Array.from(document.querySelectorAll('button')).filter(b => /Make a Reservation|Book/.test(b.textContent || '')).length).toBe(1);
      expect(document.querySelector('[data-testid="upcoming-empty"]')!.closest('section')!.querySelector('button')).toBeNull();
      expect(document.querySelector('[data-testid="upcoming-empty"]')!.textContent).toBe('No upcoming reservations.');
    }
  });
  it('9 Dec 2026 (developer, no redundant information): no facts strip; no statement titles and no links that repeat the navigation', async () => {
    const went: string[] = [];
    await mountAt(({ ...(src([R('a', 26, 2)]) as unknown as Record<string, unknown>), getMyMembership: async () => ({ planId: 'p1', planName: 'Emerging', monthlyHours: 10, collectionDay: 5, hoursByPeriod: {} }) }) as never, 'wide', undefined, t => went.push(t));
    expect(document.querySelector('[data-testid="home-facts"]')).toBeNull();
    expect(document.querySelector('[aria-label="At a glance"]')).toBeNull();
    for (const gone of ['Membership Hours', 'Latest Notice', 'None coming up']) { expect(document.body.textContent).not.toContain(gone); }
    expect(document.querySelector('[data-testid="home-pillars"]')).toBeNull();
    for (const old of ['Manage Your Reservations', 'Access Facility Resources', 'Maintain Your Compliance', 'Stay Connected to Your Culinary Community', 'Storage, events, policies']) { expect(document.body.textContent).not.toContain(old); }
    for (const l of ['My Reservations', 'Calendar', 'All Documents', 'Membership', 'Notices', 'Events']) { expect(Array.from(document.querySelectorAll('.h4 button')).some(b => b.textContent === l && !(b.closest('[class*="homeSec"]') === null))).toBe(false); }
    expect(went).toEqual([]);
  });
  it('the client\'s setup alert stays on Home while documents are missing (client e-mail, 4 Dec 2026)', async () => {
    await mountAt(({ ...(src([]) as unknown as Record<string, unknown>), listRequiredDocTypes: async () => ['Permit'] }) as never, 'wide');
    expect(document.querySelector('[data-testid="home-docs-attn"]')!.textContent).toBe('1 to send');
    expect(document.body.textContent).toMatch(/Finish setting up/);
  });
  it('9 Dec 2026: Home reads again on focus, on a check-in or reservation change, and when the window becomes visible', async () => {
    let reads: number = 0;
    await mountAt(({ ...(src([]) as unknown as Record<string, unknown>), listMyRequests: async () => { reads++; return []; } }) as never, 'wide');
    const first: number = reads;
    const nowSpy = jest.spyOn(Date, 'now');
    let t0: number = Date.now() + 10000;
    for (const ev of ['focus', 'avenue-checkins-changed', 'avenue-requests-changed']) {
      t0 += 5000; nowSpy.mockReturnValue(t0);
      await act(async () => { window.dispatchEvent(new Event(ev)); });
      await flush();
    }
    t0 += 5000; nowSpy.mockReturnValue(t0);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    nowSpy.mockRestore();
    expect(reads - first).toBe(4);
  });
  it('Home Option A (developer, 9 Dec 2026): flat sections in order Upcoming, This Week, Plan | Compliance | Community (three columns), Facility Resources; only the next reservation is a surface; no heading icon', async () => {
    await mountAt(src([]), 'wide');
    const grid = document.querySelector('[data-testid="home-bento"]') as HTMLElement;
    expect(grid.className).toContain(s.homeA);
    const kids = Array.from(grid.children) as HTMLElement[];
    expect(kids.map(x => x.className.split(' ').indexOf(s.threeA) >= 0 ? 'three' : x.querySelector('h2')!.textContent)).toEqual(['Upcoming Reservations', 'This Week', 'three', 'Facility Resources']);
    const three = kids[2];
    expect(three.getAttribute('data-n')).toBe('3');
    expect(Array.from(three.children).map(x => x.querySelector('h2')!.textContent)).toEqual(['Your Plan This Month', 'Your Compliance', 'Community']);
    // flat: no card classes left on Home; the old bento, panels and L2 cards are gone
    expect(document.querySelector('[class*="upCard"], [class*="homePanel"], [class*="bento_"], [class*="span4"], [class*="span8"], [class*="span12"]')).toBeNull();
    for (const h of Array.from(document.querySelectorAll('h2[id^="home-"]'))) { expect([h.id, h.querySelector('svg'), h.previousElementSibling && h.previousElementSibling.querySelector('svg')]).toEqual([h.id, null, null]); }
    expect(document.querySelector('[class*="homeCard"], [class*="homeSecIcon"], [class*="homePair"], [class*="homeBlock"]')).toBeNull();
    // the empty Upcoming line sits on the page (no card); no facts strip (9 Dec 2026)
    expect(document.querySelector('[data-testid="upcoming-empty"]')!.closest(`.${s.upInk}`)).toBeNull();
    expect(document.querySelector('[data-testid="home-facts"]')).toBeNull();
  });
  it('Home Option A: the next reservation alone is the one surface, no later rows beside it', async () => {
    await mountAt(src([R('a', 2, 3)]), 'wide');
    const ink = document.querySelector('[data-testid="upcoming-next"]') as HTMLElement;
    expect(ink.className).toContain(s.upInk);
    expect(ink.parentElement!.className).toContain(s.rowA);
    expect(document.querySelector('[data-testid="upcoming-list"]')).toBeNull();
  });
  it('8 Dec 2026 (option B): with no plan, no documents, no reservations and no events every block reads right', async () => {
    await mountAt(({ listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], listNotices: async () => [], listMyEventRequests: async () => [], getMyMembership: async () => ({ status: 'Onboarding' }), listMyInvoices: async () => [] }) as never, 'phone');
    expect(document.querySelector('[data-testid="upcoming-empty"]')!.textContent).toBe('No upcoming reservations.');
    expect(document.querySelector('[data-testid="docs-line"]')!.textContent).toBe('No documents are required yet.');
    expect(document.querySelector('[data-testid="plan-empty"]')!.textContent).toBe('Your plan appears here once Flavors Culinary Hub | Hyattsville has set it up.');
    expect(document.querySelector('[data-testid="home-community"]')!.textContent).toBe('No notices from Flavors Culinary Hub | Hyattsville yet.No upcoming eventsPrivate events and tastings you plan show here');
    expect(document.body.textContent).not.toMatch(/undefined|NaN|null/);
  });
  it('Upcoming Reservations (developer, 8 Dec 2026 desktop review): one card; the time as the key figure, the day and length, Starts in a status word, Entry opens behind (i); rows for the next two; +N more opens My Reservations', async () => {
    const opened: string[] = []; const went: string[] = [];
    await act(async () => { root.render(<HomeView source={src([R('a', 2, 3), R('b', 30, 2), R('c', 50, 2, 'Pending'), R('d', 80, 2), R('e', 99, 2), R('old', -5, 1, 'Declined')])} data={{ facility, resources, tables: [] }} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={t => went.push(t)} onOpenBooking={id => opened.push(id)} />); });
    await flush();
    const later = Array.from(document.querySelectorAll('[data-testid="later-reservation"]')) as HTMLElement[];
    expect(later.length).toBe(2);
    for (const x of later) { expect(x.querySelector('h3')!.textContent).toMatch(/^\d{1,2}:\d\d\s[AP]M – \d{1,2}:\d\d\s[AP]M$/); }
    expect(later.map(x => x.querySelector('p')!.textContent!.split(',')[0])).toEqual(['Kitchen', 'Kitchen']);
    expect(later[0].querySelector('p')!.className).toContain(s.upRowMeta);
    const stove: string = resources.filter(x => x.resourceId === 'stove-1')[0].title; // 8 Dec 2026: the equipment is the second muted line
    for (const x of later) { expect(x.querySelector('[data-testid="later-equipment"]')!.textContent).toBe(stove); }
    expect(later[1].textContent).toContain('Waiting for Flavors Culinary Hub | Hyattsville to confirm');
    for (const x of later) { expect(x.textContent).not.toMatch(/Starts in/); }
    await click(button(/^\+2 More in My Reservations$/));
    expect(went).toEqual(['bookings']);
    await click(later[0].querySelector('button') as HTMLElement);
    const card = document.querySelector('[data-testid="next-reservation"]') as HTMLElement;
    // Option A (developer, 9 Dec 2026): the next reservation is the one surface (7 of 12), the later rows plain rows beside it (5 of 12)
    const ink = document.querySelector('[data-testid="upcoming-next"]') as HTMLElement;
    const list = document.querySelector('[data-testid="upcoming-list"]') as HTMLElement;
    expect([ink.className.indexOf(s.upInk) >= 0, ink.contains(card)]).toEqual([true, true]);
    expect([list.className.indexOf(s.laterA) >= 0, list.contains(later[0])]).toEqual([true, true]);
    expect(ink.parentElement).toBe(list.parentElement);
    expect(ink.parentElement!.className).toContain(s.rowA);
    expect(ink.parentElement!.parentElement!.querySelector('h2')!.textContent).toBe('Upcoming Reservations'); // the heading sits above, outside
    expect(ink.querySelector('h2')).toBeNull();
    expect(button(/^View Reservation$/, card)!.className).toContain(s.btnCitrus); // the primary class; its 6 Dec colours (white, ink edge) are set in Site.module.scss (9 Dec 2026)
    const lines = Array.from(card.querySelectorAll('p')).map(p => p.textContent);
    expect(lines[0]).toMatch(/^\d{1,2}:\d\d\s[AP]M – \d{1,2}:\d\d\s[AP]M$/);
    expect(card.querySelector('p')!.className).toContain(s.nextResTime);
    expect(lines[1]).toMatch(/^(Today|Tomorrow), 3 hours$/);
    expect(lines[2]).toMatch(/^Starts in (1 h 5\d min|2 h( \d+ min)?)$/);
    expect(card.textContent).not.toMatch(/Entry opens/);
    expect(card.querySelector('button[aria-label="Entry details"]')).not.toBeNull();
    expect(card.querySelector('h3')!.textContent).toBe('Your Next Reservation, Kitchen');
    await click(button(/^View Reservation$/, card));
    expect(opened).toEqual(['b', 'a']);
  });
  it('phone Home (developer, 8 Dec 2026, option B): the time is the key figure, the day under it, Starts in a small label, Entry opens behind (i) in the Sheet', async () => {
    const opened: string[] = [];
    await act(async () => { root.render(<SizeContext.Provider value="phone"><HomeView source={src([R('a', 2, 3)])} data={{ facility, resources, tables: [] }} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={() => undefined} onOpenBooking={id => opened.push(id)} /></SizeContext.Provider>); });
    await flush();
    const card = document.querySelector('[data-testid="next-reservation"]') as HTMLElement;
    const lines = Array.from(card.querySelectorAll('p')).map(p => p.textContent);
    expect(lines[0]).toMatch(/^\d{1,2}:\d\d\s[AP]M – \d{1,2}:\d\d\s[AP]M$/);
    expect(card.querySelector('p')!.className).toContain(s.nextResTime);
    expect(lines[1]).toMatch(/^(Today|Tomorrow), 3 hours$/);
    expect(lines[2]).toMatch(/^Starts in /);
    expect(card.textContent).not.toMatch(/Entry opens/);
    expect(document.querySelector('[data-testid="entry-opens"]')).toBeNull();
    const info = card.querySelector('button[aria-label="Entry details"]') as HTMLElement;
    expect(info.getAttribute('aria-expanded')).toBe('false');
    await click(info);
    const dlg = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dlg.getAttribute('aria-label')).toBe('Your Next Reservation, Kitchen');
    expect(dlg.querySelector('[data-testid="entry-opens"]')!.textContent).toMatch(/^Entry opens \d{1,2}:\d\d\s[AP]M$/);
    await click(button(/^View Reservation$/, card));
    expect(opened).toEqual(['a']);
  });
  it('This week: seven compact day tiles (day, date, reservation count or Available, the times only in the label); pressing a day states its availability (Option A, 9 Dec 2026); Open Calendar opens that day', async () => {
    const opened: unknown[] = [];
    const dtz: string = Intl.DateTimeFormat().resolvedOptions().timeZone; // Home shows the device clock
    const d3: string = addDays(localDay(new Date(), dtz), 3);
    const e: ICalendarEntry = { bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: ['stove-1'], memberName: 'Sample Bakery', startUtc: zonedToUtc(d3, '10:00', dtz), endUtc: zonedToUtc(d3, '12:00', dtz) };
    await mountAt(src([], [e, { ...e, equipmentIds: ['prep-1'] }]), 'wide' /* one reservation, two equipment entries */, undefined, undefined, day => opened.push(day));
    const tiles = Array.from(document.querySelectorAll('[data-testid="this-week"] button')) as HTMLElement[];
    expect(tiles.length).toBe(7);
    for (const t of tiles) { expect(t.querySelector('span')!.textContent).toMatch(/^(Available|\d+ Reservations?)$/); expect(t.querySelector('em')).toBeNull(); }
    expect(tiles[3].querySelector('b')!.textContent).toBe(String(Number(d3.slice(8))));
    // Two entries, one reservation: counted once (client, 24 Dec 2026).
    expect(tiles[3].querySelector('span')!.textContent).toBe('1 Reservation');
    expect(tiles[3].getAttribute('aria-label')).toMatch(/: 1 Reservation, /);
    // The gap around a reservation (30 min early entry + 30 min cleaning) is the same one Reservations and the Open calendar use.
    expect(tiles[3].getAttribute('aria-label')).toMatch(/9:00( AM)? – 1:00 PM$/);
    expect(tiles[4].querySelector('span')!.textContent).toBe('Available');
    expect(tiles[0].getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-testid="week-line"]')!.textContent).toMatch(/^Today: /);
    await click(tiles[3]);
    expect(tiles[3].getAttribute('aria-pressed')).toBe('true');
    expect(tiles[0].getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[data-testid="week-line"]')!.textContent).toMatch(/9:00( AM)? – 1:00 PM$/); // no matchMedia: reduced motion, no cross-fade wait
    expect(opened).toEqual([]);
    await click(button(/^Open Calendar$/));
    expect(opened).toEqual([d3]);
  });  // Developer, 4 Dec: "Home is still too short" - the client's four themes filled in below the columns.
  const full = (over: Record<string, unknown> = {}): never => ({ ...(src([]) as unknown as Record<string, unknown>), ...over }) as never;
  it('attention labels sit in the section header, only when the data needs it, and open the place to deal with it (client, 24 Dec 2026)', async () => {
    const went: string[] = [];
    const n: INotice = { id: 91, title: 'Water off Friday', body: 'b', category: 'General', pinned: false, publishedUtc: new Date().toISOString() } as INotice;
    await mountAt(full({ listRequiredDocTypes: async () => ['Permit'], listNotices: async () => [n] }), 'wide', undefined, t => went.push(t));
    const attn = (id: string): HTMLElement | null => document.querySelector(`[data-testid="${id}-attn"]`);
    expect(attn('home-upcoming')).toBeNull();
    expect(attn('home-community')!.textContent).toBe('1 unread');
    await click(attn('home-docs') as HTMLElement);
    await click(attn('home-community') as HTMLElement);
    expect(went).toEqual(['documents', 'notices']);
    expect(document.querySelector('[data-testid="home-community"] button')!.textContent).toMatch(/Read$/);
  });
  it('filled out, in order: Upcoming, This Week, Your Plan This Month, Your Compliance, Community, Facility Resources', async () => {
    await mountAt(full(), 'wide');
    const heads = Array.from(document.querySelectorAll('h2[id^="home-"]')).map(h => h.textContent);
    expect(heads).toEqual(['Upcoming Reservations', 'This Week', 'Your Plan This Month', 'Your Compliance', 'Community', 'Facility Resources']); // Option A, 9 Dec 2026
    // Nothing on Home says book or booking (client wording).
    const words: string = document.body.textContent + Array.from(document.querySelectorAll('[aria-label],[title]')).map(e => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`).join(' ');
    expect(words).not.toMatch(/\bbook(ing|ings|ed)?\b/i);
  });
  it('Facility resources: five photo tiles in the client\'s order; each reservation tile passes its type (24 Dec 2026)', async () => {
    const booked: unknown[][] = []; const went: string[] = [];
    await mountAt(full(), 'wide', (...a) => booked.push(a), t => went.push(t));
    const tiles = Array.from(document.querySelectorAll('[data-testid="home-spaces"] button')) as HTMLElement[];
    expect(tiles.map(x => x.querySelector('b')!.textContent)).toEqual(['Cook Station', 'Private Event', 'Client Tasting', 'Annual Food Safety Inspection', 'Storage']);
    expect(tiles.map(x => x.querySelector('[class*="spaceTag"]')!.textContent)).toEqual(['Kitchen', 'Events', 'Tasting', 'Inspection', 'Dry and cold']);
    for (const x of tiles) { expect(x.querySelector('img, [data-m="fill"]')).not.toBeNull(); expect(x.textContent).not.toMatch(/\b(in use|busy|free|available)\b/i); }
    for (const x of tiles) { await click(x); }
    expect(booked).toEqual([['cook-station'], ['private-event'], ['client-tasting'], ['inspection']]);
    expect(went).toEqual(['storage']);
    expect(document.querySelector('[data-testid="docs-due"]')).toBeNull();
  });
  it('Your plan this month: plan name, hours used of the allowance in words, the renewal date; failed and not-set states', async () => {
    const went: string[] = [];
    const month: string = localDay(new Date(), facility.timeZone).slice(0, 7);
    await mountAt(full({ getMyMembership: async () => ({ planId: 'p1', planName: 'Emerging', monthlyHours: 10, collectionDay: 5, hoursByPeriod: { [month]: 2 } }) }), 'wide', undefined, t => went.push(t));
    const plan = document.querySelector('[data-testid="home-plan"]') as HTMLElement;
    expect(plan.querySelector('p')!.textContent).toBeTruthy();
    const figs = Array.from(plan.querySelectorAll('[class*="planFigs"] > div')).map(f => `${f.querySelector('dt')!.textContent}: ${f.querySelector('dd')!.textContent}`);
    expect(figs).toEqual(['Used This Month: 2 h', 'Hours Each Month: 10 h', 'Remaining Hours: 8 h']); // 8 Dec 2026: key figures, no bar
    expect(plan.querySelector('[role="progressbar"]')).toBeNull(); // 8 Dec 2026: the hours are words, no bar
    expect(plan.querySelector('[class*="planFacts"] dt')!.textContent).toBe('Renews');
    expect(plan.querySelector('[class*="planFacts"] dd')!.textContent).toMatch(/^[A-Z][a-z]{2} 5, \d{4}$/);
    expect(went).toEqual([]);
    expect(Array.from(document.querySelectorAll('.h4 button')).some(b => b.textContent === 'Membership')).toBe(false);
    await click(button(/^Change Plan$/));
    await click(button(/^View Documents$/));
    expect(went).toEqual(['membership', 'documents']);
    await mountAt(full({ getMyMembership: () => Promise.reject(new Error('x')) }), 'wide');
    expect(document.body.textContent).toContain('We could not load your plan.');
    await mountAt(full({ getMyMembership: async () => ({ status: 'Onboarding' }) }), 'wide');
    expect(document.querySelector('[data-testid="plan-empty"]')).not.toBeNull();
  });
  it('Your plan this month: overage hours and their cost show only when over the plan (14 Dec 2026)', async () => {
    const month: string = localDay(new Date(), facility.timeZone).slice(0, 7);
    const figs = (): string[] => Array.from(document.querySelectorAll('[data-testid="home-plan"] [class*="planFigs"] > div')).map(f => `${f.querySelector('dt')!.textContent}: ${f.querySelector('dd')!.textContent}`);
    await mountAt(full({ getMyMembership: async () => ({ planId: 'p1', planName: 'Emerging', monthlyHours: 10, extraHourRate: 75, collectionDay: 5, hoursByPeriod: { [month]: 25.5 } }) }), 'wide');
    expect(figs()).toEqual(['Used This Month: 25.5 h', 'Hours Each Month: 10 h', 'Over Your Plan: 15.5 h', 'Overage Cost: $1,162.50']);
    await mountAt(full({ getMyMembership: async () => ({ planId: 'p1', planName: 'Emerging', monthlyHours: 10, extraHourRate: 75, collectionDay: 5, hoursByPeriod: { [month]: 4 } }) }), 'wide');
    expect(figs()).toEqual(['Used This Month: 4 h', 'Hours Each Month: 10 h', 'Remaining Hours: 6 h']);
  });
  it('Community: the two latest notices with their dates and your next approved event; empty and error lines; a notice opens in full; View All Notices (24 Dec 2026)', async () => {
    const today: string = localDay(new Date(), facility.timeZone);
    const N = (id: number, title: string, daysAgo: number): INotice => ({ id, title, body: 'b', category: 'General', pinned: false, publishedUtc: new Date(Date.now() - daysAgo * 86400000).toISOString() } as INotice);
    const events = [{ id: 1, requestId: 'e1', pkg: 'Opulence', eventDate: addDays(today, 20), guests: 30, outcome: 'Approved · invoices follow' }, { id: 2, requestId: 'e2', pkg: 'Simplicity', eventDate: addDays(today, 5), guests: 10 }];
    const went: string[] = [];
    await mountAt(full({ listNotices: async () => [N(1, 'Old', 9), N(2, 'Newest', 1), N(3, 'Middle', 4)], listMyEventRequests: async () => events }), 'wide', undefined, t => went.push(t));
    const rows = Array.from(document.querySelectorAll('[data-testid="home-community"] > li')).map(li => `${li.querySelector('b')!.textContent}|${(li.querySelector('small') || { textContent: '' }).textContent}`);
    expect(rows.length).toBe(3);
    expect(rows[0]).toMatch(/^Newest\|Notice, [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
    expect(rows[1]).toMatch(/^Middle\|/);
    expect(rows[2]).toMatch(/^Opulence event\|Your event, /);
    await click(document.querySelector('[data-testid="home-community"] button'));
    const dlg = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dlg.getAttribute('aria-label')).toBe('Newest');
    expect(dlg.querySelector('time')!.getAttribute('dateTime')).toBeTruthy();
    expect(Array.from(dlg.querySelectorAll('p')).map(p => p.textContent)).toEqual(['b']);
    expect(went).toEqual([]);
    await click(button(/^View All Notices$/));
    expect(went).toEqual(['notices']);
    await mountAt(full({ listNotices: () => Promise.reject(new Error('x')), listMyEventRequests: async () => [] }), 'wide');
    expect(document.querySelector('[data-testid="home-community"]')!.textContent).toBe('We could not load the notices.No upcoming eventsPrivate events and tastings you plan show here');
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
  it('1.17.34 the page area never carries a Flavors logo: it is only in the sidebar or the top bar', async () => {
    const source = { getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const marks = (): number => document.querySelectorAll('main [data-testid="facility-logo"], [data-testid="shell-wordmark"]').length;
    expect(marks()).toBe(0);
    expect(document.querySelectorAll('[data-testid="facility-logo"]').length).toBeGreaterThan(0); // the shell's own logo
    for (const name of [/^Reservations$/, /^Calendar$/, /^My Reservations$/, /^Membership$/, /^Documents$/]) {
      const b = Array.from(document.querySelectorAll('nav button, nav a')).filter(x => name.test((x.textContent || '').trim()))[0] as HTMLElement;
      expect(b).toBeDefined();
      await click(b); await flush();
      expect(marks()).toBe(0);
    }
  });
});

describe('My Team and Message Flavors (client, 24 Dec 2026)', () => {
  it('My Team is its own Account item that lights itself, not My Reservations; the contact button uses the full name', async () => {
    const source = { getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], listMyTeam: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    // jsdom has no layout: give the portal a desktop width, so the sidebar shows
    const width = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () { return { width: 1400, height: 800, top: 0, left: 0, right: 1400, bottom: 800, x: 0, y: 0, toJSON: () => ({}) } as DOMRect; });
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const side = document.querySelector('aside') as HTMLElement;
    await click(button(/^My Team$/, side));
    await flush();
    expect(Array.from(side.querySelectorAll('[aria-current="page"]')).map(x => x.textContent)).toEqual(['My Team']);
    expect(button(/^Message Flavors Culinary Hub ™ \| Hyattsville/, side)).toBeDefined();
    expect(button(/^Message Flavors Culinary Hub ™ \| Hyattsville$/, document.querySelector('footer') as HTMLElement)).toBeDefined();
    width.mockRestore();
  });
});

describe('footer', () => {
  it('shows link groups and the one Avenue logo, no More links pill; a link opens its screen', async () => {
    const source = { listPlans: async () => [], getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [], listMyRequests: async () => [], listMyEventRequests: async () => [], listMyEventChecklists: async () => [], listMyStorage: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => ({ status: 'Active' }), listMyInvoices: async () => [] } as never;
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const foot = document.querySelector('footer') as HTMLElement;
    expect(foot).not.toBeNull();
    expect(Array.from(document.querySelectorAll('button')).filter(b => b.textContent === 'More links').length).toBe(0);
    expect(foot.querySelectorAll('nav[aria-label="Help and Policies"] button').length).toBeGreaterThan(0);
    expect(foot.querySelectorAll('img[alt="Avenue"]').length).toBe(1);
    const link = button(/^Policies and Help$/, foot) as HTMLButtonElement;
    expect(link).toBeDefined();
    await click(link);
    expect(document.querySelector('[data-section="policies"]:not([hidden])')).not.toBeNull();
  });
});

describe('calendar', () => {
  const dtz: string = Intl.DateTimeFormat().resolvedOptions().timeZone; // the page shows the device clock
  const today = localDay(new Date(), dtz);
  const d2 = addDays(today, 2);
  const at = (d: string, hm: string): string => zonedToUtc(d, hm, dtz);
  const entries: ICalendarEntry[] = [
    { bookingId: 'a', resourceId: '', space: 'Kitchen', equipmentIds: resources.filter(r => r.kind !== 'Prep table').map(r => r.resourceId), memberName: 'Sample Bakery', startUtc: at(d2, '12:00'), endUtc: at(d2, '14:00') },
    { bookingId: 'b', resourceId: '', space: 'Whole facility', equipmentIds: [], memberName: 'Sample Bakery', startUtc: at(d2, '18:00'), endUtc: at(d2, '20:00') }
  ];
  const src = { listCalendar: async () => entries } as never;
  const mount = async (size: 'wide' | 'phone', onBook?: (day: string, startMin?: number) => void, source: never = src): Promise<void> => {
    await act(async () => { root.render(<SizeContext.Provider value={size}><CalendarView source={source} facility={facility} resources={resources} initialDay={d2} onBook={onBook} /></SizeContext.Provider>); });
    await flush();
  };
  const said = (): string => [document.body.textContent || ''].concat(Array.from(document.querySelectorAll('[aria-label],[title]')).map(e => `${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''}`)).join(' ');
  it('5 Dec: the page is the Calendar with Month and Week only (no Availability view or toggle), Month first', async () => {
    for (const size of ['wide', 'phone'] as const) {
      await act(async () => { root.render(<div />); });
      await mount(size);
      const toggles: string[] = Array.from(document.querySelectorAll('[role="group"] button')).map(b => (b.textContent || '').trim());
      expect(toggles).toEqual(['Month', 'Week']);
      expect(document.querySelector('[data-testid="cal-mode"]')).toBeNull();
      expect(document.querySelector('[data-testid="open-calendar"]')).toBeNull();
      expect(button(/^Month$/)!.getAttribute('aria-pressed')).toBe('true');
      expect(document.querySelector('[role="grid"][aria-label="Shared facility calendar"]')).not.toBeNull();
      expect(said()).not.toMatch(/Availability|Open calendar/);
    }
  });
  it('Month: the chosen day (no Free / Busy wording, client 5 Dec 2026) lists its reservations, then Make a Reservation opens Reservations on that day', async () => {
    const booked: unknown[][] = [];
    await mount('wide', (...a) => booked.push(a));
    const side = document.querySelector('aside[aria-label="Selected day"]') as HTMLElement;
    expect(side.querySelectorAll('li').length).toBe(2);
    expect(side.textContent).toMatch(/12:00 PM – 2:00 PM/);
    expect(side.textContent).not.toMatch(/whole kitchen/i);
    expect(said()).not.toMatch(/\bFree\b/);
    expect(side.querySelector('[data-testid="day-state"]')).toBeNull();
    const make = side.querySelector('[data-testid="make-reservation"]') as HTMLElement;
    expect(make.textContent).toBe('Make a Reservation');
    await click(make);
    expect(booked).toEqual([[d2, undefined]]);
  });
  it('Month: a day with nothing reserved says so, and a past day offers no button', async () => {
    const booked: unknown[][] = [];
    await mount('wide', (...a) => booked.push(a), { listCalendar: async () => [] } as never);
    const side = document.querySelector('aside[aria-label="Selected day"]') as HTMLElement;
    expect(side.textContent).toContain('No reservations.');
    expect(said()).not.toMatch(/\b(Free|Busy)\b/i);
    expect(side.querySelector('[data-testid="make-reservation"]')).not.toBeNull();
    await act(async () => { root.render(<div />); });
    await act(async () => { root.render(<SizeContext.Provider value="wide"><CalendarView source={{ listCalendar: async () => [] } as never} facility={facility} resources={resources} initialDay={addDays(today, -3)} onBook={() => undefined} /></SizeContext.Provider>); });
    await flush();
    expect(document.querySelector('[data-testid="make-reservation"]')).toBeNull();
    expect(document.querySelector('aside[aria-label="Selected day"]')!.textContent).toContain('This day has passed.');
  });
  it('Week: seven day boxes with no Free label (a state word from today, 9 Dec 2026), the chosen day lists its reservations, Make a Reservation opens that day; paging works', async () => {
    const booked: unknown[][] = [];
    await mount('wide', (...a) => booked.push(a));
    await click(button(/^Week$/)); await flush();
    expect(document.querySelectorAll('[role="grid"][aria-label="Week calendar"] [role="gridcell"]').length).toBe(7);
    expect(said()).not.toMatch(/\bFree\b/);
    const panel = document.querySelector('[aria-label="Selected day"]') as HTMLElement;
    expect(panel.querySelectorAll('li').length).toBe(2);
    await click(panel.querySelector('[data-testid="make-reservation"]'));
    expect(booked).toEqual([[d2, undefined]]);
    const title = (): string => document.querySelector('h2')?.textContent || '';
    const first = title();
    await click(button(/^Next week$/)); await flush();
    expect(title()).not.toBe(first);
    await click(button(/^Today$/)); await flush();
    expect(button(/^Today$/)).toBeUndefined(); // back on today's week: the pill is gone
  });
  it('never says book or booking, in text, labels or tooltips', async () => {
    await mount('wide', () => undefined);
    expect(said()).not.toMatch(/\bbook(s|ed|ing|ings)?\b/i);
    expect(said()).toMatch(/Make a Reservation/);
  });
  it('shows an error instead of an empty calendar when loading fails', async () => {
    await mount('wide', undefined, { listCalendar: async () => { throw new Error('offline'); } } as never);
    expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/could not load the calendar/);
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
    await click(button(/Mark All as Read/));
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
