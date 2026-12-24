/** @jest-environment jsdom */
// 1.17.31 (developer, 4 Dec 2026): a former member is never left at a dead end. The screen has actions, the nav lists only what
// the flows still accept, and the Flavors logo shows once. UI only; the flows and lists remain the boundary.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility } from '../../../avenue/contracts';
import { forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const facility: IFacility = { facilityId: 'f', title: 'Flavors Hub', timeZone: 'America/New_York', earlyEntryMinutes: 30, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
const gone = {
  getFacility: async () => facility, listResources: async () => [], listDiningTables: async () => [], listNotices: async () => [],
  listMyRequests: async () => [{ requestId: 'r1', space: 'Kitchen', equipmentIds: [], startUtc: '2026-11-01T14:00:00Z', endUtc: '2026-11-01T16:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' }],
  listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [], getMyMembership: async () => undefined,
  listMyInvoices: async () => [], listPlans: async () => [], listMyHostRequests: async () => [], listMySupportMessages: async () => [], listSupportCategories: async () => [], listMyNoticeReads: async () => []
} as never;
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
let host: HTMLDivElement; let root: Root; let rect: jest.SpyInstance;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear();
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, width: 1200, top: 0, height: 10, right: 1200, bottom: 10, x: 0, y: 0 }) as DOMRect);
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); forceReleaseImmersive(); });
const labels = (sel: string): string[] => Array.from((document.querySelector(sel) as HTMLElement).querySelectorAll('button')).map(b => (b.textContent || '').trim());

describe('inactive member', () => {
  const mount = async (): Promise<void> => { await act(async () => { root.render(<AvenuePortal source={gone} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); }); await flush(); await flush(); };
  it('the screen has actions, no booking word, and the sidebar lists only working screens', async () => {
    await mount();
    const section = document.querySelector('#inactive-title')!.closest('section') as HTMLElement;
    const acts: string[] = Array.from(section.querySelectorAll('button')).map(b => (b.textContent || '').trim());
    expect(acts[0]).toBe('Message the Flavors Culinary Hub | Hyattsville Team');
    expect(acts).toEqual(expect.arrayContaining(['View My Reservation History', 'Billing', 'Notices']));
    expect(/\bbook(ing|ings|ed|s)?\b/i.test(section.textContent || '')).toBe(false);
    const side: string[] = labels('nav[aria-label="Avenue menu"]');
    for (const refused of ['Reservations', 'Check-In/Check-Out', 'Documents', 'Membership', 'Events', 'Storage']) { expect(side).not.toContain(refused); }
    expect(side).toEqual(expect.arrayContaining(['Home', 'My Reservations', 'Calendar', 'Notices', 'Messages', 'Billing']));
  });
  it('the primary action opens Messages; past reservations are read-only', async () => {
    await mount();
    const section = document.querySelector('#inactive-title')!.closest('section') as HTMLElement;
    const find = (re: RegExp): HTMLButtonElement => Array.from(section.querySelectorAll('button')).find(b => re.test(b.textContent || ''))!;
    await act(async () => { find(/Message the Flavors Culinary Hub \| Hyattsville/).click(); }); await flush();
    expect(document.querySelector('[data-section="support"]:not([hidden])')).not.toBeNull();
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    await act(async () => { (Array.from(nav.querySelectorAll('button')).find(b => /My Reservations/.test(b.textContent || '')) as HTMLElement).click(); }); await flush();
    const page = document.querySelector('[data-section="bookings"]') as HTMLElement;
    expect(page.textContent).not.toMatch(/Make a Reservation|Extend|Check-In/);
  });
});
