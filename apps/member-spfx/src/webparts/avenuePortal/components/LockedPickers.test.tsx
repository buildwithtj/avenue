/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { DateArc } from './DateArc';
import BookFlow from './BookFlow';
import { SizeContext } from './motion';
import { addDays, localDay } from '../../../avenue/calendar';
import type { IResource } from '../../../avenue/contracts';
const RES: IResource[] = [{ resourceId: 's1', title: 'Stove 1', kind: 'Equipment', category: 'Stove', sortOrder: 1 }, { resourceId: 'p1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 2 }];

// LOCKED (developer, 8 Dec 2026): the date wheel must not change unless the developer asks. The clock dial was replaced by the
// Requested Time bar (developer, 15 Dec 2026), which is not locked.
// Jest runs under Node; the project tsconfig has no Node types, so fs and cwd come through the global require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const read = (f: string): string => fs.readFileSync(`${cwd()}/src/webparts/avenuePortal/components/${f}`, 'utf8');
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); }); };
const norm = (h: string): string => h.replace(/:r[0-9a-z]+:/g, ':id:');
const DAYS: string[] = ['2026-12-07', '2026-12-08', '2026-12-09'];

const DATE_ARC_HTML = '<div class="flat" role="listbox" data-lenis-prevent="" aria-label="Pick a day" tabindex="0" aria-activedescendant=":id:2026-12-08" data-arc="flat"><div id=":id:2026-12-07" role="option" aria-selected="false" aria-label="Monday, December 7" class="cell bub    "><b>07</b></div><div id=":id:2026-12-08" role="option" aria-selected="true" aria-label="Tuesday, December 8" class="cell bub today   sel"><b>08</b></div><div id=":id:2026-12-09" role="option" aria-selected="false" aria-label="Wednesday, December 9" class="cell bub    "><b>09</b></div></div><span class="sr" aria-live="polite">Tuesday, December 8</span>';

describe('locked pickers', () => {
  it('DateArc markup is unchanged', async () => {
    await act(async () => { root.render(<DateArc days={DAYS} value="2026-12-08" today="2026-12-08" label="Pick a day" onChange={() => undefined} renderDay={d => <b>{d.slice(8)}</b>} />); });
    expect(norm(host.innerHTML)).toBe(DATE_ARC_HTML);
  });
  it('Make a Reservation uses DateArc on a phone and the Requested Time bar from the Start and End buttons', async () => {
    const src = { listCalendar: async () => [], getMyMembership: async () => ({ monthlyHours: 10 }), listMyRequests: async () => [] } as never;
    const fac = { facilityId: 'f', title: 'Flavors', timeZone: 'America/New_York', minBookingMinutes: 60, bookingStepMinutes: 30, minPrepTables: 1 } as never;
    await act(async () => { root.render(<SizeContext.Provider value="phone"><BookFlow source={src} facility={fac} resources={RES} preselectDay={addDays(localDay(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone), 1)} tables={[]} onSent={() => undefined} userEmail="m@x" /></SizeContext.Provider>); }); await flush();
    expect(host.querySelector('[data-arc]')).not.toBeNull();
    const start = host.querySelectorAll('button[aria-haspopup="dialog"]')[0] as HTMLElement;
    expect(start).toBeDefined();
    await act(async () => { start.click(); }); await flush();
    expect(document.body.querySelectorAll('[role="dialog"] [role="slider"]').length).toBe(2);
    expect(document.body.querySelector('.ckDial')).toBeNull();
  });
  it('BookFlow imports DateArc and the Requested Time bar, no longer the clock dial or the range slider', () => {
    const src: string = read('BookFlow.tsx');
    expect(src).toContain("from './DateArc'");
    expect(src).toContain("from './TimeRangeBar'");
    expect(src).not.toContain('ClockPicker');
    expect(src).not.toContain('RangeSlider');
  });
  it('DateArc carries the lock header', () => {
    expect(read('DateArc.tsx').slice(0, 80)).toContain('LOCKED COMPONENT');
  });
});
