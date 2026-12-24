/** @jest-environment jsdom */
// 1.17.15 My bookings: one card per date (device clock), bookings as blocks under their time. The device is put in Asia/Kolkata.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyCheckIn, IMyRequest } from '../../../avenue/contracts';
import { addDays, localDay, zonedToUtc } from '../../../avenue/calendar';
import { agendaDayHeader } from '../../../avenue/ui-view';
import MyBookings from './MyBookings';
import MonthCalendar from './MonthCalendar';
import { SizeContext } from './motion';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const facility: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York' };
const DEVICE = 'Asia/Kolkata';
// Client, 24 Dec 2026: times are the facility's (Eastern) whatever the device says.
const KITCHEN = 'America/New_York';
const realResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) { return { ...realResolved.call(this), timeZone: DEVICE }; });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); jest.restoreAllMocks(); });
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
const req = (id: string, ymd: string, from: string, to: string): IMyRequest => ({ requestId: id, space: 'Kitchen', startUtc: zonedToUtc(ymd, from, KITCHEN), endUtc: zonedToUtc(ymd, to, KITCHEN), cancelSent: false, cancelRequested: false, status: 'Approved' });
const sp = (x: string | undefined): string => (x || '').replace(/\u202f/g, ' ');

describe('My bookings date cards', () => {
  it('two bookings on one day and one on another: two cards with headers, count, order and one divider; times on the facility clock, not the device one', async () => {
    const today: string = localDay(new Date(), KITCHEN);
    const d1: string = addDays(today, 1);
    const d3: string = addDays(today, 3);
    const list: IMyRequest[] = [req('c', d3, '09:00', '10:00'), req('b', d1, '14:00', '16:30'), req('a', d1, '10:00', '12:00')];
    await act(async () => { root.render(<MyBookings source={{ listMyRequests: async () => list } as never} facility={facility} onBook={() => undefined} />); });
    await flush();
    const cards = Array.from(host.querySelectorAll('[data-testid="booking-day"]')) as HTMLElement[];
    expect(cards.length).toBe(2);
    expect(cards.map(c => c.id)).toEqual([`day-${d1}`, `day-${d3}`]);
    expect(cards[0].querySelector('h2 b')?.textContent).toBe(agendaDayHeader(d1, today));
    expect(cards[0].querySelector('h2 b')?.textContent).toMatch(/^Tomorrow, /);
    expect(cards[0].querySelector('h2 em')?.textContent).toBe('2 reservations');
    expect(cards[1].querySelector('h2 b')?.textContent).not.toMatch(/Today|Tomorrow/);
    expect(cards[1].querySelector('h2 em')).toBeNull();
    const blocks = Array.from(cards[0].querySelectorAll('li[data-booking]')) as HTMLElement[];
    expect(blocks.map(b => b.getAttribute('data-booking'))).toEqual(['a', 'b']);
    expect(cards[0].querySelectorAll('li[data-booking] + li[data-booking]').length).toBe(1); // the one hairline between the two blocks
    expect(sp(blocks[0].querySelector('button b')?.textContent || undefined)).toBe('10:00 AM – 12:00 PM');
    expect(blocks[1].querySelector('button em')?.textContent).toBe('2 h 30 min');
    // no box inside the card: each block is a list item, not a nested card section
    expect(cards[0].querySelectorAll('[data-testid="booking-day"]').length).toBe(0);
  });
  it('9 Dec 2026: a declined reservation is history only; the count and the strip time use active ones; its status is a coloured word', async () => {
    const d1: string = addDays(localDay(new Date(), KITCHEN), 1);
    const list: IMyRequest[] = [{ ...req('no', d1, '09:00', '12:30'), status: 'Declined' }, req('yes', d1, '12:30', '14:00')];
    await act(async () => { root.render(<MyBookings source={{ listMyRequests: async () => list } as never} facility={facility} onBook={() => undefined} />); });
    await flush();
    const cards = Array.from(host.querySelectorAll('[data-testid="booking-day"]')) as HTMLElement[];
    expect(cards.length).toBe(1);
    expect(Array.from(cards[0].querySelectorAll('li[data-booking]')).map(b => b.getAttribute('data-booking'))).toEqual(['yes']);
    expect(cards[0].querySelector('h2 em')).toBeNull(); // no "2 reservations"
    expect(host.textContent).not.toContain('Declined');
    const times: string[] = Array.from(host.querySelectorAll('small[aria-hidden="true"]')).map(x => sp(x.textContent || undefined));
    expect(times).toContain('12:30 PM');
    expect(times).not.toContain('9 AM');
    await act(async () => { (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Reservation History') as HTMLElement).click(); });
    await flush();
    const word = host.querySelector('li[data-booking="no"] [data-testid="row-status"]') as HTMLElement;
    expect([word.textContent, word.getAttribute('data-tone')]).toEqual(['Declined', 'bad']);
    expect(word.className).not.toMatch(/mbStamp/);
  });
  it('22 Dec 2026: once Check-Out is sent, nothing says "In Progress" any more, before the end time too', async () => {
    const running: IMyRequest = { requestId: 'r', space: 'Kitchen', startUtc: new Date(Date.now() - 60000).toISOString(), endUtc: new Date(Date.now() + 3600000).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved' };
    const show = async (checkIns: IMyCheckIn[]): Promise<string> => {
      await act(async () => { root.render(<MyBookings source={{ listMyRequests: async () => [running] } as never} facility={facility} checkIns={checkIns} onBook={() => undefined} />); });
      await flush();
      return host.textContent || '';
    };
    const entry: IMyCheckIn = { submissionId: '1', bookingId: 'r', kind: 'Entry', outcome: 'Recorded' };
    expect(await show([entry])).toContain('In Progress, until');
    expect(await show([entry, { submissionId: '2', bookingId: 'r', kind: 'Exit', outcome: 'Recorded' }])).not.toContain('In Progress, until');
    expect(Array.from(host.querySelectorAll('em')).map(e => e.textContent)).not.toContain('Next');
  });
  it('Today label on the facility date', async () => {
    const today: string = localDay(new Date(), KITCHEN);
    const late: IMyRequest = { requestId: 't', space: 'Kitchen', startUtc: new Date(Date.now() + 60000).toISOString(), endUtc: new Date(Date.now() + 61 * 60000).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved' };
    await act(async () => { root.render(<MyBookings source={{ listMyRequests: async () => [late] } as never} facility={facility} onBook={() => undefined} />); });
    await flush();
    const head: string = host.querySelector('[data-testid="booking-day"] h2 b')?.textContent || '';
    expect(head).toBe(agendaDayHeader(localDay(late.startUtc, KITCHEN), today));
    expect(head).toMatch(localDay(late.startUtc, KITCHEN) === today ? /^Today, / : /^Tomorrow, /);
  });
});

describe('Client comments, 24 Dec 2026', () => {
  const click = async (el: Element | null | undefined): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); await flush(); };
  const d1: string = addDays(localDay(new Date(), KITCHEN), 1);

  const details = async (storage?: () => Promise<unknown[]>): Promise<string> => {
    const source = { listMyRequests: async () => [req('r1', d1, '10:00', '12:00')], ...(storage ? { listMyStorageRequests: storage } : {}) } as never;
    await act(async () => { root.render(<MyBookings source={source} facility={facility} onBook={() => undefined} />); });
    await flush();
    await click(host.querySelector('li[data-booking] button'));
    return (document.querySelector('[role="dialog"]') as HTMLElement).textContent || '';
  };

  it('Reservation Details: Hours, Storage and the paid add-on charge as recorded on the linked storage request', async () => {
    const text = await details(async () => [
      { id: 1, requestId: 's1', item: 'Full Refrigerator', quantity: 1, notes: 'Paid add-on for reservation r1: Full Refrigerator: 1 Door, Monthly, 1 × $385.00 = $385.00.' },
      { id: 2, requestId: 's2', item: 'Full Freezer', quantity: 1, notes: 'Paid add-on for reservation other: Full Freezer: 1 Door, Daily, 1 × $75.00 = $75.00.' }
    ]);
    expect(text).toContain('Hours2 h');
    expect(text).toContain('StorageFull Refrigerator × 1');
    expect(text).toContain('Paid Add-Ons (Optional)Full Refrigerator: 1 Door, Monthly, 1 × $385.00 = $385.00');
    expect(text).toContain('Charges$385.00');
    expect(text).not.toContain('Full Freezer');
  });
  it('Reservation Details: no linked storage reads "None"; an unreadable list leaves Storage out', async () => {
    const none = await details(async () => []);
    expect(none).toContain('StorageNone');
    expect(none).toContain('Paid Add-Ons (Optional)NoneChargesNo add-on charges');
    act(() => root.unmount()); root = createRoot(host);
    expect(await details(async () => { throw new Error('x'); })).not.toContain('Storage');
  });

  it('Month calendar: the name sits on the day on a wide screen, not on a phone or a day with more than three', async () => {
    const at = (id: string, i: number): object => ({ bookingId: id, facilityId: 'f', startUtc: zonedToUtc(d1, `${10 + i}:00`, KITCHEN), endUtc: zonedToUtc(d1, `${11 + i}:00`, KITCHEN), space: 'Kitchen', memberName: `Company ${i}` });
    const show = async (size: 'wide' | 'phone', n: number): Promise<HTMLElement> => {
      act(() => root.unmount()); root = createRoot(host);
      const source = { listCalendar: async () => Array.from({ length: n }, (_, i) => at(`b${i}`, i)) } as never;
      await act(async () => { root.render(<SizeContext.Provider value={size}><MonthCalendar source={source} facility={facility} resources={[]} initialDay={d1} ownIds={['b0']} /></SizeContext.Provider>); });
      await flush();
      return host.querySelector('[role="gridcell"][aria-selected="true"]') as HTMLElement;
    };
    const wide = await show('wide', 2);
    expect(Array.from(wide.querySelectorAll('span span')).map(x => x.textContent)).toEqual(['Your reservation', 'Company 1']);
    expect(wide.querySelectorAll('i').length).toBe(2);
    expect((await show('phone', 2)).textContent).not.toContain('Company');
    const many = await show('wide', 4);
    expect(many.textContent).not.toContain('Company');
    expect(many.querySelectorAll('i').length).toBe(4);
  });
});
