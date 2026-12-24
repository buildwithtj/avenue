/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import SectionChecklist from './SectionChecklist';
// Jest runs under Node; the project tsconfig has no Node types, so fs and cwd come through the global require (as in styleRules.test.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const click = async (el: unknown): Promise<void> => { await act(async () => { (el as HTMLElement).click(); }); };
const key = async (el: Element, k: string): Promise<void> => { await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

// One section, a critical Yes / No item and a Pass / Fail / N/A item with a reading (the client's wording style, test text).
const qs = [
  { id: 1, kind: 'EventArrival', order: 1, text: 'Part 1|1A Arrival|yn|c|Wash your hands before starting your shift.' },
  { id: 2, kind: 'EventArrival', order: 2, text: 'Part 1|1A Arrival|pf+°F|-|Cooler holds temperature.' }
] as never[];

describe('checklist answers: YES and NO tick boxes (developer, 8 Dec 2026, option B)', () => {
  it('one radiogroup per item with one radio per choice; a click checks one and clears the others; a critical No shows its consequence', async () => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<SectionChecklist kind="EventArrival" questions={qs} onSend={() => undefined} sending={false} canSend={true} />); });
    const items = Array.from(host.querySelectorAll('[data-item]'));
    const groups = items.map(it => it.querySelector('[role="radiogroup"]') as HTMLElement);
    expect(groups.map(g => g.getAttribute('aria-label'))).toEqual(['Answer for item 1', 'Answer for item 2']);
    expect(groups.map(g => Array.from(g.querySelectorAll('[role="radio"]')).map(r => r.getAttribute('aria-label')))).toEqual([['Yes', 'No'], ['Pass', 'Fail', 'N/A']]);
    expect(Array.from(host.querySelectorAll('[class*="tickHeads"]')).map(h => h.textContent)).toEqual(['YESNO', 'PassFailN/A']);   // heads where the choices change
    const radios = (g: Element): HTMLElement[] => Array.from(g.querySelectorAll('[role="radio"]'));
    expect(radios(groups[0]).map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    expect(radios(groups[0]).map(r => r.tabIndex)).toEqual([0, -1]);                         // nothing chosen: the first box takes Tab
    expect(groups[0].getAttribute('data-pop')).toBeNull();                                     // nothing pops on load

    await click(radios(groups[0])[0]);
    expect(radios(groups[0]).map(r => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(groups[0].getAttribute('data-pop')).toBe('1');
    await click(radios(groups[0])[1]);                                                       // critical NO: the other box clears, the consequence shows
    expect(radios(groups[0]).map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(host.textContent).toContain('Tell Flavors Culinary Hub | Hyattsville staff now. If a critical item cannot be corrected, do not proceed.');
    expect(items[0].querySelector('input[aria-label^="Notes"]')!.getAttribute('aria-invalid')).toBe('true');
    await click(radios(groups[0])[1]);                                                       // tapping the chosen box again keeps the answer
    expect(radios(groups[0])[1].getAttribute('aria-checked')).toBe('true');

    radios(groups[1])[0].focus();                                                            // arrows move focus, Enter / Space (a click) chooses
    await key(radios(groups[1])[0], 'ArrowRight');
    expect(document.activeElement).toBe(radios(groups[1])[1]);
    await key(radios(groups[1])[1], 'ArrowLeft'); await key(radios(groups[1])[0], 'ArrowLeft');
    expect(document.activeElement).toBe(radios(groups[1])[2]);
    expect(radios(groups[1]).map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    await click(radios(groups[1])[2]);
    expect(radios(groups[1]).map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
    expect((items[1].querySelector('input[aria-label^="Reading"]') as HTMLInputElement).disabled).toBe(true);   // N/A: no reading
    act(() => root.unmount()); host.remove();
  });

  it('style: 56px columns (48px on a phone), a 28px box radius 8, drawn marks, the pop on the enter curve, off under reduced motion; no own press rule', () => {
    const css: string = fs.readFileSync(cwd() + '/src/webparts/avenuePortal/components/ChecklistTable.module.scss', 'utf8');
    expect(css).toMatch(/\.tickCell \{[^}]*width: 56px; min-height: 56px;/);
    expect(css).toMatch(/@media \(max-width: 600px\) \{ \.tickCell, \.tickHeads > span \{ width: 48px; \} \}/);
    expect(css).toMatch(/\.tickBox \{[^}]*width: 28px; height: 28px;[^}]*border-radius: 8px; border: 2px solid #aab4b9;/);
    expect(css).toMatch(/\.tickBox path \{[^}]*transition: stroke-dashoffset 240ms cubic-bezier\(\.05, \.7, \.1, 1\) 40ms; @include still; \}/);
    expect(css).toMatch(/\.ticks\[data-pop='1'\] \.tickCell\[aria-checked='true'\] \.tickBox \{ animation: tickPop 280ms cubic-bezier\(\.05, \.7, \.1, 1\); @include still; \}/);
    expect(css).toMatch(/@keyframes tickPop \{ from \{ transform: scale\(\.6\); \} to \{ transform: scale\(1\); \} \}/);
    expect(css).toMatch(/\[aria-checked='true'\]\[data-v='Yes'\] \.tickBox \{ background: \$ok;/);
    expect(css).toMatch(/\[aria-checked='true'\]\[data-v='No'\] \.tickBox \{ background: \$bad;/);
    expect(css).not.toMatch(/\.tick[A-Za-z]*:active/);                                        // press is the global $tappable
  });
});
