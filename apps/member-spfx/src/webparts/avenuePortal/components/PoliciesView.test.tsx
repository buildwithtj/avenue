/** @jest-environment jsdom */
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import PoliciesView, { POLICY_SECTIONS } from './PoliciesView';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const facility = { facilityId: 'f1', title: 'Flavors', timeZone: 'America/New_York', earlyEntryMinutes: 30, cleanupMinutes: 30, minPrepTables: 2 };
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('Policies and help', () => {
  it('has one section per footer link and keeps the policy sentences', async () => {
    const went: string[] = [];
    await act(async () => { root.render(<PoliciesView source={{ listPlans: async () => [] } as never} facility={facility as never} onNavigate={t => went.push(t)} />); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    POLICY_SECTIONS.forEach(x => expect(host.querySelector(`#policy-${x.id}`)).not.toBeNull());
    const text: string = host.textContent || '';
    expect(text).toMatch(/30 minutes before/);
    expect(text).toMatch(/3% is added/);
    expect(text).toContain('Your plan is collected once a month on your collection day.');
    expect(text).toContain('Additional hours over your plan are charged at your plan’s additional-hour rate and appear on your monthly invoice.');
    await act(async () => { (Array.from(host.querySelectorAll('button')).find(b => /Message Flavors/.test(b.textContent || '')) as HTMLButtonElement).click(); });
    expect(went).toEqual(['support']);
  });
  it('9 Dec 2026: rows, not bullets; no plans table; no buttons that repeat the navigation', async () => {
    await act(async () => { root.render(<PoliciesView source={{ listPlans: async () => [] } as never} facility={facility as never} onNavigate={() => undefined} />); });
    expect(host.querySelectorAll('ul, li, table:not([aria-label="Storage rates"])').length).toBe(0);
    const labels: string[] = Array.from(host.querySelectorAll('button')).map(b => b.textContent || '');
    ['Make a Reservation', 'See My Plan', 'Open My Documents'].forEach(l => expect(labels).not.toContain(l));
  });
  it('9 Dec 2026: on phone and tablet the section links are one row that scrolls sideways (snap, faded edge, no scrollbar)', () => {
    const css: string = (require('fs') as { readFileSync(p: string, e: string): string }).readFileSync(`${require('process').cwd()}/src/webparts/avenuePortal/components/Site.module.scss`, 'utf8'); // eslint-disable-line @typescript-eslint/no-require-imports
    const rule: string = (css.match(/^\[data-size='phone'\] \.polToc, \[data-size='mid'\] \.polToc \{[^\n]*/m) || [''])[0];
    ['flex-wrap: nowrap', 'overflow-x: auto', 'scroll-snap-type: x', 'scrollbar-width: none', 'mask-image: linear-gradient'].forEach(x => expect(rule).toContain(x));
  });
});
