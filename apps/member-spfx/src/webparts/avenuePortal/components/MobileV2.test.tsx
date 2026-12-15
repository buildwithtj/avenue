/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import MoreSheet from './MoreSheet';
import { RefIcon } from './RefUi';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('More sheet (phone)', () => {
  it('lists destinations with badges, nothing about the person, and navigates then closes', async () => {
    const went: string[] = []; let closed = 0;
    await act(async () => { root.render(<MoreSheet open onClose={() => { closed += 1; }} onNavigate={t => went.push(t)} isDemo badges={{ notices: 3 }} />); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
    const dlg = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dlg.getAttribute('aria-labelledby')).toBe('more-title');
    expect(dlg.textContent).toContain('Billing');
    expect(dlg.textContent).toContain('Policies and Help');
    expect(dlg.textContent).not.toContain('Sign out');
    expect(dlg.textContent).toContain('3 new'); // 7 Dec 2026: the count is words beside the name, not a badge
    const tile = Array.from(dlg.querySelectorAll('button')).find(b => /Billing/.test(b.textContent || '')) as HTMLButtonElement;
    await act(async () => { tile.click(); await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(closed).toBe(1);
    expect(went).toEqual(['billing']);
  });
  it('every More row keeps its icon, at all sizes (developer, 7 Dec 2026)', async () => {
    await act(async () => { root.render(<MoreSheet open onClose={() => undefined} onNavigate={() => undefined} isDemo badges={{}} />); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
    const box: HTMLDivElement = document.createElement('div'); const r2: Root = createRoot(box);
    await act(async () => { r2.render(<RefIcon name="circle-question-mark" size={22} />); });
    const fallback: string = box.innerHTML; // an unknown icon name draws this; a real row icon never does
    act(() => r2.unmount());
    const tiles: HTMLButtonElement[] = Array.from(document.querySelectorAll('[role="dialog"] li > button'));
    expect(tiles.length).toBeGreaterThanOrEqual(10);
    tiles.forEach(t => {
      const svg: SVGElement | null = t.querySelector('span[aria-hidden="true"] > svg');
      expect([t.textContent, !!svg && svg.querySelectorAll('path').length > 0 && svg.outerHTML !== fallback]).toEqual([t.textContent, true]);
    });
    // and no style hides the icon at any width
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const css: string = require('fs').readFileSync(require('process').cwd() + '/src/webparts/avenuePortal/components/Site.module.scss', 'utf8');
    css.split('\n').filter((l: string) => /\.moreIcon\b/.test(l)).forEach((l: string) => { expect(l).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity:\s*0[;\s}]|width:\s*0/); });
  });
  it('Escape closes it', async () => {
    let closed = 0;
    await act(async () => { root.render(<MoreSheet open onClose={() => { closed += 1; }} onNavigate={() => undefined} isDemo badges={{}} />); });
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(closed).toBe(1);
  });
});
