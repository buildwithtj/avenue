import * as React from 'react';
import s from './Site.module.scss';
import r from './Ref.module.scss';
import { mediaStack } from './Media';
import { countUpValue, useReducedMotion } from './motion';

/**
 * Option A motion (developer, 9 Dec 2026: "use animation as in the website https://potadot.com.my/"), written once for every page.
 * The portal root runs useSiteMotion; pages need nothing except the shared <Words> (headings) and <Count> (key figures).
 *  - Blocks (section children, rows, articles) fade, rise 24px and settle from .985 as they pass 88% of the view, 60ms apart, once.
 *  - h1 / h2 rise word by word out of a mask (<Words>), photos open from an inset clip while the image settles from 1.14 to 1.
 *  - The Home hero photo drifts slower than the page (tablet and desktop; transform only). Key figures count up (<Count>).
 * Nothing is hidden unless this hook marked it (no JS, no IntersectionObserver or reduced motion: everything is simply there), and the
 * marks are removed when each reveal ends. A pending block still in view after 1.5s, or after a scroll settles, is shown anyway.
 * No smooth-scroll hijacking, no pinned scenes, no loops, no reverse on scroll back.
 */

/** True when the reveal can run: motion allowed and an IntersectionObserver to drive it (never in jsdom). */
export function revealOn(reduced: boolean): boolean {
  return !reduced && typeof window !== 'undefined' && typeof IntersectionObserver === 'function';
}

const UNIT: string = 'h1, h2, li, article, section > div, section > ul, section > ol, section > p, section > dl, section > form, section > table, [data-rv-unit]';
/** Never revealed: inner controls and anything that moves by itself (the locked pickers are listboxes; the liquid and Sent stack carry data-rv-skip). */
const SKIP: string = '[role="listbox"], [role="grid"], [role="radiogroup"], [role="tablist"], [role="menu"], [role="dialog"], [role="toolbar"], nav, [aria-hidden="true"], [data-rv-skip], [data-floatbar]';
const PHOTO: string = '[data-m="fill"], [data-m="card"], [data-m="thumb"]';
const LINE: number = 0.88;
const EASE_MS: number = 900;

const inView = (el: Element): boolean => { const b: DOMRect = el.getBoundingClientRect(); return b.bottom > 0 && b.top < window.innerHeight * LINE; };

/** The units on one page, in document order, that may reveal. */
export function revealUnits(page: Element): HTMLElement[] {
  return (Array.prototype.slice.call(page.querySelectorAll(UNIT)) as HTMLElement[]).filter(el => {
    if (el.hasAttribute('data-rvd') || el.hasAttribute('data-rv') || el.closest(SKIP)) { return false; }
    if (/^H[12]$/.test(el.tagName)) { return true; }
    // A wrapper of headings or rows does not move as a block: its heading and rows carry the motion (a clean stagger, no double fade).
    return !el.querySelector('h1, h2, li, article, [data-rv-skip], [data-floatbar]');
  });
}

export function useSiteMotion(rootRef: React.RefObject<HTMLElement>, reduced: boolean, parallax: boolean, key: unknown): void {
  React.useEffect(() => {
    const root: HTMLElement | null = rootRef.current;
    if (!root || !revealOn(reduced)) { return undefined; }
    const timers: number[] = [];
    // Entrance window: blocks already in view animate in on load and on a page change; after the first input, anything that appears
    // in view (a filter, a new row) is left alone, only blocks below the line wait for the scroll.
    let entrance: boolean = true;
    const endEntrance = (): void => { entrance = false; };
    timers.push(window.setTimeout(endEntrance, 4000));
    root.addEventListener('pointerdown', endEntrance, { passive: true });
    root.addEventListener('keydown', endEntrance);
    const done = (el: HTMLElement): void => {
      el.removeAttribute('data-rv'); el.removeAttribute('data-rvk'); el.removeAttribute('data-rvp'); el.style.removeProperty('--rvi'); el.style.removeProperty('--rvr');
      el.setAttribute('data-rvd', '');
    };
    // eslint-disable-next-line prefer-const
    let io: IntersectionObserver;
    const show = (els: HTMLElement[]): void => {
      els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).forEach((el, i) => {
        io.unobserve(el);
        el.style.setProperty('--rvi', String(Math.min(i, 10)));
        if (el.hasAttribute('data-rvp')) { el.setAttribute('data-rvp', '1'); } else { el.setAttribute('data-rv', '1'); }
        timers.push(window.setTimeout(() => done(el), Math.min(i, 10) * 60 + EASE_MS + 100));
      });
    };
    io = new IntersectionObserver(es => show(es.filter(e => e.isIntersecting).map(e => e.target as HTMLElement)), { rootMargin: `0px 0px -${Math.round((1 - LINE) * 100)}% 0px` });
    const page = (): HTMLElement[] => Array.prototype.slice.call(root.querySelectorAll('main [data-section]:not([hidden]), main > div:not([data-section]), footer')) as HTMLElement[];
    const mark = (el: HTMLElement, attr: 'data-rv' | 'data-rvp'): void => {
      if (!entrance && inView(el)) { el.setAttribute('data-rvd', ''); return; } // never hide what the member is looking at
      el.setAttribute(attr, '0');
      if (attr === 'data-rvp') { el.style.setProperty('--rvr', getComputedStyle(el).borderRadius || '0px'); }
      if (attr === 'data-rv' && el.querySelector(`.${s.rw}`)) { el.setAttribute('data-rvk', 'w'); }
      io.observe(el);
    };
    const pending = (): HTMLElement[] => Array.prototype.slice.call(root.querySelectorAll('[data-rv="0"], [data-rvp="0"]')) as HTMLElement[];
    const rescue = (): void => { const late: HTMLElement[] = pending().filter(inView); if (late.length) { show(late); } };
    const scan = (): void => {
      for (const p of page()) {
        for (const ph of Array.prototype.slice.call(p.querySelectorAll(PHOTO)) as HTMLElement[]) {
          const t: HTMLElement = (ph.parentElement && ph.parentElement.classList.contains(mediaStack) ? ph.parentElement : ph);
          if (!t.hasAttribute('data-rvp') && !t.hasAttribute('data-rvd') && !t.closest(SKIP) && t.offsetParent !== null) { mark(t, 'data-rvp'); }
        }
        for (const el of revealUnits(p)) { if (el.offsetParent !== null && !el.hasAttribute('data-rvp')) { mark(el, 'data-rv'); } }
      }
      timers.push(window.setTimeout(rescue, 1500));
    };
    let queued: number = 0;
    const later = (): void => { if (!queued) { queued = window.setTimeout(() => { queued = 0; scan(); }, 60); } };
    const mo: MutationObserver = new MutationObserver(later);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    timers.push(window.setTimeout(scan, 40));
    // Hero parallax and the scroll safety net: one passive capture listener (SharePoint scrolls an inner region, not the window).
    let raf: number = 0;
    let settle: number = 0;
    const hero = (): HTMLElement | null => (parallax ? root.querySelector<HTMLElement>(`main [data-section]:not([hidden]) .${r.hero} > [data-m]`) : null);
    const frame = (): void => {
      raf = 0;
      const h: HTMLElement | null = hero();
      if (!h) { return; }
      h.setAttribute('data-parallax', '');
      const b: DOMRect = (h.parentElement as HTMLElement).getBoundingClientRect();
      h.style.setProperty('--py', `${(Math.min(Math.max(-b.top, 0), b.height) * 0.22).toFixed(1)}px`);
    };
    const onScroll = (): void => {
      if (!raf) { raf = window.requestAnimationFrame(frame); }
      window.clearTimeout(settle); settle = window.setTimeout(rescue, 180);
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    timers.push(window.setTimeout(frame, 60));
    return () => {
      timers.forEach(t => window.clearTimeout(t)); window.clearTimeout(queued); window.clearTimeout(settle); if (raf) { window.cancelAnimationFrame(raf); }
      mo.disconnect(); io.disconnect();
      root.removeEventListener('pointerdown', endEntrance); root.removeEventListener('keydown', endEntrance);
      window.removeEventListener('scroll', onScroll, true);
      // Leave nothing hidden behind (a page change mid-reveal, reduced motion switched on).
      pending().forEach(done);
      root.querySelectorAll<HTMLElement>('[data-parallax]').forEach(h => { h.removeAttribute('data-parallax'); h.style.removeProperty('--py'); });
    };
  }, [rootRef, reduced, parallax, key]);
}

/** A heading's text as words that rise out of a mask. Plain text when the reveal cannot run (reduced motion, tests). */
export function Words(props: { text: string }): React.ReactElement {
  const reduced: boolean = useReducedMotion();
  if (!revealOn(reduced)) { return <>{props.text}</>; }
  const w: string[] = props.text.split(' ');
  return <>{w.map((x, i) => <React.Fragment key={i}>{i > 0 && ' '}<span className={s.rw}><span style={{ '--w': i } as React.CSSProperties}>{x}</span></span></React.Fragment>)}</>;
}

/** Splits "12.5 h", "$1,234.50" or "3" into the number and the text around it; undefined when there is no number. */
export function parseFigure(text: string): { pre: string; n: number; post: string; dec: number; comma: boolean } | undefined {
  const m: RegExpMatchArray | null = /^([^\d-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/.exec(text);
  if (!m || /[A-Za-z]/.test(m[1]) || /\d/.test(m[3])) { return undefined; } // "Dec 5, 2026" or "12:00 PM" are not figures
  const raw: string = m[2];
  return { pre: m[1], n: Number(raw.replace(/,/g, '')), post: m[3], dec: (raw.split('.')[1] || '').length, comma: raw.indexOf(',') >= 0 };
}
const fmt = (f: { n: number; dec: number; comma: boolean }, v: number): string =>
  f.comma ? v.toLocaleString('en-US', { minimumFractionDigits: f.dec, maximumFractionDigits: f.dec }) : v.toFixed(f.dec);

/**
 * A key figure that counts up to its value when it comes into view (tabular numerals come from the figure's own style). While it
 * counts, screen readers get only the final text; when it ends the text is exactly `text`. Plain text when the reveal cannot run,
 * for money, and until the count starts.
 */
export function Count(props: { text: string }): React.ReactElement {
  const reduced: boolean = useReducedMotion();
  const f = parseFigure(props.text);
  // 20 Dec 2026 (portal test: the plan counted up from $0.00): money never counts, and a figure shows its real value until its count
  // starts, so no wrong figure is ever on screen before the data or the reveal.
  const on: boolean = revealOn(reduced) && !!f && f.n !== 0 && f.pre.indexOf('$') < 0;
  const [v, setV] = React.useState<number | undefined>(undefined);
  const el: React.RefObject<HTMLSpanElement> = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (!on || !f || !el.current) { setV(undefined); return undefined; }
    let raf: number = 0;
    let t0: number | undefined;
    let ran: boolean = false;
    const run = (): void => {
      if (ran) { return; }
      ran = true;
      const tick = (now: number): void => {
        if (t0 === undefined) { t0 = now; }
        const t: number = (now - t0) / 800;
        if (t >= 1) { setV(undefined); return; }
        setV(countUpValue(0, f.n, t)); raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    };
    const io: IntersectionObserver = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); run(); } }, { rootMargin: `0px 0px -${Math.round((1 - LINE) * 100)}% 0px` });
    io.observe(el.current);
    const safety: number = window.setTimeout(() => { if (el.current && inView(el.current)) { io.disconnect(); run(); } }, 1500); // the observer never left a 0 on screen
    return () => { io.disconnect(); window.clearTimeout(safety); window.cancelAnimationFrame(raf); };
  }, [props.text, on]);
  if (!f || v === undefined) { return <span ref={el}>{props.text}</span>; }
  return <span ref={el}><span aria-hidden="true">{`${f.pre}${fmt(f, v)}${f.post}`}</span><span className={s.srOnly}>{props.text}</span></span>;
}
