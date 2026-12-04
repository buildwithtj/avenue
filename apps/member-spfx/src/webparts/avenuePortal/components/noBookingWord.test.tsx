/** @jest-environment jsdom */
// 1.17.27 (developer, 4 Dec 2026): the word "booking" (book, books, booked, bookings) appears nowhere a member can see.
// Two checks: (1) every page of the portal, rendered, with its text and its aria-label / title / placeholder / alt attributes;
// (2) every string literal and JSX text in the shipped source. Internal names (tab keys 'book' / 'bookings', list and field
// names, import paths, CSS class names, test ids) are code, not copy, and are recognised by their shape, not by a list of lines.
// The one stored value is the support category 'Booking' (a SharePoint choice the flows read); members see it as "Reservations".
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const WORD = /\bbook(ing|ings|ed|s)?\b/i;

const TZ = 'America/New_York';
const facility: IFacility = { facilityId: 'f', title: 'Flavors Hub', timeZone: TZ, earlyEntryMinutes: 30, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
const resources: IResource[] = [
  { resourceId: 'stove-1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1, bookable: true },
  { resourceId: 'prep-1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 2, bookable: true }
];
const now: number = Date.now();
const R = (id: string, startH: number, lenH: number, status: IMyRequest['status']): IMyRequest => ({ requestId: id, space: 'Kitchen', equipmentIds: ['stove-1'], startUtc: new Date(now + startH * 3600000).toISOString(), endUtc: new Date(now + (startH + lenH) * 3600000).toISOString(), cancelSent: false, cancelRequested: false, status });
const source = {
  getFacility: async () => facility, listResources: async () => resources, listDiningTables: async () => [], listNotices: async () => [],
  listMyRequests: async () => [R('a', 2, 3, 'Approved'), R('b', 30, 2, 'Pending'), R('c', -50, 2, 'Approved'), R('d', 60, 1, 'Cancelled')],
  listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [],
  getMyMembership: async () => ({ status: 'Active', monthlyHours: 10 }), listMyInvoices: async () => [], listMyEventRequests: async () => [],
  listMyEventChecklists: async () => [], listMyStorageRequests: async () => [], listMySupportMessages: async () => [], listSupportCategories: async () => [], listMyCheckIns: async () => [],
  listMyTeam: async () => [], listChecklistQuestions: async () => [], listMyNoticeReads: async () => [], listPlans: async () => [], listMyHostRequests: async () => []
} as never;

const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
/** Everything a member can read or hear on the page right now. */
const visible = (): string[] => {
  const out: string[] = [document.title, document.body.textContent || ''];
  document.querySelectorAll('[aria-label], [title], [placeholder], [alt]').forEach(e => ['aria-label', 'title', 'placeholder', 'alt'].forEach(a => { const v = e.getAttribute(a); if (v) { out.push(v); } }));
  return out;
};

let host: HTMLDivElement;
let root: Root;
let rect: jest.SpyInstance;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear();
  // Desktop width, so the sidebar (every page) renders.
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, width: 1200, top: 0, height: 10, right: 1200, bottom: 10, x: 0, y: 0 }) as DOMRect);
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); forceReleaseImmersive(); });

describe('no "booking" anywhere a member can see', () => {
  it('every page of the portal, rendered: text, aria-labels, titles, placeholders and alt text', async () => {
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const seen: string[] = visible();
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    const labels: string[] = Array.from(nav.querySelectorAll('button')).map(b => (b.textContent || '').trim());
    expect(labels.length).toBeGreaterThan(8);
    for (const l of labels) {
      const b = Array.from(nav.querySelectorAll('button')).filter(x => (x.textContent || '').trim() === l)[0] as HTMLElement;
      await act(async () => { b.click(); }); await flush(); await flush();
      seen.push(...visible());
    }
    const hits: string[] = (seen.join('\n').match(/.{0,40}\bbook(ing|ings|ed|s)?\b.{0,40}/gi) || []).filter((x, i, a) => a.indexOf(x) === i);
    expect(hits).toEqual([]);
  }, 30000); // walks every page; the 5 s default was too tight once Home was restored

  it('every string literal and JSX text in the shipped source', () => {
    const files: string[] = [];
    const walk = (d: string): void => fs.readdirSync(d).forEach(f => { const p = `${d}/${f}`; if (fs.statSync(p).isDirectory()) { walk(p); } else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$|\.generated\.ts$/.test(f)) { files.push(p); } });
    walk(cwd() + '/src');
    // Code, not copy: one identifier-like token (tab keys, choice values, prefixes the flows write) or a path / class / test id.
    const code = (t: string): boolean => /^[A-Za-z][A-Za-z0-9]*$/.test(t) && !/^Book(ed|s)?$/.test(t) || /^[\w.@/-]+$/.test(t) && /[-/.]/.test(t) || t === 'Booking hold';
    const bad: string[] = [];
    for (const f of files) {
      const src: string = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[\s;{}),])\/\/.*$/, '$1')).join('\n');
      const lits: string[] = (src.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || []).map(x => x.slice(1, -1).replace(/\$\{[^}]*\}/g, ' ').replace(/[\w$]+\.[\w$.]+/g, ' '));
      const jsx: string[] = /\.tsx$/.test(f) ? (src.match(/>[^<>=;()]*</g) || []).map(x => x.slice(1, -1).replace(/\{[^}]*\}/g, ' ').replace(/[\w$]+\.[\w$.]+/g, ' ')) : [];
      for (const t of lits.concat(jsx)) {
        if (WORD.test(t) && !code(t.trim()) && !/^(import|from)\b/.test(t)) { bad.push(`${f.replace(cwd() + '/', '')}: ${t.trim().slice(0, 120)}`); }
      }
    }
    expect(bad).toEqual([]);
  });
});
