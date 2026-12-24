/** @jest-environment jsdom */
// Client comment, 24 Dec 2026: Edit Reservation on My Reservations.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { addDays, localDay, zonedToUtc } from '../../../avenue/calendar';
import MyBookings from './MyBookings';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TZ = 'America/New_York';
const facility: IFacility = { facilityId: 'f', title: 'F', timeZone: TZ, minPrepTables: 1 };
const resources: IResource[] = [
  { resourceId: 'stove-1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1 },
  { resourceId: 'prep-1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 2 }
];
const day: string = addDays(localDay(new Date(), TZ), 5);
const r: IMyRequest = { requestId: 'req-1', space: 'Kitchen', equipmentIds: ['stove-1', 'prep-1'], startUtc: zonedToUtc(day, '09:00', TZ), endUtc: zonedToUtc(day, '11:00', TZ), cancelSent: false, cancelRequested: false, status: 'Approved' };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
const button = (name: RegExp): HTMLButtonElement => Array.from(document.querySelectorAll('button')).filter(b => name.test((b.textContent || '').trim()))[0];
const click = async (el: Element): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const type = async (name: string, value: string): Promise<void> => {
  const el = document.querySelector(`[name="${name}"]`) as HTMLInputElement;
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { (Object.getOwnPropertyDescriptor(proto, 'value') as PropertyDescriptor).set!.call(el, value); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
  await flush();
};

describe('Edit Reservation', () => {
  it('sends each change through its route; a partial failure names it and a retry resends only that part under the same id', async () => {
    const calls: { kind: string; id: string }[] = [];
    let fail: boolean = true;
    const source = {
      listMyRequests: async () => [r], listCalendar: async () => [], listMyStorageRequests: async () => [], listMySupportMessages: async () => [],
      submitExtension: async (_b: unknown, _end: string, id: string) => { calls.push({ kind: 'extend', id }); },
      submitStorageRequest: async (_i: unknown, id: string) => { calls.push({ kind: 'storage', id }); if (fail) { throw new Error('No connection.'); } },
      submitSupportMessage: async () => { calls.push({ kind: 'message', id: '' }); }
    } as never;
    await act(async () => { root.render(<MyBookings source={source} facility={facility} resources={resources} onBook={() => undefined} />); });
    await flush();
    await click(button(/^Edit Reservation$/));
    await type('end', '12:00');
    await type('rate', 'full-refrigerator:1-door');
    await click(button(/^Send for Approval$/));
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Sent: more time until 12:00 PM EST. Not sent: storage (');
    expect(calls.map(c => c.kind)).toEqual(['extend', 'storage']);
    fail = false;
    await click(button(/^Try Again$/));
    expect(calls.map(c => c.kind)).toEqual(['extend', 'storage', 'storage']);
    expect(calls[2].id).toBe(calls[1].id);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).toContain('for approval: more time until');
  });

  it('a waiting change request and staff\'s reply show on the reservation; invalid input sends nothing', async () => {
    const sent: unknown[] = [];
    const message = { id: 1, messageId: 'm', threadId: 'm', category: 'Reservation', subject: 'Change request: x', body: 'x\nReservation ID: req-1' };
    const staff: { reply?: string } = {};
    const source = { listMyRequests: async () => [r], listCalendar: async () => [], listMySupportMessages: async () => [{ ...message, reply: staff.reply }], submitSupportMessage: async () => { sent.push(1); } } as never;
    const show = async (): Promise<void> => {
      act(() => root.unmount()); root = createRoot(host);
      await act(async () => { root.render(<MyBookings source={source} facility={facility} resources={resources} onBook={() => undefined} />); });
      await flush();
    };
    await show();
    expect(host.textContent).toContain('Change requested, waiting for approval');
    await click(button(/^Edit Reservation$/));
    await type('start', '10:00');
    await click(button(/^Send for Approval$/));
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('already waiting');
    expect(sent.length).toBe(0);
    staff.reply = 'Approved, see you at 10.';
    await show();
    expect(host.textContent).not.toContain('waiting for approval');
    expect(host.textContent).toContain('Reply from Flavors Culinary Hub | Hyattsville: Approved, see you at 10.');
  });
});
