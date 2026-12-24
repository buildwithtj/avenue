/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { BookingProgress, HomeHero, QuickShortcuts } from './RefUi';
import { homeImage } from '../assets';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('Home hero (v11)', () => {
  it('puts the greeting, the title, the line under it and the actions over the one configured photo, eager, with alt text (3 Dec 2026)', () => {
    let booked = 0;
    act(() => { root.render(<HomeHero facility="Flavors" greeting="Good morning, Tech." title="Your Business. Your Workspace." lede="Hello"><button type="button" onClick={() => { booked += 1; }}>Make a Reservation</button></HomeHero>); });
    const img = host.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(homeImage);
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('alt')).toBe('The dining room at Flavors');
    expect(img.parentElement!.getAttribute('data-m')).toBe('fill'); // the Media slot reserves the box (1.17.17)
    expect(host.querySelector('h1')!.textContent).toBe('Your Business. Your Workspace.');
    expect(host.querySelector('[data-testid="home-greeting"]')!.textContent).toBe('Good morning, Tech.');
    act(() => { (host.querySelector('button') as HTMLButtonElement).click(); });
    expect(booked).toBe(1);
  });
  it('keeps a dark slot when the photo fails and keeps the text', () => {
    act(() => { root.render(<HomeHero facility="Flavors" title="Hi" />); });
    act(() => { (host.querySelector('img') as HTMLImageElement).dispatchEvent(new Event('error')); });
    expect(host.querySelector('img')).toBeNull();
    const slot = host.querySelector('[data-m="fill"]') as HTMLElement;
    expect([slot.getAttribute('data-state'), slot.getAttribute('data-tone')]).toEqual(['failed', 'dark']);
    expect(host.querySelector('h1')!.textContent).toBe('Hi');
  });
  it('shortcuts are buttons with labels and a badge; none renders nothing', () => {
    let hit = '';
    act(() => { root.render(<QuickShortcuts items={[{ key: 'd', label: 'Documents', icon: 'file-text', onClick: () => { hit = 'd'; }, badge: 2 }]} />); });
    expect(host.textContent).toContain('Documents');
    expect(host.querySelector('b')!.getAttribute('aria-label')).toBe('2 new');
    act(() => { (host.querySelector('button') as HTMLButtonElement).click(); });
    expect(hit).toBe('d');
    act(() => { root.render(<QuickShortcuts items={[]} />); });
    expect(host.querySelector('nav')).toBeNull();
  });
  it('booking progress marks the current step and shows one stopped step for a cancelled booking', () => {
    act(() => { root.render(<BookingProgress status="Approved" />); });
    expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('Approved');
    act(() => { root.render(<BookingProgress status="Approved" live />); });
    expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('In Progress');
    act(() => { root.render(<BookingProgress status="Approved" past />); });
    expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('Done');
    act(() => { root.render(<BookingProgress status="Cancelled" />); });
    expect(host.querySelectorAll('li').length).toBe(1);
    expect(host.textContent).toBe('Cancelled');
  });
});
