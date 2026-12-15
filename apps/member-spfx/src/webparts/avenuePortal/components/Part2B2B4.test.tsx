/** @jest-environment jsdom */
// Part 2 B2 / Q-P10 and B4 (My Team FSM). The Calendar shows company, time and reservation type; other members' entries show their company name (client, 14 Dec 2026).
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { addDays, localDay, zonedToUtc } from '../../../avenue/calendar';
import type { ICalendarEntry, IFacility, IResource } from '../../../avenue/contracts';
import CalendarView from './CalendarView';
import TeamView from './TeamView';
import { SizeContext } from './motion';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const facility: IFacility = { facilityId: 'f', title: 'Flavors Hub', timeZone: 'America/New_York' };
const resources: IResource[] = [{ resourceId: 'stove-1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1, bookable: true }, { resourceId: 'stove-2', title: 'Stove #2', kind: 'Equipment', category: 'Stove', sortOrder: 2, bookable: true }];
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('Calendar names (company shown, own "Your reservation")', () => {
  const dtz: string = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const d2: string = addDays(localDay(new Date(), dtz), 2);
  const entries: ICalendarEntry[] = [
    { bookingId: 'mine', resourceId: '', space: 'Kitchen', equipmentIds: ['stove-1'], memberName: 'Sample Bakery', startUtc: zonedToUtc(d2, '10:00', dtz), endUtc: zonedToUtc(d2, '12:00', dtz), reservationType: 'Cook Station' },
    { bookingId: 'theirs', resourceId: '', space: 'Whole facility', equipmentIds: [], memberName: 'Other Company', startUtc: zonedToUtc(d2, '14:00', dtz), endUtc: zonedToUtc(d2, '16:00', dtz), reservationType: 'Private Event' }
  ];
  const source = { listCalendar: async () => entries, listMyRequests: async () => [{ requestId: 'mine' }] } as never;
  const mount = async (): Promise<void> => {
    await act(async () => { root.render(<SizeContext.Provider value="wide"><CalendarView source={source} facility={facility} resources={resources} initialDay={d2} /></SizeContext.Provider>); });
    await flush();
  };
  it('Month: own entry reads "Your reservation" and its type; another member\'s shows the company name and its type (14 Dec 2026)', async () => {
    await mount();
    const items = Array.from(document.querySelectorAll('aside[aria-label="Selected day"] li')).map(li => li.textContent || '');
    expect(items[0]).toContain('Your reservation'); expect(items[0]).toContain('Cook Station'); expect(items[0]).not.toContain('Sample Bakery');
    expect(items[1]).toContain('Other Company'); expect(items[1]).toContain('Private Event'); expect(items[1]).not.toContain('Reserved');
  });
  it('Week: the boxes and the chosen day show company, time and type', async () => {
    await mount();
    await act(async () => { (Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Week') as HTMLElement).click(); });
    await flush();
    const panel = document.querySelector('[aria-label="Selected day"]') as HTMLElement;
    const items = Array.from(panel.querySelectorAll('li')).map(li => li.textContent || '');
    expect(items[0]).toMatch(/10:00 AM – 12:00 PM.*Your reservation.*Cook Station/);
    expect(items[0]).toContain('Stove #1'); // 5 Dec 2026 (P2-113): the reserved equipment is listed for typed entries too
    expect(items[1]).toMatch(/2:00 PM – 4:00 PM.*Other Company.*Private Event/);
    expect(document.body.textContent).not.toContain('Reserved');
    expect(document.querySelector('[class*="wkEntry"]')!.textContent).toMatch(/10:00 AM – 12:00 PM.*Your reservation/);
    // client, 5 Dec 2026: no Free / Busy wording on the Calendar
    expect(panel.querySelector('[data-testid="day-state"]')).toBeNull();
    const box = document.querySelector(`[role="gridcell"][aria-selected="true"]`) as HTMLElement;
    expect(box.getAttribute('aria-label')).toMatch(/, 2 reservations$/);
  });
  it('Month (client, 5 Dec 2026): one line per reservation in each day; no Available / Busy words', async () => {
    await mount();
    const sel = document.querySelector('[role="gridcell"][aria-selected="true"]') as HTMLElement; // the day it opened on (d2)
    expect(sel.querySelectorAll('[class*="mcBars"] i').length).toBe(2);
    expect(sel.getAttribute('aria-label')).toMatch(/, 2 reservations$/);
    expect(document.querySelector('[class*="mcState"], [class*="mcDot"], [data-testid="day-state"]')).toBeNull();
  });
});

describe('My Team FSM (Part 2 B4)', () => {
  const setValue = async (el: Element | null, value: string): Promise<void> => {
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value); el!.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const click = async (el: Element | null | undefined): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); };
  const btn = (text: string): HTMLButtonElement | undefined => Array.from(document.querySelectorAll('button')).find(b => b.textContent === text);
  it('shows FSM and the certificate number, adds an FSM with the number (required), and edits an existing person', async () => {
    const calls: unknown[][] = [];
    const team = [{ id: 1, teamMemberId: 't1', personName: 'Ana', role: 'Lead', active: true, isFSM: true, certNumber: 'C-1' }, { id: 2, teamMemberId: 't2', personName: 'Bo', role: 'Member', active: true }];
    const src = { listMyTeam: async () => team, addTeamMember: async (...a: unknown[]) => { calls.push(['add', ...a]); }, setTeamMemberFsm: async (...a: unknown[]) => { calls.push(['fsm', ...a]); }, setTeamMemberActive: async () => undefined } as never;
    await act(async () => { root.render(<TeamView source={src} />); });
    await flush();
    expect(document.body.textContent).toContain('FSM, FSM Certificate Number C-1');
    await setValue(document.querySelector('#team-name'), 'Cy');
    await click(document.querySelector('#team-fsm'));
    await click(btn('Add'));
    expect(calls.length).toBe(0);
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Enter the FSM Certificate Number.');
    await setValue(document.querySelector('#team-cert'), 'C-9');
    await click(btn('Add')); await flush();
    expect(calls[0][0]).toBe('add'); expect(calls[0][1]).toBe('Cy'); expect(calls[0][5]).toEqual({ certNumber: 'C-9' });
    await click(document.querySelector('[aria-label="FSM details for Bo"]'));
    await click(document.querySelector('#fsm-2'));
    await setValue(document.querySelector('#cert-2'), 'C-2');
    await click(btn('Save')); await flush();
    expect(calls[1]).toEqual(['fsm', 2, true, 'C-2']);
  });
});
