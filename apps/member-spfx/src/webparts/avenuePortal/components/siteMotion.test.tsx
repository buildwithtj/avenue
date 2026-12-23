/** @jest-environment jsdom */
// Option A motion (developer, 9 Dec 2026, after potadot.com.my): one shared hook for every page, off under reduced motion, never
// leaves content hidden. ponytail: a hand-rolled IntersectionObserver stub, no observer library.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import s from './Site.module.scss';
import { Count, Words, parseFigure, revealOn, revealUnits, useSiteMotion } from './siteMotion';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir: string = cwd() + '/src/webparts/avenuePortal/components/';

type Cb = (es: { isIntersecting: boolean; target: Element }[]) => void;
let observers: { cb: Cb; els: Element[] }[] = [];
class IO { private o: { cb: Cb; els: Element[] }; constructor(cb: Cb) { this.o = { cb, els: [] }; observers.push(this.o); } observe(e: Element): void { this.o.els.push(e); } unobserve(e: Element): void { this.o.els = this.o.els.filter(x => x !== e); } disconnect(): void { this.o.els = []; } }
const fire = (): void => observers.forEach(o => o.cb(o.els.map(target => ({ isIntersecting: true, target }))));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { observers = []; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => {
  act(() => root.unmount()); host.remove(); jest.useRealTimers();
  delete (globalThis as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
  delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});
const withMotion = (reduced: boolean): void => {
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IO;
  (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: /reduce\)/.test(q) ? reduced : !reduced, media: q, addEventListener: () => undefined, removeEventListener: () => undefined });
};

function Page(props: { reduced: boolean }): React.ReactElement {
  const ref: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  useSiteMotion(ref, props.reduced, true, 'home');
  return (
    <div ref={ref}><main><div data-section="home">
      <section><h2>Upcoming Reservations</h2><ul><li>One</li><li>Two</li></ul><p>A line</p></section>
      <section data-rv-skip=""><p>The liquid</p></section>
      <ul role="listbox"><li>Locked wheel day</li></ul>
    </div></main></div>
  );
}

describe('Option A motion (developer, 9 Dec 2026)', () => {
  it('runs only with motion allowed and an IntersectionObserver (never in plain jsdom, never under reduced motion)', () => {
    expect(revealOn(false)).toBe(false); // jsdom: no observer
    (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IO;
    expect(revealOn(false)).toBe(true);
    expect(revealOn(true)).toBe(false);
  });
  it('headings and figures are plain text without motion, so tests and screen readers read the real words', async () => {
    await act(async () => { root.render(<h2><Words text="This Week" /> <Count text="19.5 h" /></h2>); });
    expect(host.querySelector('h2')!.innerHTML).toBe('This Week <span>19.5 h</span>');
  });
  it('with motion the heading splits into masked words whose text is the heading', async () => {
    withMotion(false);
    await act(async () => { root.render(<h2><Words text="Your Plan This Month" /></h2>); });
    expect(host.querySelectorAll(`.${s.rw}`).length).toBe(4);
    expect(host.querySelector('h2')!.textContent).toBe('Your Plan This Month');
  });
  it('a figure never shows a wrong value: the real value until its count starts, money never counts (20 Dec 2026 portal test)', async () => {
    withMotion(false);
    await act(async () => { root.render(<><p id="h"><Count text="19.5 h" /></p><p id="m"><Count text="$1,234.50" /></p></>); });
    expect(host.querySelector('#h')!.innerHTML).toBe('<span>19.5 h</span>'); // not "0.0 h" before it comes into view
    expect(host.querySelector('#m')!.innerHTML).toBe('<span>$1,234.50</span>'); // never "$0.00"
    expect(host.querySelector(`.${s.srOnly}`)).toBeNull();
    expect(parseFigure('12.5 h')).toEqual({ pre: '', n: 12.5, post: ' h', dec: 1, comma: false });
    expect(parseFigure('Not set')).toBeUndefined();
  });
  it('marks blocks pending, reveals them in order when they reach the line, then removes every mark (plays once)', async () => {
    withMotion(false);
    jest.useFakeTimers();
    const op = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    await act(async () => { root.render(<Page reduced={false} />); });
    await act(async () => { jest.advanceTimersByTime(60); });
    const h2 = host.querySelector('h2') as HTMLElement;
    const lis = Array.from(host.querySelectorAll('section:first-child li')) as HTMLElement[];
    expect([h2.getAttribute('data-rv'), lis.map(l => l.getAttribute('data-rv'))]).toEqual(['0', ['0', '0']]);
    expect(host.querySelector('section:first-child > ul')!.hasAttribute('data-rv')).toBe(false); // the rows carry the motion
    expect(host.querySelector('[data-rv-skip] p')!.hasAttribute('data-rv')).toBe(false);
    expect(host.querySelector('[role="listbox"] li')!.hasAttribute('data-rv')).toBe(false);
    await act(async () => { fire(); });
    expect(lis.map(l => l.getAttribute('data-rv'))).toEqual(['1', '1']);
    expect(lis[1].style.getPropertyValue('--rvi')).not.toBe('');
    await act(async () => { jest.advanceTimersByTime(2000); });
    expect(host.querySelectorAll('[data-rv]').length).toBe(0);
    expect(lis.every(l => l.hasAttribute('data-rvd'))).toBe(true);
    op.mockRestore();
  });
  it('under reduced motion nothing is ever marked or hidden', async () => {
    withMotion(true);
    jest.useFakeTimers();
    await act(async () => { root.render(<Page reduced />); });
    await act(async () => { jest.advanceTimersByTime(2000); });
    expect(host.querySelectorAll('[data-rv], [data-rvp]').length).toBe(0);
  });
  it('the hidden states live only under full motion and no-preference; timings 640 to 900ms, no overshoot', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    const lines: string[] = site.split('\n').filter(l => !/^\s*\/\//.test(l) && /\[data-rv(p)?='0'\]/.test(l));
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) { expect(l).toMatch(/^ {2}\.site\[data-motion='full'\] /); }
    expect(site.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .site[data-motion='full'] [data-rv='0']")).toBeGreaterThan(0);
    expect(site).toMatch(/^\$rv-ease: cubic-bezier\(\.16, 1, \.3, 1\);$/m); // ends at 1, never past it
    expect(site).toMatch(/\[data-rv='0'\] \{ opacity: 0; transform: translateY\(24px\) scale\(\.985\); \}/);
    expect(site).toMatch(/\[data-rvp='0'\] \{ clip-path: inset\(8% 8% 8% 8% round var\(--rvr, 12px\)\); \}/);
    expect(site).toMatch(/\[data-rvp='0'\] img \{ transform: scale\(1\.14\); \}/);
    expect(site).toMatch(/\[data-parallax\] img \{ transform: translate3d\(0, var\(--py, 0px\), 0\) scale\(1\.08\);/);
  });
  it('is wired once at the portal root for every page; no Lenis added by it', () => {
    const portal: string = fs.readFileSync(dir + 'AvenuePortal.tsx', 'utf8');
    expect(portal).toMatch(/useSiteMotion\(rootRef, reduced, size !== 'phone', /);
    expect(portal).not.toMatch(/useRevealFallback/);
    expect(fs.readFileSync(dir + 'siteMotion.tsx', 'utf8')).not.toMatch(/lenis|ScrollTrigger/i);
    const ref: string = fs.readFileSync(dir + 'RefUi.tsx', 'utf8');
    expect(ref.match(/<Words text=\{props\.title\} \/>/g)!.length).toBe(3); // page titles, section titles, the Home hero
  });
  it('revealUnits skips wrappers of headings or rows', () => {
    const d: HTMLElement = document.createElement('div');
    d.innerHTML = '<section><div class="h"><h2>T</h2></div><div class="c">x</div><ul><li>a</li></ul></section>';
    expect(revealUnits(d).map(e => e.className || e.tagName)).toEqual(['H2', 'c', 'LI']);
  });
});
