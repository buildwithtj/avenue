/** @jest-environment jsdom */
// 1.17.18: an image that is already decoded when the slot mounts (cached, eager first paint) shows at once; a new source resets.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { Media } from './Media';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); jest.restoreAllMocks(); });
const slot = (): HTMLElement => host.querySelector('[data-m]') as HTMLElement;

describe('Media slot', () => {
  it('an already-decoded picture is shown on mount (not left at loading / opacity 0)', () => {
    jest.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    jest.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1440);
    act(() => { root.render(<Media src="a.jpg" size="fill" eager />); });
    expect(slot().getAttribute('data-state')).toBe('ok');
  });
  it('a picture still loading waits for its load event; a new source starts again; an error keeps the box', () => {
    act(() => { root.render(<Media src="a.jpg" size="thumb" />); });
    expect(slot().getAttribute('data-state')).toBe('loading');
    act(() => { (host.querySelector('img') as HTMLImageElement).dispatchEvent(new Event('load')); });
    expect(slot().getAttribute('data-state')).toBe('ok');
    act(() => { root.render(<Media src="b.jpg" size="thumb" />); });
    expect(slot().getAttribute('data-state')).toBe('loading');
    act(() => { (host.querySelector('img') as HTMLImageElement).dispatchEvent(new Event('error')); });
    expect([slot().getAttribute('data-state'), host.querySelector('img')]).toEqual(['failed', null]);
  });
});
