import * as React from 'react';
import ds from './DateSelect.module.scss';
import { dayFmt, longDay, type IDateArcProps } from './DateArc';
import { addDays } from '../../../avenue/calendar';
import { useReducedMotion } from './motion';

const monthOf = (vm: string): string => dayFmt(`${vm}-01`, { month: 'long', year: 'numeric' });
const shiftMonth = (vm: string, k: number): string => { const d: Date = new Date(Date.UTC(+vm.slice(0, 4), +vm.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const EXTEND: number = 28; // days added each time the member scrolls near the end

export interface IDateStripProps extends IDateArcProps {
  /** How many days past the last given day the strip may grow as the member scrolls or jumps (default 365). */
  horizonDays?: number;
  /** Show a Today button in the strip's head (pages that have their own Today leave it off). */
  showToday?: boolean;
  /** Leave out the month / week / Today row (Book on a phone keeps its own "1 · Date", month and Calendar row on one line). */
  hideHead?: boolean;
}

/**
 * Wide and mid date selector (1.17.17), the same family as the phone wheel (DateArc): one straight row of day tiles of the phone's
 * shape. A native horizontal scroller (touch swipe, trackpad and horizontal wheel with the platform's momentum, scroll-snap to a
 * tile) plus mouse drag with a short glide. It opens centred on the selected day, grows as the member scrolls towards the end
 * (a rolling window up to `horizonDays`), ‹ › page a week, the month label follows the centred day and opens the month grid to
 * jump, and Today returns to today. Keyboard: arrows a day, PageUp/PageDown a week, Home today; roving tabindex on the tiles.
 */
export function DateStrip(props: IDateStripProps): React.ReactElement {
  const { value, onChange, renderDay, label, markers, today, describe, disabled } = props;
  const reduced: boolean = useReducedMotion();
  const horizon: number = props.horizonDays === undefined ? 365 : props.horizonDays;
  const lastGiven: string = props.days[props.days.length - 1] || value;
  const maxDay: string = addDays(lastGiven, horizon);
  const [extra, setExtra] = React.useState<number>(0);
  // Make sure the selected day is always inside the window.
  const need: number = value > lastGiven ? Math.round((Date.parse(`${value}T00:00:00Z`) - Date.parse(`${lastGiven}T00:00:00Z`)) / 86400000) + 7 : 0;
  const ext: number = Math.min(horizon, Math.max(extra, need));
  const days: string[] = React.useMemo(() => props.days.concat(Array.from({ length: ext }, (_, i) => addDays(lastGiven, i + 1))), [props.days, ext, lastGiven]);
  const off = (d: string): boolean => !!(disabled && disabled(d));

  const track: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const [focusDay, setFocusDay] = React.useState<string>(value);
  const [viewMonth, setViewMonth] = React.useState<string>(value.slice(0, 7));
  const [edges, setEdges] = React.useState<{ start: boolean; end: boolean }>({ start: false, end: false });
  React.useEffect(() => { setFocusDay(value); }, [value]);

  const tileOf = (d: string): HTMLElement | null => (track.current ? track.current.querySelector(`[data-d="${d}"]`) : null);
  const pitch = (): number => { const t = track.current; const a = t && t.children[0] as HTMLElement | undefined; const b = t && t.children[1] as HTMLElement | undefined; return a && b ? b.offsetLeft - a.offsetLeft : 68; };
  const centre = (d: string, smooth: boolean): void => {
    const t: HTMLDivElement | null = track.current; const el: HTMLElement | null = tileOf(d);
    if (!t || !el) { return; }
    const left: number = el.offsetLeft - (t.clientWidth - el.offsetWidth) / 2;
    if (typeof t.scrollTo === 'function') { t.scrollTo({ left, behavior: smooth && !reduced ? 'smooth' : 'auto' }); } else { t.scrollLeft = left; }
  };
  // Open on the selected day; glide to it when it changes from outside (Today, the month grid, another control).
  const first: React.MutableRefObject<boolean> = React.useRef<boolean>(true);
  React.useLayoutEffect(() => { centre(value, !first.current); first.current = false; }, [value]);
  // Re-centre when the strip's own width changes: a page kept hidden mounts at width 0, and a window resize or a layout switch
  // (phone / mid / wide) leaves the old scroll position behind (1.17.17 on staging: the selected day 3000 px off screen).
  const current: React.MutableRefObject<string> = React.useRef<string>(value);
  current.current = value;
  React.useEffect(() => {
    const t: HTMLDivElement | null = track.current;
    if (!t || typeof ResizeObserver !== 'function') { return undefined; }
    let w: number = t.clientWidth;
    const ro: ResizeObserver = new ResizeObserver(() => { if (t.clientWidth !== w) { w = t.clientWidth; centre(current.current, false); } }); // the scroll event that follows updates the month label
    ro.observe(t);
    return () => ro.disconnect();
  }, []);

  const raf: React.MutableRefObject<number> = React.useRef<number>(0);
  const onScroll = (): void => {
    if (raf.current) { return; }
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const t: HTMLDivElement | null = track.current;
      if (!t) { return; }
      const kids: HTMLCollection = t.children;
      const mid: number = t.scrollLeft + t.clientWidth / 2;
      let best: HTMLElement | undefined;
      for (let i = 0; i < kids.length; i++) { const k = kids[i] as HTMLElement; if (!best || Math.abs(k.offsetLeft + k.offsetWidth / 2 - mid) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - mid)) { best = k; } }
      const d: string | null = best ? best.getAttribute('data-d') : null;
      if (d && d.slice(0, 7) !== viewMonth) { setViewMonth(d.slice(0, 7)); }
      const atEnd: boolean = t.scrollLeft + t.clientWidth >= t.scrollWidth - 2;
      setEdges({ start: t.scrollLeft <= 1, end: atEnd && ext >= horizon });
      // Rolling window: near the end, add the next four weeks.
      if (t.scrollLeft + t.clientWidth > t.scrollWidth - 4 * pitch() && ext < horizon) { setExtra(Math.min(horizon, ext + EXTEND)); }
    });
  };
  React.useEffect(() => () => { if (raf.current) { cancelAnimationFrame(raf.current); } }, []);

  // Mouse drag (touch and trackpads scroll natively). Snap is off while dragging and gliding, then back on.
  const drag = React.useRef({ id: -1, x0: 0, s0: 0, lastX: 0, lastT: 0, v: 0, moved: false });
  const suppress: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const glide: React.MutableRefObject<number> = React.useRef<number>(0);
  const stopGlide = (): void => { if (glide.current) { cancelAnimationFrame(glide.current); glide.current = 0; } };
  const onDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !track.current) { return; }
    stopGlide();
    drag.current = { id: e.pointerId, x0: e.clientX, s0: track.current.scrollLeft, lastX: e.clientX, lastT: performance.now(), v: 0, moved: false };
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current; const t: HTMLDivElement | null = track.current;
    if (d.id !== e.pointerId || !t) { return; }
    const dx: number = e.clientX - d.x0;
    if (!d.moved) { if (Math.abs(dx) < 5) { return; } d.moved = true; t.setAttribute('data-drag', '1'); try { t.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
    const now: number = performance.now();
    if (now > d.lastT) { d.v = 0.7 * d.v + 0.3 * ((d.lastX - e.clientX) / (now - d.lastT)); }
    d.lastX = e.clientX; d.lastT = now;
    t.scrollLeft = d.s0 - dx;
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current; const t: HTMLDivElement | null = track.current;
    if (d.id !== e.pointerId || !t) { return; }
    d.id = -1;
    if (!d.moved) { return; }
    suppress.current = true; window.setTimeout(() => { suppress.current = false; }, 0);
    try { t.releasePointerCapture(e.pointerId); } catch { /* released */ }
    let v: number = reduced || performance.now() - d.lastT > 80 ? 0 : d.v; // px per ms; a held pointer is not a fling
    let last: number = performance.now();
    const step = (now: number): void => {
      const dt: number = now - last; last = now;
      t.scrollLeft += v * dt; v *= Math.pow(0.995, dt);
      if (Math.abs(v) > 0.02) { glide.current = requestAnimationFrame(step); } else { glide.current = 0; t.removeAttribute('data-drag'); }
    };
    if (Math.abs(v) > 0.02) { glide.current = requestAnimationFrame(step); } else { t.removeAttribute('data-drag'); }
  };
  React.useEffect(() => () => stopGlide(), []);

  const pick = (d: string): void => { if (!off(d) && d <= maxDay) { if (d > days[days.length - 1]) { setExtra(Math.min(horizon, ext + EXTEND)); } setFocusDay(d); if (d !== value) { onChange(d); } } };
  const moveFocus = (to: string): void => {
    // Skip disabled days in the direction of travel; stop at the ends.
    const dir: number = to >= focusDay ? 1 : -1;
    let d: string = to;
    for (let k = 0; k < 400 && off(d); k++) { d = addDays(d, dir); }
    if (d < days[0] || d > maxDay || off(d)) { return; }
    pick(d);
    window.setTimeout(() => { const el: HTMLElement | null = tileOf(d); if (el) { el.focus({ preventScroll: true }); } centre(d, true); }, 0);
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const to: string | undefined = e.key === 'ArrowLeft' ? addDays(focusDay, -1) : e.key === 'ArrowRight' ? addDays(focusDay, 1)
      : e.key === 'PageUp' ? addDays(focusDay, -7) : e.key === 'PageDown' ? addDays(focusDay, 7) : e.key === 'Home' && today ? today : undefined;
    if (to === undefined) { return; }
    e.preventDefault();
    moveFocus(to);
  };
  const page = (dir: number): void => { const t: HTMLDivElement | null = track.current; if (t) { const by: number = dir * 7 * pitch(); if (typeof t.scrollBy === 'function') { t.scrollBy({ left: by, behavior: reduced ? 'auto' : 'smooth' }); } else { t.scrollLeft += by; } } };
  const todayOk: boolean = !!today && !off(today);

  return (
    <div className={ds.strip}>
      {!props.hideHead && <div className={ds.stripHead}>
        <MonthPopover value={value} viewMonth={viewMonth} today={today} markers={markers} isOff={d => off(d) || d < days[0] || d > maxDay} onPick={d => { pick(d); }} />
        <button type="button" className={ds.navBtn} aria-label="Previous week" disabled={edges.start} onClick={() => page(-1)}>‹</button>
        <button type="button" className={ds.navBtn} aria-label="Next week" disabled={edges.end} onClick={() => page(1)}>›</button>
        {props.showToday && today && <button type="button" className={ds.todayBtn} disabled={!todayOk} onClick={() => { if (todayOk) { pick(today); centre(today, true); } }}>Today</button>}
      </div>}
      <div ref={track} className={ds.track} role="listbox" aria-label={label} aria-orientation="horizontal" data-lenis-prevent=""
        onScroll={onScroll} onKeyDown={onKey} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {days.map(d => (
          <div key={d} data-d={d} role="option" tabIndex={d === focusDay ? 0 : -1} aria-selected={d === value} aria-disabled={off(d) || undefined}
            aria-label={longDay(d) + (describe ? describe(d) : '')}
            className={`${ds.cell} ${ds.tile} ${off(d) ? ds.off : ''} ${d === today ? ds.today : ''} ${(markers && markers(d)) || ''} ${d === value ? ds.sel : ''}`}
            onClick={() => { if (!suppress.current) { pick(d); } }}>
            {renderDay(d, d === value)}
          </div>
        ))}
      </div>
      <span className={ds.sr} aria-live="polite">{longDay(value)}</span>
    </div>
  );
}

/** The month label as a button that opens a month grid to jump to any day (arrows move by day and week; Escape and outside click close). */
function MonthPopover(props: { value: string; viewMonth: string; today?: string; markers?: (d: string) => string | undefined; isOff: (d: string) => boolean; onPick: (d: string) => void }): React.ReactElement {
  const { value } = props;
  const [open, setOpen] = React.useState<boolean>(false);
  const [vm, setVm] = React.useState<string>(value.slice(0, 7));
  const [focus, setFocus] = React.useState<string>(value);
  const wrap: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const btn: React.RefObject<HTMLButtonElement> = React.useRef<HTMLButtonElement>(null);
  const grab: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const close = (back: boolean): void => { setOpen(false); if (back && btn.current) { btn.current.focus(); } };
  React.useEffect(() => {
    if (!open) { return undefined; }
    const h = (e: PointerEvent): void => { if (wrap.current && !wrap.current.contains(e.target as Node)) { setOpen(false); } };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [open]);
  React.useEffect(() => {
    if (!open || !grab.current || !wrap.current) { return; }
    const el: HTMLElement | null = wrap.current.querySelector(`[data-mc="${focus}"]`);
    if (el) { el.focus(); }
  }, [open, focus, vm]);
  const first: string = `${vm}-01`;
  const lead: number = new Date(`${first}T12:00:00Z`).getUTCDay();
  const count: number = new Date(Date.UTC(+vm.slice(0, 4), +vm.slice(5, 7), 0)).getUTCDate();
  const cells: (string | undefined)[] = [];
  for (let i = 0; i < lead; i++) { cells.push(undefined); }
  for (let i = 1; i <= count; i++) { cells.push(`${vm}-${i < 10 ? '0' : ''}${i}`); }
  const tab: string = focus.slice(0, 7) === vm ? focus : first;
  const move = (to: string): void => { grab.current = true; setFocus(to); setVm(to.slice(0, 7)); };
  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const delta: number | undefined = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : e.key === 'ArrowDown' ? 7 : undefined;
    if (delta !== undefined) { e.preventDefault(); move(addDays(tab, delta)); } else if (e.key === 'Home') { e.preventDefault(); move(first); } else if (e.key === 'End') { e.preventDefault(); move(`${vm}-${count < 10 ? '0' : ''}${count}`); }
  };
  return (
    <div className={ds.monthWrap} ref={wrap} onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close(true); } }}>
      <button type="button" ref={btn} className={ds.monthBtn} aria-haspopup="dialog" aria-expanded={open} aria-label={`${monthOf(props.viewMonth)}, choose a date`}
        onClick={() => { if (open) { close(false); } else { setVm(value.slice(0, 7)); setFocus(value); grab.current = true; setOpen(true); } }}>{monthOf(props.viewMonth)}</button>
      {open && (
        <div className={ds.pop} data-lenis-prevent="" role="dialog" aria-label="Choose a date">
          <div className={ds.popHead}>
            <button type="button" className={ds.navBtn} aria-label="Previous month" onClick={() => { grab.current = false; setVm(shiftMonth(vm, -1)); }}>‹</button>
            <strong>{monthOf(vm)}</strong>
            <button type="button" className={ds.navBtn} aria-label="Next month" onClick={() => { grab.current = false; setVm(shiftMonth(vm, 1)); }}>›</button>
          </div>
          <div className={ds.grid} role="group" aria-label={monthOf(vm)} onKeyDown={onGridKey}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, i) => <span key={i} className={ds.dow} aria-hidden="true">{x}</span>)}
            {cells.map((c, i) => c === undefined ? <i key={`b${i}`} /> : (
              <button key={c} type="button" data-mc={c} tabIndex={c === tab ? 0 : -1} aria-pressed={c === value} aria-disabled={props.isOff(c)} aria-label={longDay(c)}
                className={`${ds.mcell} ${c === props.today ? ds.today : ''} ${(props.markers && props.markers(c)) || ''} ${c === value ? ds.sel : ''}`}
                onClick={() => { if (!props.isOff(c)) { props.onPick(c); close(true); } }}>{+c.slice(8)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
