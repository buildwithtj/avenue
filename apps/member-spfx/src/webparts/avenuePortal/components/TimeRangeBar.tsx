import * as React from 'react';
import s from './Site.module.scss';
import { lengthLabel } from '../../../avenue/ui-helpers';

/**
 * Requested Time bar (developer, 15 Dec 2026; replaces the clock dial). Minutes of the day. Two independent handles: each snaps to
 * its own allowed values only (`startOpts` / `endOpts`, worked out by BookFlow with the other handle fixed) and simply stops at the
 * last allowed value; moving one never moves the other. Times outside `free` are drawn unavailable. Tapping an available stretch
 * outside the current one calls `onJump` (BookFlow moves the reservation there, as picking a start always has).
 */
export function TimeRangeBar(props: {
  min: number; max: number; start: number; end: number; step: number;
  startOpts: number[]; endOpts: number[]; free: { a: number; b: number }[];
  format: (m: number) => string; onStart: (m: number) => void; onEnd: (m: number) => void; onJump?: (m: number) => void;
  focus?: 'start' | 'end';
}): React.ReactElement {
  const { min, max, start, end, step, format } = props;
  const track = React.useRef<HTMLDivElement>(null);
  const handles = React.useRef<Record<'start' | 'end', HTMLSpanElement | null>>({ start: null, end: null });
  const held = React.useRef<'start' | 'end' | undefined>(undefined);
  const [drag, setDrag] = React.useState<'start' | 'end' | undefined>(undefined);
  const span: number = Math.max(1, max - min);
  const pct = (m: number): number => ((Math.max(min, Math.min(max, m)) - min) / span) * 100;
  // Never cross: a start is always before the end and an end always after the start, whatever the caller passes.
  const opts = (w: 'start' | 'end'): number[] => (w === 'start' ? props.startOpts.filter(m => m < end) : props.endOpts.filter(m => m > start));
  const nearest = (list: number[], m: number): number | undefined => list.reduce<number | undefined>((best, o) => (best === undefined || Math.abs(o - m) < Math.abs(best - m) ? o : best), undefined);
  const set = (w: 'start' | 'end', m: number | undefined): void => {
    if (m === undefined || m === (w === 'start' ? start : end)) { return; }
    if (w === 'start') { props.onStart(m); } else { props.onEnd(m); }
  };
  const fromX = (x: number): number => {
    const r: DOMRect | undefined = track.current ? track.current.getBoundingClientRect() : undefined;
    return r && r.width > 0 ? min + Math.max(0, Math.min(1, (x - r.left) / r.width)) * span : min;
  };

  // Opening from End focuses the End handle (after the Sheet has moved focus into itself).
  React.useEffect(() => {
    const t: number = window.setTimeout(() => { const h = handles.current[props.focus || 'start']; if (h) { h.focus(); } }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const down = (w: 'start' | 'end') => (e: React.PointerEvent<HTMLElement>): void => {
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    try { if (el.setPointerCapture) { el.setPointerCapture(e.pointerId); } } catch { /* synthetic pointer */ }
    el.focus();
    held.current = w; setDrag(w);
  };
  const move = (e: React.PointerEvent<HTMLElement>): void => { const w = held.current; if (w) { set(w, nearest(opts(w), fromX(e.clientX))); } };
  const up = (): void => { held.current = undefined; setDrag(undefined); };
  const trackDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    const m: number = fromX(e.clientX);
    const here = props.free.filter(k => m >= k.a && m <= k.b)[0];
    if (here && props.onJump && !(start >= here.a && start < here.b)) { props.onJump(m); }
  };
  const key = (w: 'start' | 'end') => (e: React.KeyboardEvent<HTMLElement>): void => {
    const cur: number = w === 'start' ? start : end;
    const list: number[] = opts(w);
    const k: string = e.key;
    const to: number | undefined = k === 'ArrowLeft' || k === 'ArrowDown' ? cur - step : k === 'ArrowRight' || k === 'ArrowUp' ? cur + step
      : k === 'Home' ? list[0] : k === 'End' ? list[list.length - 1] : undefined;
    if (to === undefined) { return; }
    e.preventDefault();
    if (list.indexOf(to) >= 0) { set(w, to); }
  };

  // Unavailable stretches: everything on the bar outside the free windows.
  const gaps: { a: number; b: number }[] = [];
  let at: number = min;
  props.free.slice().sort((x, y) => x.a - y.a).forEach(k => { if (k.a > at) { gaps.push({ a: at, b: Math.min(k.a, max) }); } at = Math.max(at, k.b); });
  if (at < max) { gaps.push({ a: at, b: max }); }

  const handle = (w: 'start' | 'end'): React.ReactElement => {
    const v: number = w === 'start' ? start : end;
    const list: number[] = opts(w);
    return (
      <span className={s.trbHandle} style={{ transform: `translateX(${pct(v)}%)` }} data-drag={drag === w ? '1' : undefined}>
        <span ref={el => { handles.current[w] = el; }} role="slider" tabIndex={0} data-handle={w}
          aria-label={w === 'start' ? 'Start time' : 'End time'} aria-valuemin={list.length ? Math.min(...list, v) : v} aria-valuemax={list.length ? Math.max(...list, v) : v}
          aria-valuenow={v} aria-valuetext={format(v)} className={s.trbThumb}
          onPointerDown={down(w)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key(w)}><i aria-hidden="true" /></span>
      </span>
    );
  };
  return (
    <div className={s.trb}>
      <dl className={s.trbRead}>
        <div><dt>Start Time</dt><dd data-testid="trb-start">{format(start)}</dd></div>
        <div><dt>End Time</dt><dd data-testid="trb-end">{format(end)}</dd></div>
      </dl>
      <div ref={track} className={s.trbTrack} onPointerDown={trackDown} data-dragging={drag ? '1' : undefined}>
        <span className={s.trbRail} aria-hidden="true" />
        {gaps.map(g => <span key={g.a} className={s.trbOff} data-off="" aria-hidden="true" style={{ left: `${pct(g.a)}%`, width: `${pct(g.b) - pct(g.a)}%` }} />)}
        <span className={s.trbFill} aria-hidden="true" style={{ transform: `translateX(${pct(start)}%) scaleX(${(pct(end) - pct(start)) / 100})` }} />
        {handle('start')}
        {handle('end')}
      </div>
      <div className={s.trbEnds} aria-hidden="true"><span>{format(min)}</span><span>{format(max)}</span></div>
      <p className={s.trbTotal} aria-live="polite" data-testid="trb-total">{`Total: ${lengthLabel(end - start)}`}</p>
    </div>
  );
}
