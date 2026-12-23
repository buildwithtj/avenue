/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { TimeRangeBar } from './TimeRangeBar';

// Requested Time bar (developer, 15 Dec 2026): two independent handles that snap to their own allowed times and never cross.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
let rect: jest.SpyInstance;
// The bar spans 8:00 AM to 4:00 PM over 480px: 1px is one minute.
const MIN = 480; const MAX = 960;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, width: MAX - MIN, top: 0, height: 48, right: MAX - MIN, bottom: 48, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect);
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); });

const fmt = (m: number): string => `${Math.floor(m / 60) % 12 || 12}:${(m % 60 < 10 ? '0' : '') + String(m % 60)} ${m >= 720 ? 'PM' : 'AM'}`;
// Free 8:00 AM to 2:00 PM; 2:00 PM to 4:00 PM is reserved. 1 h to 4 h, 30-minute steps (the same rule BookFlow uses).
const FREE = [{ a: 480, b: 840 }];
const ends = (a: number): number[] => { const out: number[] = []; for (let e = a + 60; e <= Math.min(a + 240, 840); e += 30) { out.push(e); } return out; };
const STARTS: number[] = []; for (let m = 480; m <= 780; m += 30) { STARTS.push(m); }
const log: string[] = [];
function Harness(p: { start: number; end: number }): React.ReactElement {
  const [start, setStart] = React.useState<number>(p.start);
  const [end, setEnd] = React.useState<number>(p.end);
  return <TimeRangeBar min={MIN} max={MAX} start={start} end={end} step={30} free={FREE} format={fmt}
    startOpts={STARTS.filter(a => ends(a).indexOf(end) >= 0)} endOpts={ends(start)}
    onStart={m => { log.push(`s${m}`); setStart(m); }} onEnd={m => { log.push(`e${m}`); setEnd(m); }} />;
}
const draw = async (start: number, end: number): Promise<void> => { log.length = 0; await act(async () => { root.render(<Harness start={start} end={end} />); }); };
const h = (w: 'start' | 'end'): HTMLElement => host.querySelector(`[data-handle="${w}"]`) as HTMLElement;
const now = (w: 'start' | 'end'): number => Number(h(w).getAttribute('aria-valuenow'));
const fire = (el: HTMLElement, type: string, x: number): void => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x })); };
/** Drags a handle to a time (in minutes) on the bar. */
const drag = async (w: 'start' | 'end', to: number): Promise<void> => {
  const el = h(w);
  await act(async () => { fire(el, 'pointerdown', now(w) - MIN); });
  await act(async () => { fire(h(w), 'pointermove', to - MIN); });
  await act(async () => { fire(h(w), 'pointerup', to - MIN); });
};
const key = async (w: 'start' | 'end', k: string): Promise<void> => { await act(async () => { h(w).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

describe('TimeRangeBar', () => {
  it('shows both times, the total and aria values in 12-hour text', async () => {
    await draw(540, 660);
    expect(host.querySelector('[data-testid="trb-start"]')!.textContent).toBe('9:00 AM');
    expect(host.querySelector('[data-testid="trb-end"]')!.textContent).toBe('11:00 AM');
    expect(host.querySelector('[data-testid="trb-total"]')!.textContent).toBe('Total: 2 h');
    expect(Array.from(host.querySelectorAll('dt')).map(d => d.textContent)).toEqual(['Start Time', 'End Time']);
    const s = h('start');
    expect([s.getAttribute('role'), s.getAttribute('aria-label'), s.getAttribute('aria-valuenow'), s.getAttribute('aria-valuetext'), s.getAttribute('aria-valuemin'), s.getAttribute('aria-valuemax')])
      .toEqual(['slider', 'Start time', '540', '9:00 AM', '480', '600']);
    const e = h('end');
    expect([e.getAttribute('aria-label'), e.getAttribute('aria-valuetext'), e.getAttribute('aria-valuemin'), e.getAttribute('aria-valuemax')]).toEqual(['End time', '11:00 AM', '600', '780']);
    expect(host.querySelectorAll('[data-off]').length).toBe(1); // 2:00 PM to 4:00 PM drawn unavailable
  });
  it('drags the start right and left; the end never moves', async () => {
    await draw(540, 720);
    await drag('start', 598);
    expect([now('start'), now('end')]).toEqual([600, 720]);
    await drag('start', 490);
    expect([now('start'), now('end')]).toEqual([480, 720]);
    expect(log.every(l => l.startsWith('s'))).toBe(true);
    expect(host.querySelector('[data-testid="trb-total"]')!.textContent).toBe('Total: 4 h');
  });
  it('drags the end right and left; the start never moves', async () => {
    await draw(540, 660);
    await drag('end', 755);
    expect([now('start'), now('end')]).toEqual([540, 750]);
    await drag('end', 610);
    expect([now('start'), now('end')]).toEqual([540, 600]);
    expect(log.every(l => l.startsWith('e'))).toBe(true);
  });
  it('handles never cross: each stops at its last allowed time', async () => {
    await draw(540, 660);
    await drag('start', 900);                 // past the end: stops one hour before it
    expect([now('start'), now('end')]).toEqual([600, 660]);
    await drag('end', 300);                   // past the start: stops one hour after it
    expect([now('start'), now('end')]).toEqual([600, 660]);
    await drag('end', 960);                   // into reserved time: stops at the end of the free stretch
    expect(now('end')).toBe(840);
    expect(now('start')).toBe(600);
  });
  it('snaps only to allowed values', async () => {
    await draw(540, 660);
    const seen: number[] = [];
    for (const x of [497, 512, 556, 590]) { await drag('start', x); seen.push(now('start')); }
    seen.forEach(v => expect(STARTS.filter(a => ends(a).indexOf(660) >= 0)).toContain(v));
    expect(seen).toEqual([510, 510, 570, 600]);
  });
  it('keyboard: arrows move 30 minutes and stop at the limit; Home and End jump to the ends', async () => {
    await draw(540, 660);
    await key('start', 'ArrowRight');
    expect([now('start'), now('end')]).toEqual([570, 660]);
    await key('start', 'ArrowRight'); await key('start', 'ArrowRight');
    expect(now('start')).toBe(600);           // one hour before the end: the handle stops
    await key('end', 'ArrowLeft');
    expect(now('end')).toBe(660);             // cannot shrink below one hour
    await key('end', 'ArrowUp');
    expect([now('start'), now('end')]).toEqual([600, 690]);
    await key('start', 'Home');
    expect(now('start')).toBe(480);
    await key('end', 'End');
    expect([now('start'), now('end')]).toEqual([480, 720]);
  });
  it('handles keep a 44px hit area and touch-action none (pinned in the stylesheet)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs: { readFileSync(p: string, enc: string): string } = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cwd: () => string = require('process').cwd;
    const css: string = fs.readFileSync(`${cwd()}/src/webparts/avenuePortal/components/Site.module.scss`, 'utf8');
    const thumb: string = (css.match(/\.trbThumb \{[^}]*/) || [''])[0];
    expect(thumb).toContain('width: 44px; height: 44px;');
    expect(thumb).toContain('touch-action: none');
    expect(css).toMatch(/\$tappable: "[^"]*\[role='slider'\]/);
    expect(css).not.toMatch(/\.trb[A-Za-z]*[^{]*\{[^}]*backdrop-filter/);
  });
});
