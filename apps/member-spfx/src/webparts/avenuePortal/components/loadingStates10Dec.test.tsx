/** @jest-environment jsdom */
// Staging recordings, 9 Dec 2026 (1.17.74.0): pages showed their empty state ("Nothing reserved", 0, 0 h) for a moment before the data.
// Rule (member-ui.md): a fading skeleton until the first load ends; the empty state only after a successful empty load; the error line on failure.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility } from '../../../avenue/contracts';
import { localDay } from '../../../avenue/calendar';
import MyBookings from './MyBookings';
import BillingView from './BillingView';
import DocumentsView from './DocumentsView';
import ScheduleCalendar from './ScheduleCalendar';
import HomeView from './HomeView';
import SupportView from './SupportView';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const draw = async (el: React.ReactElement): Promise<void> => { await act(async () => { root.render(el); }); await flush(); };

interface IDeferred<T> { promise: Promise<T>; resolve: (v: T) => void; reject: (e: Error) => void }
function later<T>(): IDeferred<T> {
  const d = {} as IDeferred<T>;
  d.promise = new Promise<T>((resolve, reject) => { d.resolve = resolve; d.reject = reject; });
  return d;
}
const settle = async (fn: () => void): Promise<void> => { await act(async () => { fn(); }); await flush(); };
const busy = (): string[] => Array.from(host.querySelectorAll('[role="status"][aria-busy="true"]')).map(x => x.getAttribute('aria-label') || '');
const facility: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York' };

describe('My Reservations: skeleton until the first load (10 Dec 2026)', () => {
  it('no "Nothing reserved", 0 or 0 h while loading; the empty state after an empty load', async () => {
    const d = later<never[]>();
    await draw(<MyBookings source={{ listMyRequests: () => d.promise } as never} facility={facility} onBook={() => undefined} />);
    expect(busy()).toEqual(['Loading your reservation figures', 'Loading your reservations']);
    expect(host.textContent).not.toMatch(/Nothing reserved|No upcoming reservations|0 h/);
    expect(host.querySelector('dl')).toBeNull();
    await settle(() => d.resolve([]));
    expect(busy()).toEqual([]);
    expect(host.textContent).toContain('Nothing reserved');
    expect(host.textContent).toContain('No upcoming reservations');
  });
  it('a failed load shows the error line, not the empty state or the figures', async () => {
    const d = later<never[]>();
    await draw(<MyBookings source={{ listMyRequests: () => d.promise } as never} facility={facility} onBook={() => undefined} />);
    await settle(() => d.reject(new Error('Offline.')));
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not load your reservations. Offline.Try Again');
    expect(busy()).toEqual([]);
    expect(host.textContent).not.toMatch(/Nothing reserved|No upcoming reservations/);
    expect(host.querySelector('dl')).toBeNull();
  });
});

describe('Billing: no "Not set yet." before the membership is read (10 Dec 2026)', () => {
  it('payments on: skeletons, then the payment method line', async () => {
    const reqs = later<never[]>();
    const src = { listMyInvoices: async () => [], listMyRequests: () => reqs.promise, getMyMembership: async () => ({ payMethod: 'Bank' }), listPlans: async () => [] } as never;
    await draw(<BillingView isDemo={false} source={src} userEmail="m@x" timeZone="America/New_York" />);
    expect(host.textContent).not.toContain('Not set yet.');
    expect(busy()).toEqual(expect.arrayContaining(['Loading your plan', 'Loading charges', 'Loading your payment method']));
    await settle(() => reqs.resolve([]));
    expect(busy()).toEqual([]);
    expect(host.textContent).toContain('Bank account (ACH).');
  });
  it('payments off: Charges This Month has its own skeleton and error line', async () => {
    const reqs = later<never[]>();
    const src = { listMyInvoices: async () => [], listMyRequests: () => reqs.promise, getMyMembership: async () => undefined, listPlans: async () => [] } as never;
    await draw(<BillingView isDemo={false} source={src} userEmail="m@x" timeZone="America/New_York" stripeBillingOn={false} />);
    expect(busy()).toEqual(['Loading charges']);
    await settle(() => reqs.reject(new Error('x')));
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('We could not load your plan and hours.');
    expect(busy()).toEqual([]);
  });
});

describe('Documents: the band waits for the membership too (10 Dec 2026)', () => {
  it('skeleton while the membership loads; the sections after', async () => {
    const m = later<undefined>();
    const src = { facilityId: 'f', listMyFlags: async () => [], listRequiredDocTypes: async () => undefined, getMyMembership: () => m.promise, listMyDocuments: async () => [] } as never;
    await draw(<DocumentsView source={src} timeZone="America/New_York" userEmail="m@x" />);
    expect(busy()).toEqual(['Loading your documents']);
    expect(host.querySelector('[data-testid="doc-section-A"]')).toBeNull();
    await settle(() => m.resolve(undefined));
    expect(busy()).toEqual([]);
    expect(host.querySelector('[data-testid="doc-section-A"]')).not.toBeNull();
  });
});

describe('Calendar: the member\'s own entries never flash under their company name (10 Dec 2026; company shown, 14 Dec)', () => {
  it('week view: skeleton until the member\'s own ids are read, then "Your reservation"', async () => {
    const today: string = localDay(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    const at = (h: number): string => new Date(Date.parse(`${today}T12:00:00Z`) + h * 3600000).toISOString();
    const mine = later<{ requestId: string }[]>();
    const src = { listCalendar: async () => [{ bookingId: 'r1', resourceId: '', space: 'Kitchen', equipmentIds: [], memberName: 'Me', startUtc: at(0), endUtc: at(2) }], listMyRequests: () => mine.promise } as never;
    await draw(<ScheduleCalendar view="week" source={src} facility={facility} resources={[]} initialDay={today} />);
    expect(busy()).toEqual(['Loading the calendar']);
    expect(host.textContent).not.toContain('Me');
    await settle(() => mine.resolve([{ requestId: 'r1' }]));
    expect(busy()).toEqual([]);
    expect(host.textContent).toContain('Your reservation');
    expect(host.textContent).not.toContain('Me,');
  });
});

describe('Home This Week and Messages: an error line, never an empty or "Available" state on a failed read (10 Dec 2026)', () => {
  it('Home: a failed calendar read says so instead of seven Available days', async () => {
    const src = { listMyRequests: async () => [], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listNotices: async () => [],
      listCalendar: async () => { throw new Error('x'); }, getMyMembership: async () => ({ monthlyHours: 10 }), listMyInvoices: async () => [] } as never;
    await draw(<HomeView source={src} data={{ facility, resources: [], tables: [] } as never} userEmail="a@b.co" userName="Ana Cook" isDemo={false} onNavigate={() => undefined} />);
    expect(host.querySelector('[data-testid="week-error"]')!.textContent).toBe('We could not load the calendar.');
    expect(host.textContent).not.toMatch(/Available all day/);
  });
  it('Messages: skeleton while loading; a failed read shows the error line and no "No messages yet"', async () => {
    const d = later<never[]>();
    await draw(<SupportView source={{ listMySupportMessages: () => d.promise } as never} facilityId="f" timeZone="America/New_York" />);
    expect(busy()).toEqual(['Loading your messages']);
    await settle(() => d.reject(new Error('x')));
    expect(busy()).toEqual([]);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('We could not load your conversations.');
    expect(host.textContent).not.toContain('No messages yet');
  });
});
