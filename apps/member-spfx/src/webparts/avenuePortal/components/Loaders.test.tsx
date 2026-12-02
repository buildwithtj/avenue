/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { Skeleton, WaveLoader } from './Loaders';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('1.17.13 loaders', () => {
  it('wave: five bars; announces itself only when labelled', () => {
    act(() => { root.render(<><WaveLoader label="Loading plans" /><button type="button"><WaveLoader />Sending…</button></>); });
    const [labelled, inButton] = Array.from(host.querySelectorAll('[data-testid="wave"]'));
    expect(labelled.querySelectorAll('i').length).toBe(5);
    expect(labelled.getAttribute('role')).toBe('status');
    expect(labelled.getAttribute('aria-label')).toBe('Loading plans');
    expect(inButton.getAttribute('role')).toBeNull();
    expect(inButton.getAttribute('aria-hidden')).toBe('true');
    expect((host.querySelector('button') as HTMLButtonElement).textContent).toBe('Sending…');
  });

  it('skeleton: the wrapper is a busy status with a label; the blocks are hidden from screen readers', () => {
    act(() => { root.render(<Skeleton label="Loading your bookings" shape="rows" />); });
    const wrap = host.firstElementChild as HTMLElement;
    expect(wrap.getAttribute('role')).toBe('status');
    expect(wrap.getAttribute('aria-busy')).toBe('true');
    expect(wrap.getAttribute('aria-label')).toBe('Loading your bookings');
    expect(wrap.children.length).toBe(3);
    Array.from(wrap.children).forEach(c => expect(c.getAttribute('aria-hidden')).toBe('true'));
  });

  it('skeleton: a block keeps the height it was given; stats and tiles default to three', () => {
    act(() => { root.render(<><Skeleton label="a" height={260} /><Skeleton label="b" shape="stats" /><Skeleton label="c" shape="tiles" count={4} /></>); });
    const [block, stats, tiles] = Array.from(host.querySelectorAll('[role="status"]')) as HTMLElement[];
    expect((block.firstElementChild as HTMLElement).style.height).toBe('260px');
    expect(stats.children.length).toBe(3);
    expect(tiles.children.length).toBe(4);
  });
});
