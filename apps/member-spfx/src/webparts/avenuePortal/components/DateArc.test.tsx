/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { arcTile, BH, BW, DateArc } from './DateArc';
import { DateStrip } from './DateStrip';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const wait = async (ms: number): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); }); };
const DAYS: string[] = ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
const setMotion = (reduced: boolean): void => {
  (window as unknown as { matchMedia: unknown }).matchMedia = (q: string): unknown => ({ matches: /reduce/.test(q) ? reduced : false, media: q, addEventListener: (): void => undefined, removeEventListener: (): void => undefined });
};

let host: HTMLDivElement; let root: Root; let got: string[];
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); got = []; });
afterEach(() => { act(() => root.unmount()); host.remove(); delete (window as unknown as { matchMedia?: unknown }).matchMedia; });

const Harness = (p: { start?: string; Comp?: typeof DateArc; off?: boolean }): React.ReactElement => {
  const [v, setV] = React.useState<string>(p.start || '2026-11-27');
  const C = p.Comp || DateArc;
  return <C days={DAYS} value={v} label="Pick a day" today="2026-11-27" disabled={p.off ? (d => d < '2026-11-27') : undefined} onChange={d => { got.push(d); setV(d); }} renderDay={d => <b>{d.slice(8)}</b>} />;
};
const draw = async (el: React.ReactElement): Promise<void> => { await act(async () => { root.render(el); }); };
const opts = (): HTMLElement[] => Array.from(host.querySelectorAll('[role="option"]'));
const sel = (): string => (host.querySelector('[aria-selected="true"]') as HTMLElement).getAttribute('aria-label') || '';
const key = async (k: string): Promise<void> => { await act(async () => { (host.querySelector('[role="listbox"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

describe('DateArc', () => {
  it('renders every date as an option, the value selected, and announces it', async () => {
    setMotion(false);
    await draw(<Harness />);
    expect(opts().length).toBe(DAYS.length);
    expect(sel()).toBe('Friday, November 27');
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe('Friday, November 27');
    expect(host.querySelector('[data-arc="arc"]')).not.toBeNull();
  });

  it('arrow keys, Home and End move the selection and call onChange', async () => {
    setMotion(false);
    await draw(<Harness />);
    await key('ArrowRight'); await wait(450);
    expect(got).toEqual(['2026-11-28']);
    expect(sel()).toBe('Saturday, November 28');
    await key('ArrowLeft'); await wait(450);
    expect(got[1]).toBe('2026-11-27');
    await key('End'); await wait(900);
    expect(got[2]).toBe('2026-12-04');
    await key('Home'); await wait(900);
    expect(got[3]).toBe('2026-11-26');
  });

  it('tapping a date glides it to the centre and selects it', async () => {
    setMotion(false);
    await draw(<Harness />);
    await act(async () => { opts()[3].click(); });
    await wait(500);
    expect(got).toEqual(['2026-11-29']);
    expect(sel()).toBe('Sunday, November 29');
  });

  it('reduced motion renders the flat scroll-snap row with the same options', async () => {
    setMotion(true);
    await draw(<Harness />);
    expect(host.querySelector('[data-arc="flat"]')).not.toBeNull();
    expect(host.querySelector('svg')).toBeNull();
    expect(opts().length).toBe(DAYS.length);
    await act(async () => { opts()[2].click(); });
    expect(got).toEqual(['2026-11-28']);
    await key('ArrowRight');
    expect(got[1]).toBe('2026-11-29');
  });
});

describe('DateArc disabled days', () => {
  it('greys them, ignores taps, and arrow keys never leave the first enabled day', async () => {
    setMotion(false);
    await draw(<Harness off />);
    expect(opts()[0].getAttribute('aria-disabled')).toBe('true');
    expect(opts()[1].getAttribute('aria-disabled')).toBeNull();
    await act(async () => { opts()[0].click(); });
    await wait(400);
    await key('ArrowLeft'); await wait(400);
    await key('Home'); await wait(400);
    expect(got).toEqual([]);
    expect(sel()).toBe('Friday, November 27');
    await key('ArrowRight'); await wait(450);
    expect(got).toEqual(['2026-11-28']);
  });

  it('flat row and week bar also refuse disabled days', async () => {
    setMotion(true);
    await draw(<Harness off />);
    await act(async () => { opts()[0].click(); });
    await key('ArrowLeft');
    expect(got).toEqual([]);
    act(() => root.unmount()); root = createRoot(host);
    await draw(<Harness off Comp={DateStrip} />);
    const first = host.querySelector('[aria-label="Pick a day"] [role="option"][aria-label="Thursday, November 26"]') as HTMLElement;
    expect(first.getAttribute('aria-disabled')).toBe('true');
    await act(async () => { first.click(); });
    expect(got).toEqual([]);
  });
});

describe('DateStrip (wide and mid, 1.17.17)', () => {
  const tiles = (): HTMLElement[] => Array.from(host.querySelectorAll('[aria-label="Pick a day"] [role="option"]'));
  const strip = (): HTMLElement => host.querySelector('[role="listbox"][aria-label="Pick a day"]') as HTMLElement;
  const press = async (k: string): Promise<void> => { await act(async () => { strip().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); await wait(5); };
  it('one row of every day as phone-shaped tiles, the value selected with the one tab stop; a click picks', async () => {
    await draw(<Harness Comp={DateStrip} />);
    expect(tiles().length).toBe(DAYS.length);
    expect(tiles().every(t => /\btile_/.test(t.className) || /tile/.test(t.className))).toBe(true);
    expect(tiles().filter(t => t.tabIndex === 0).map(t => t.getAttribute('data-d'))).toEqual(['2026-11-27']);
    expect(sel()).toBe('Friday, November 27');
    await act(async () => { tiles()[4].click(); });
    expect(got).toEqual(['2026-11-30']);
  });
  it('arrows move a day, PageDown a week, Home returns to today; disabled days are skipped', async () => {
    await draw(<Harness Comp={DateStrip} off />);
    await press('ArrowRight');
    await press('PageDown');
    await press('Home');
    await press('ArrowLeft'); // Nov 26 is disabled: stays
    expect(got).toEqual(['2026-11-28', '2026-12-05', '2026-11-27']);
  });
  it('grows past the given days (rolling window) when a later day is chosen, and the month button jumps', async () => {
    await draw(<Harness Comp={DateStrip} />);
    await act(async () => { (host.querySelector('[aria-haspopup="dialog"]') as HTMLElement).click(); });
    await act(async () => { (host.querySelector('[aria-label="Next month"]') as HTMLElement).click(); });
    await act(async () => { (host.querySelector('[role="dialog"] [data-mc="2026-12-20"]') as HTMLElement).click(); });
    expect(got).toEqual(['2026-12-20']);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector('[role="option"][data-d="2026-12-20"]')?.getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('[aria-label="Previous week"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Next week"]')).not.toBeNull();
  });
});

// 1.17.13: neighbouring dates never touch. Each bubble is a rotated, scaled 56 x 64 box placed by arcTile (the same numbers paint uses);
// the clear distance between neighbouring boxes must be at least 8 px on 360, 390 and 430 px phones, also mid-swipe.
describe('DateArc spacing', () => {
  type P = [number, number];
  const box = (w: number, off: number): P[] => {
    const g = arcTile(w, off); const hw = BW * g.s / 2; const hh = BH * g.s / 2; const c = Math.cos(g.th); const s = Math.sin(g.th);
    return ([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] as P[]).map(([x, y]) => [g.x + x * c - y * s, g.y + x * s + y * c] as P);
  };
  const seg = (p: P, a: P, b: P): number => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy);
  };
  const gap = (a: P[], b: P[]): number => {
    let m = Infinity;
    for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) { m = Math.min(m, seg(a[i], b[j], b[(j + 1) % 4]), seg(b[i], a[j], a[(j + 1) % 4])); } }
    return m;
  };
  it('keeps at least 8 px between every pair of visible neighbours', () => {
    for (const w of [360, 390, 430]) {
      for (const frac of [0, 0.25, 0.5, 0.75]) {
        for (let k = -8; k < 8; k++) {
          if (!arcTile(w, k - frac).shown || !arcTile(w, k + 1 - frac).shown) { continue; }
          const g = gap(box(w, k - frac), box(w, k + 1 - frac));
          expect([w, frac, k, g >= 8]).toEqual([w, frac, k, true]);
        }
      }
    }
  });
});
