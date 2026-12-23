/** @jest-environment jsdom */
// Client 5 Dec 2026 (Part 2): e-mail links open the right page. ?open=storage opens Storage; ?reservation=<id>&action=checkin|checkout opens Check-In/Check-Out for that reservation.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const TZ = 'America/New_York';
const facility: IFacility = { facilityId: 'f', title: 'Flavors Hub', timeZone: TZ, earlyEntryMinutes: 30, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
const resources: IResource[] = [{ resourceId: 'stove-1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1, bookable: true }];
const now: number = Date.now();
const live: IMyRequest = { requestId: 'r-live', space: 'Kitchen', equipmentIds: ['stove-1'], startUtc: new Date(now - 10 * 60000).toISOString(), endUtc: new Date(now + 2 * 3600000).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved' };
const source = {
  getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [],
  listMyRequests: async () => [live], listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [],
  getMyMembership: async () => ({ status: 'Active', monthlyHours: 10 }), listMyInvoices: async () => [], listMyEventRequests: async () => [],
  listMyEventChecklists: async () => [], listMyStorageRequests: async () => [], listMySupportMessages: async () => [], listSupportCategories: async () => [], listMyCheckIns: async () => [],
  listMyTeam: async () => [], listChecklistQuestions: async () => [], listMyNoticeReads: async () => [], listPlans: async () => [], listMyHostRequests: async () => []
} as never;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); }); };

let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); forceReleaseImmersive(); window.history.replaceState({}, '', '/'); });

const open = async (search: string): Promise<void> => {
  window.history.replaceState({}, '', `/${search}`);
  await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
  await flush(); await flush();
};
const visible = (): string[] => Array.from(document.querySelectorAll('[data-section]')).filter(e => !(e as HTMLElement).hidden).map(e => e.getAttribute('data-section') || '');

describe('deep links', () => {
  it('?open=storage opens the Storage page', async () => {
    await open('?open=storage');
    expect(visible()).toEqual(['storage']);
  });
  it('?reservation=<id>&action=checkout opens Check-Out for that reservation', async () => {
    await open('?reservation=r-live&action=checkout');
    expect(visible()).toEqual(['checkin']);
    expect((document.querySelector('[data-section="checkin"] [data-on="1"]') as HTMLElement).textContent).toBe('Check-Out');
    expect(document.querySelector('input[name="booking"]:checked')).toBeTruthy();
  });
  it('?reservation=<id>&action=checkin opens Check-In for that reservation', async () => {
    await open('?reservation=r-live&action=checkin');
    expect(visible()).toEqual(['checkin']);
    expect((document.querySelector('[data-section="checkin"] [data-on="1"]') as HTMLElement).textContent).toBe('Check-In');
  });
  it('action=extend still opens My Reservations', async () => {
    await open('?reservation=r-live&action=extend');
    expect(visible()).toEqual(['bookings']);
  });
});
