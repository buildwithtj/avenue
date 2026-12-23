/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility } from '../../../avenue/contracts';
import { reservationAlerts, type IReservationAlert } from '../../../avenue/reservationAlerts';
import NoticesView from './NoticesView';
import { ReservationAlerts } from './ReservationAlerts';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const facility: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York', cleanupMinutes: 30, checkoutAlertMinutes: 30 };
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { localStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('Notices shows the reservation alerts (P2-172)', () => {
  it('renders the alert with the e-mail buttons and runs the route for a click', async () => {
    const end: number = Date.now() + 10 * 60000;
    const alerts: IReservationAlert[] = reservationAlerts([{ requestId: 'r9', space: 'Kitchen', startUtc: new Date(end - 3600000).toISOString(), endUtc: new Date(end).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved' } as never], [{ submissionId: 's', bookingId: 'r9', kind: 'Entry' }], facility, facility.timeZone, Date.now());
    const calls: string[] = [];
    await act(async () => { root.render(<NoticesView source={{ listNotices: async () => [] } as never} facility={facility} reservationAlerts={alerts} onAlertAction={(a, x) => { calls.push(`${a.requestId}:${x}`); }} />); });
    const box = host.querySelector('[data-testid="reservation-alerts"]') as HTMLElement;
    expect(box.textContent).toContain('Reservation Ending Soon');
    expect(box.textContent).toContain('ends in 10 minutes');
    const b = Array.from(box.querySelectorAll('button')).filter(x => x.textContent === 'Request an Extension')[0];
    await act(async () => { b.click(); });
    expect(calls).toEqual(['r9:extend']);
  });
  it('shows nothing when no alert applies', async () => {
    await act(async () => { root.render(<NoticesView source={{ listNotices: async () => [] } as never} facility={facility} reservationAlerts={[]} onAlertAction={() => undefined} />); });
    expect(host.querySelector('[data-testid="reservation-alerts"]')).toBeNull();
  });
});

describe('Compact reservation alert (developer, 8 Dec 2026)', () => {
  it('shows the title and first paragraph; the rest of the wording sits under Details, nothing dropped', async () => {
    const a: IReservationAlert = { key: 'cleanup|r1', kind: 'cleanup', requestId: 'r1', title: 'T', paragraphs: ['First.', 'Second.', 'Third.'], actions: [{ action: 'checkout', label: 'Complete My Checkout' }] };
    await act(async () => { root.render(<ReservationAlerts alerts={[a]} onAction={() => undefined} />); });
    const art = host.querySelector('article') as HTMLElement;
    const text = art.querySelector('div') as HTMLElement;
    expect(Array.from(text.children).filter(c => c.tagName === 'P').map(c => c.textContent)).toEqual(['First.']);
    const more = art.querySelector('details') as HTMLDetailsElement;
    expect(more.open).toBe(false);
    expect((more.querySelector('summary') as HTMLElement).textContent).toBe('Details');
    expect(Array.from(more.querySelectorAll('p')).map(p => p.textContent)).toEqual(['Second.', 'Third.']);
  });
  it('a one-paragraph alert has no Details', async () => {
    const a: IReservationAlert = { key: 'k', kind: 'endingSoon', requestId: 'r1', title: 'T', paragraphs: ['Only.'], actions: [] };
    await act(async () => { root.render(<ReservationAlerts alerts={[a]} onAction={() => undefined} />); });
    expect(host.querySelector('details')).toBeNull();
  });
});
