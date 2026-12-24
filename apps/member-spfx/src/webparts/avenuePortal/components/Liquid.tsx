import * as React from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { motionAllowed } from './gsapMotion';
import s from './Site.module.scss';
import type { IFacility } from '../../../avenue/contracts';
import { bookingPhase, endsInText } from '../../../avenue/windows';
import { CLIENT_NAME } from '../../../avenue/copy';

// In-kitchen countdown (option C "Liquid level") and Reservation Sent (option 3 "Exploded card" with the liquid), developer 8-9 Dec 2026.
// Reference: docs/proposals/member-ui-next/v5/in-kitchen.html. One ticker loop per liquid surface writes transforms and opacity only;
// it stops off screen (IntersectionObserver) and in a hidden tab. With reduced motion there is no loop: a static level and no waves.

const MIN: number = 60000;
/** Developer, 8 Dec 2026: the level turns red in the last 5 minutes of the clean-up window. */
const LAST_MS: number = 5 * MIN;
/** A thin film stays at 0, so the empty card still reads as a vessel. */
const FILM: number = 0.035;

export type LiquidTone = 'run' | 'clean' | 'last' | 'gold';
const TONES: LiquidTone[] = ['run', 'clean', 'last', 'gold'];
// Wave fills per tone (front, middle, back; lighter further back). 9 Dec 2026 (developer): the 6 Dec palette (ink, warn, bad, gold). The body gradients are in Site.module.scss (.lqBody).
const FILLS: string[][] = [
  ['#1a7083', '#8a5a00', '#b3261e', '#d8b25c'],
  ['#1c7488', '#9a5b00', '#b04646', '#e6c77a'],
  ['#3f7482', '#b7791f', '#c46a6a', '#ebd9a8']
];

/** A periodic wave: two periods across the 800-unit tile, so moving it by half its width wraps without a seam. */
function wavePath(amp: number, crests: number, harm: number, ph: number, closed: boolean): string {
  let d: string = '';
  for (let j: number = 0; j <= 96; j++) {
    const x: number = j / 96 * 800;
    const a: number = x / 400 * Math.PI * 2;
    const y: number = 20 + amp * Math.sin(a * crests + ph) + harm * Math.sin(a * crests * 3 + ph * 2);
    d += `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(2)}`;
  }
  return closed ? `${d}L800 40L0 40Z` : d;
}
const PATHS: { fill: string; line: string }[] = [[4, 1, 1.2, 0], [5, 2, 0.8, 1.7], [5.5, 1, 1.6, 3.1]]
  .map(p => ({ fill: wavePath(p[0], p[1], p[2], p[3], true), line: wavePath(p[0], p[1], p[2], p[3], false) }));

/** Reduced motion: the OS setting or the portal's data-motion="reduce" above `el`. */
function useStill(ref: React.RefObject<HTMLElement>): boolean {
  const [still, setStill] = React.useState<boolean>(() => !motionAllowed());
  React.useLayoutEffect(() => {
    if (!still && ref.current && ref.current.closest('[data-motion="reduce"]')) { setStill(true); }
  }, []);
  return still;
}

interface ILiquidProps {
  /** Share of the vessel, 0 to 1. A function is read every frame (the countdown follows the clock). */
  level: number | (() => number);
  tone: LiquidTone;
  still: boolean;
  /** Every frame: time in seconds and the slosh envelope, so floating layers ride the surface (one loop for both). */
  onFrame?: (t: number, env: number) => void;
}

/** The liquid: three parallax waves, a meniscus line, a depth gradient, caustics and a few bubbles. Decorative (aria-hidden). */
export function Liquid(props: ILiquidProps): React.ReactElement {
  const host: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const lvl: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const live: React.MutableRefObject<ILiquidProps> = React.useRef<ILiquidProps>(props);
  live.current = props;
  const slosh: React.MutableRefObject<{ at: number; a: number }> = React.useRef<{ at: number; a: number }>({ at: -1e9, a: 0 });
  const read = (): number => { const v: number | (() => number) = live.current.level; return Math.max(FILM, Math.min(1, typeof v === 'function' ? v() : v)); };

  // A state change sloshes the surface once (a damped tilt, a bob and taller waves, settled in about 1.5 s).
  const firstTone: React.MutableRefObject<boolean> = React.useRef<boolean>(true);
  React.useEffect(() => {
    if (firstTone.current) { firstTone.current = false; return; }
    slosh.current = { at: performance.now(), a: Math.max(slosh.current.a * Math.exp(-(performance.now() - slosh.current.at) / 750), 0.55) };
  }, [props.tone]);

  React.useEffect(() => {
    const el: HTMLDivElement | null = host.current;
    const L: HTMLDivElement | null = lvl.current;
    if (props.still || !el || !L) { return undefined; }
    const waves: HTMLElement[] = [0, 1, 2].map(k => el.querySelector(`[data-w="${k}"]`) as HTMLElement);
    const caus: HTMLElement[] = Array.from(el.querySelectorAll<HTMLElement>('[data-c]'));
    const bubs: { e: HTMLElement; on: boolean; x: number; y: number; y0: number; vy: number; r: number; ph: number }[] =
      Array.from(el.querySelectorAll<HTMLElement>('[data-b]')).map(e => ({ e, on: false, x: 0, y: 0, y0: 0, vy: 0, r: 1, ph: 0 }));
    let W: number = el.clientWidth || 1;
    let H: number = el.clientHeight || 1;
    const ro: ResizeObserver | undefined = typeof ResizeObserver === 'function'
      ? new ResizeObserver(es => { W = es[0].contentRect.width || 1; H = es[0].contentRect.height || 1; }) : undefined;
    if (ro) { ro.observe(el); }
    let lf: number = 0; let lv: number = 0; let last: number = 0; let nextBub: number = 0;
    const frame = (): void => {
      const now: number = performance.now();
      const rdt: number = last ? (now - last) / 1000 : 0;
      const dt: number = Math.min(0.05, rdt);
      last = now;
      const t: number = now / 1000;
      // Level: an exact critically damped spring towards the target (no overshoot, stable for any frame gap).
      const target: number = read();
      const gap: number = target - lf;
      if (Math.abs(gap) > 0.06 && Math.abs(lv) < 0.02 && now - slosh.current.at > 900) { slosh.current = { at: now, a: Math.min(1, Math.abs(gap) * 3) }; }
      const w: number = 6; const h: number = Math.min(2, rdt); const ex: number = Math.exp(-w * h); const q: number = lv + w * -gap;
      lf = target + (-gap + q * h) * ex; lv = (lv - w * q * h) * ex;
      const sec: number = (now - slosh.current.at) / 1000;
      let env: number = sec >= 0 ? slosh.current.a * Math.exp(-sec / 0.75) : 0;
      if (env < 0.002) { env = 0; }
      const tilt: number = 1.9 * env * Math.sin(sec * 6);
      const bob: number = 3 * env * Math.sin(sec * 6 + 1.2);
      L.style.transform = `translate3d(0,${((1 - lf) * 100).toFixed(3)}%,0) translateY(${bob.toFixed(2)}px) rotate(${tilt.toFixed(3)}deg)`;
      // Waves: moved in % of the 200%-wide tile and wrapped every half width; different speeds and directions give depth.
      const sp: number[] = [2.1, 1.35, 0.8]; const dir: number[] = [1, -1, 1]; const gain: number[] = [1, 1.25, 1.5];
      for (let k: number = 0; k < 3; k++) {
        const p: number = (t * sp[k] + k * 17) % 50;
        const sy: number = 1 + env * 1.3 * gain[k] + 0.08 * Math.sin(t * (0.7 + k * 0.23) + k);
        waves[k].style.transform = `translate3d(${(dir[k] > 0 ? -p : p - 50).toFixed(3)}%,0,0) scaleY(${sy.toFixed(3)})`;
      }
      if (caus.length === 2) {
        caus[0].style.transform = `translate3d(${(-(t * 9 % 240)).toFixed(2)}px,${(-(t * 4 % 180)).toFixed(2)}px,0)`;
        caus[1].style.transform = `translate3d(${(-(180 - t * 6 % 180)).toFixed(2)}px,${(-(t * 7 % 140)).toFixed(2)}px,0)`;
      }
      // Bubbles: sparse, slow, fading before the surface; coordinates are inside the level layer (its top is the surface).
      const bottom: number = lf * H;
      if (now > nextBub && bottom > 72) {
        const b = bubs.filter(x => !x.on)[0];
        if (b) { b.on = true; b.y0 = b.y = bottom - 8; b.vy = 16 + Math.random() * 18; b.r = 0.5 + Math.random() * 0.7; b.x = W * (0.25 + Math.random() * 0.6); b.ph = Math.random() * 6.28; }
        nextBub = now + 1400 + Math.random() * 2600;
      }
      bubs.forEach(b => {
        if (!b.on) { return; }
        b.y -= b.vy * dt;
        if (b.y < 22) { b.on = false; b.e.style.opacity = '0'; return; }
        b.e.style.opacity = (Math.min(1, (b.y0 - b.y) / 24) * Math.min(1, (b.y - 22) / 36) * 0.9).toFixed(3);
        b.e.style.transform = `translate3d(${(b.x + Math.sin(t * 2.2 + b.ph) * 3).toFixed(2)}px,${b.y.toFixed(2)}px,0) scale(${b.r.toFixed(2)})`;
      });
      if (live.current.onFrame) { live.current.onFrame(t, env); }
    };
    let seen: boolean = true; let on: boolean = false;
    const sync = (): void => {
      const want: boolean = seen && !document.hidden;
      if (want && !on) { last = 0; gsap.ticker.add(frame); on = true; } else if (!want && on) { gsap.ticker.remove(frame); on = false; }
    };
    const io: IntersectionObserver | undefined = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; sync(); }) : undefined;
    if (io) { io.observe(el); }
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => { gsap.ticker.remove(frame); if (io) { io.disconnect(); } if (ro) { ro.disconnect(); } document.removeEventListener('visibilitychange', sync); };
  }, [props.still]);

  const wave = (k: number): React.ReactElement => (
    <svg data-w={k} className={s.lqW} viewBox="0 0 800 40" preserveAspectRatio="none">
      {TONES.map((t, n) => <g key={t} data-t={t}><path fill={FILLS[k][n]} d={PATHS[k].fill} />{k === 0 && <path className={s.lqMen} d={PATHS[0].line} />}</g>)}
    </svg>
  );
  return (
    <div ref={host} className={s.lq} data-tone={props.tone} data-still={props.still ? '' : undefined} aria-hidden="true">
      <div ref={lvl} className={s.lqLvl} style={props.still ? { transform: `translate3d(0,${((1 - read()) * 100).toFixed(2)}%,0)` } : undefined}>
        {wave(2)}{wave(1)}
        <div className={s.lqBody}>{TONES.map(t => <i key={t} data-t={t} />)}</div>
        {wave(0)}
        <div className={s.lqCaus}><i data-c="" /><i data-c="" /></div>
        <div className={s.lqBub}>{[0, 1, 2, 3, 4].map(n => <i key={n} data-b="" />)}</div>
      </div>
    </div>
  );
}

/** The figure: each digit a strip of 0-9 moved by transform (an odometer); units small. "2 h 10 min", "0 min". */
function Figure(props: { text: string }): React.ReactElement {
  const toks: string[] = props.text.match(/\d|\D+/g) || [];
  return (
    <span className={s.lqBig} aria-hidden="true">
      {toks.map((t, i) => /\d/.test(t)
        ? <span key={`d${toks.length - i}`} className={s.lqDg}><span className={s.lqStrip} style={{ transform: `translateY(${-Number(t) * 10}%)` }}>{'0123456789'.split('').map(c => <span key={c}>{c}</span>)}</span></span>
        : <span key={`u${i}`} className={s.lqU}>{t}</span>)}
    </span>
  );
}

export interface IKitchenCountdownProps {
  reservation: { startUtc: string; endUtc: string };
  facility: IFacility;
  /** "Today, 9:00 AM – 1:00 PM" and the equipment line. */
  when: string;
  equipment?: string;
  /** "Check-In sent at 10:50 AM" and its record word ("Recorded", or "Sent" while the flow has not answered). */
  sent: string;
  recorded: boolean;
  /** CHK-06: offered in the clean-up window only. `waiting`: the member already asked. */
  extend?: { waiting: boolean; onExtend: () => void };
  onCheckOut: () => void;
}

/** In Progress (developer, 8 Dec 2026, option C): the share of the reservation left as a liquid level. */
export function KitchenCountdown(props: IKitchenCountdownProps): React.ReactElement {
  const card: React.RefObject<HTMLElement> = React.useRef<HTMLElement>(null);
  const still: boolean = useStill(card);
  const [now, setNow] = React.useState<number>(Date.now());
  React.useEffect(() => { const id: number = window.setInterval(() => setNow(Date.now()), 10000); return () => window.clearInterval(id); }, []);
  const r = props.reservation;
  const end: number = Date.parse(r.endUtc);
  const total: number = Math.max(MIN, end - Date.parse(r.startUtc));
  const rem: number = end - now;
  // The clean-up window is the facility's checkoutAlertMinutes (bookingPhase 'ending-soon'); without the setting there is none.
  const phase: 'run' | 'clean' | 'last' | 'end' = rem <= 0 ? 'end' : bookingPhase(r, props.facility, now) === 'ending-soon' ? (rem <= LAST_MS ? 'last' : 'clean') : 'run';
  const left: string = endsInText(r, now);
  const figure: string = left ? left.replace(/^ends in /, '') : '0 min';
  const word: string = phase === 'run' ? 'In Progress' : 'Time to clean up';
  // Reduced motion: the level moves once a minute with the figure.
  const level: number | (() => number) = still ? Math.ceil(Math.max(0, rem) / MIN) * MIN / total : () => Math.max(0, end - Date.now()) / total;
  return (
    <section ref={card} className={s.lqCard} data-rv-skip="" data-phase={phase} aria-label="Today's Reservation" data-testid="kitchen-countdown">
      <Liquid level={level} tone={phase === 'run' ? 'run' : phase === 'clean' ? 'clean' : 'last'} still={still} />
      <div className={s.lqIn}>
        <div className={s.lqTop}>
          <div><p className={s.lqWhen}>{props.when}</p>{props.equipment && <p className={s.lqEq}>{props.equipment}</p>}</div>
          <p className={s.lqSent}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M8.5 12.2l2.4 2.4 4.6-5" /></svg>
            <span>{props.sent}</span> <b>{props.recorded ? 'Recorded' : 'Sent'}</b>
          </p>
        </div>
        <div className={s.lqHero}>
          <div aria-live="off">
            <p className={s.lqLab}>Ends in</p>
            <Figure text={figure} />
            <span className={s.srOnly}>{figure}</span>
          </div>
          <p className={s.lqWord}>{word}</p>
        </div>
        <div className={s.lqFoot}>
          {props.extend && phase !== 'run' && phase !== 'end' && (props.extend.waiting
            ? <p className={s.lqMq} role="status">You asked for more time. {CLIENT_NAME} will reply in My Reservations.</p>
            : <div className={s.lqMore}>
                <span className={s.lqMq}>Need more time?</span>
                <button type="button" className={s.btn} aria-label="Extend. Ask Flavors Culinary Hub | Hyattsville to extend instead of leaving." title="Ask Flavors Culinary Hub | Hyattsville to extend instead of leaving." onClick={props.extend.onExtend}>Extend</button>
              </div>)}
          <button type="button" className={`${s.btn} ${phase === 'end' ? s.btnCitrus : ''} ${s.lqCo}`} onClick={props.onCheckOut}>Check-Out</button>
        </div>
      </div>
    </section>
  );
}

/** 'settled' (9 Dec 2026): Flavors has not answered and BookFlow stopped asking; the card rests, neutral, with no mark. */
export type SentKind = 'float' | 'approved' | 'declined' | 'settled';
const ZS: number[] = [0, 40, 80, 120];
const POSE: gsap.TweenVars = { rotationX: 38, rotationZ: -16, scale: 0.82, y: 34 };

/**
 * Reservation Sent (developer, 9 Dec 2026: option 3 "with liquid effect"). The base card is a vessel; Resource, Date & Time and the
 * mark arrive from depth and float apart while teal liquid rises inside and the layers ride its surface (Checking and Waiting).
 * Approved: the layers press into one flat card, the liquid settles and warms to gold, a gold edge and shine pass, a tick draws.
 * Declined: the liquid drains, the card greys and a cross draws. Settled (no answer yet): the layers press flat as on Approved but stay
 * teal, no gold and no mark, and the liquid comes to rest. Pointer tilt on a desktop. Reduced motion: a static stack and level.
 */
export function SentStack(props: { kind: SentKind; resource: string; when: string }): React.ReactElement {
  const root: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const still: boolean = useStill(root);
  const k: SentKind = props.kind;
  const float: React.MutableRefObject<number> = React.useRef<number>(k === 'float' ? 1 : 0);
  const bobs: React.MutableRefObject<HTMLElement[]> = React.useRef<HTMLElement[]>([]);
  const q = (sel: string): HTMLElement[] => root.current ? Array.from(root.current.querySelectorAll<HTMLElement>(sel)) : [];
  // Settled: once the press has finished (about 1.6 s), the liquid stops moving (its loop ends; the level stays where it is).
  const [rest, setRest] = React.useState<boolean>(false);
  React.useEffect(() => {
    if (k !== 'settled') { setRest(false); return undefined; }
    const id: number = window.setTimeout(() => setRest(true), 1600);
    return () => window.clearTimeout(id);
  }, [k]);

  // Arrival: the layers drop in from depth one after another and settle apart (about 1 s, the hero exception).
  useGSAP(() => {
    if (still) { return; }
    bobs.current = q('[data-bob]');
    const layers: HTMLElement[] = q('[data-layer]');
    const tl: gsap.core.Timeline = gsap.timeline();
    gsap.set(q('[data-xc]'), POSE);
    gsap.set(q('[data-sh]'), { opacity: 0, scale: 0.6, y: 10 });
    layers.forEach((l, n) => {
      gsap.set(l, { z: 520 + n * 60, opacity: 0 });
      tl.to(l, { z: ZS[n], duration: 0.72, ease: 'power3.out' }, 0.26 + n * 0.09).to(l, { opacity: 1, duration: 0.28, ease: 'expo.out' }, 0.26 + n * 0.09);
    });
    tl.fromTo(q('[data-xc]'), { rotationZ: -48 }, { rotationZ: -16, duration: 0.9, ease: 'power3.out' }, 0.26)
      .to(q('[data-sh]'), { opacity: 0.5, scale: 0.82, duration: 0.7, ease: 'expo.out' }, 0.5);
    // Pointer tilt, pointer devices only (not device sensors).
    const tilt: HTMLElement | undefined = q('[data-tilt]')[0];
    const box: HTMLElement | null = root.current;
    if (!tilt || !box || !window.matchMedia('(hover: hover)').matches) { return; }
    const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.5, ease: 'power3' });
    const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.5, ease: 'power3' });
    const move = (e: PointerEvent): void => { const b: DOMRect = box.getBoundingClientRect(); ry(((e.clientX - b.left) / b.width - 0.5) * 14); rx(-((e.clientY - b.top) / b.height - 0.5) * 10); };
    const leave = (): void => { rx(0); ry(0); };
    box.addEventListener('pointermove', move); box.addEventListener('pointerleave', leave);
    return () => { box.removeEventListener('pointermove', move); box.removeEventListener('pointerleave', leave); };
  }, { scope: root, dependencies: [] });

  // The answer: the layers press down into one flat card (850 ms), then gold and a tick, or grey and a cross.
  useGSAP(() => {
    if (still || k === 'float') { return; }
    const tl: gsap.core.Timeline = gsap.timeline({ delay: 0.2 });
    tl.to(q('[data-xc]'), { rotationX: 0, rotationZ: 0, scale: 1, y: 0, duration: 0.85, ease: 'power3.inOut' }, 0)
      .to(q('[data-layer]'), { z: 0, duration: 0.85, ease: 'power3.inOut' }, 0)
      .to(q('[data-ol]'), { opacity: 0, duration: 0.5, ease: 'power2.in' }, 0.35)
      .to(q('[data-sh]'), { opacity: 0.4, scale: 1, y: 0, duration: 0.85, ease: 'power3.inOut' }, 0);
    if (k === 'approved') {
      tl.to(q('[data-gold]'), { opacity: 1, duration: 0.5, ease: 'expo.out' }, 0.75)
        .fromTo(q('[data-shine]'), { xPercent: -120 }, { xPercent: 260, duration: 0.9, ease: 'power2.inOut' }, 0.8)
        .to(q('[data-mark="t"]'), { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, 0.85);
    } else if (k === 'declined') {
      tl.to(q('[data-wash]'), { opacity: 1, duration: 0.5, ease: 'expo.out' }, 0.75)
        .to(q('[data-mark="x"]'), { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, 0.85);
    }
  }, { scope: root, dependencies: [k] });

  // The layers ride the liquid while Checking and Waiting, and come to rest as they press down; written from the liquid's loop.
  const onFrame = React.useCallback((t: number, env: number): void => {
    const want: number = k === 'float' ? 1 : 0;
    float.current += (want - float.current) * 0.08;
    const a: number = float.current;
    bobs.current.forEach((el, n) => {
      const y: number = a * (n === 0 ? 0 : (2.5 + n) * Math.sin(t * 1.4 + n * 0.7)) + (n === 0 ? 0 : 3 * env * Math.sin(t * 6));
      const z: number = a * (n === 0 ? 0 : n * 6 * Math.sin(t * 1.1 + n * 0.5));
      el.style.transform = `translate3d(0,${y.toFixed(2)}px,${z.toFixed(2)}px)`;
    });
  }, [k]);

  const level: number = k === 'declined' ? 0 : k === 'float' ? 0.55 : 0.42;
  return (
    <div ref={root} className={s.xs} data-rv-skip="" data-kind={k} data-still={still ? '' : undefined} data-testid="sent-stack" aria-hidden="true">
      <div className={s.xsFly}>
        <div className={s.xsSh} data-sh="" />
        <div className={s.xsTilt} data-tilt="">
          <div className={s.xsC} data-xc="">
            <div className={`${s.xsL} ${s.xsBase}`} data-layer=""><div className={s.xsBob} data-bob="">
              <Liquid level={level} tone={k === 'approved' ? 'gold' : 'run'} still={still || rest} onFrame={onFrame} />
              <div className={s.xsGold} data-gold="" /><div className={s.xsWash} data-wash="" /><div className={s.xsShine} data-shine="" />
            </div></div>
            <div className={s.xsL} data-layer=""><div className={s.xsBob} data-bob="">
              <div className={s.xsOl} data-ol="" /><dl className={`${s.xsBody} ${s.xsEnd}`}><div><dt>Date &amp; Time</dt><dd>{props.when}</dd></div></dl>
            </div></div>
            <div className={s.xsL} data-layer=""><div className={s.xsBob} data-bob="">
              <div className={s.xsOl} data-ol="" /><dl className={s.xsBody}><div><dt>Resource</dt><dd className={s.xsRs}>{props.resource}</dd></div></dl>
            </div></div>
            <div className={s.xsL} data-layer=""><div className={s.xsBob} data-bob="">
              <div className={s.xsOl} data-ol="" />
              <svg className={s.xsMark} viewBox="0 0 40 40"><path data-mark="t" pathLength={1} d="M11 20.5l6 6L29.5 14" /><path data-mark="x" pathLength={1} d="M13 13l14 14M27 13L13 27" /></svg>
            </div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
