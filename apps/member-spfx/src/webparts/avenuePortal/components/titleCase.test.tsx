/** @jest-environment jsdom */
// Client, 5 Dec 2026 (Part 2 sec. 0, 1): every heading, nav label and button is Title Case, and the old terms never appear.
// Walks every page of the portal, rendered (as noBookingWord.test.tsx does) and checks h1-h4, buttons and the nav.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MINOR: string[] = ['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'as', 'but', 'nor', 'from'];
/** Words (split on spaces, hyphens, slashes) that start with a lowercase letter and are not a minor word after the first. */
function titleCaseProblems(text: string): string[] {
  const words: string[] = text.replace(/\s+/g, ' ').trim().split(/[\s/-]+/).filter(w => /[A-Za-z]/.test(w));
  const bad: string[] = [];
  words.forEach((w, i) => {
    const core: string = w.replace(/^[^A-Za-z0-9]+/, '');
    if (!/^[a-z]/.test(core)) { return; }
    if (i > 0 && MINOR.indexOf(core.toLowerCase()) >= 0) { return; }
    bad.push(w);
  });
  return bad;
}

/** Pages whose files are changed in the same release by other work (the reservation form, Check-In/Check-Out, Storage): remove from this list once those land. Every page stays in the DOM (hidden), so they are filtered by section. */
const LATER: string[] = ['book', 'checkin', 'storage']; // data-section keys
const OLD_TERMS = /plan hours|extra time|extra hours|booked equipment|review request|booking history|cancel booking|your booking/i;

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
  listMyRequests: async () => [R('a', 2, 3, 'Approved'), R('b', 30, 2, 'Pending'), R('c', -50, 2, 'Approved')],
  listMyDocuments: async () => [], listMyFlags: async () => [], listRequiredDocTypes: async () => [], listCalendar: async () => [],
  getMyMembership: async () => ({ status: 'Active', monthlyHours: 10 }), listMyInvoices: async () => [], listMyEventRequests: async () => [],
  listMyEventChecklists: async () => [], listMyStorageRequests: async () => [], listMySupportMessages: async () => [], listSupportCategories: async () => [], listMyCheckIns: async () => [],
  listMyTeam: async () => [], listChecklistQuestions: async () => [], listMyNoticeReads: async () => [], listPlans: async () => [], listMyHostRequests: async () => []
} as never;

const flush = async (): Promise<void> => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); }); };
const text = (e: Element): string => (e.textContent || '').trim();
/** The label of a heading or button: its own text. A button that holds other elements (a tile with a title and a caption, a row with times) is not a label. */
const labelOf = (e: Element): string => {
  const kids: Element[] = Array.from(e.children).filter(c => c.tagName.toLowerCase() !== 'svg');
  if (/^h[1-4]$/i.test(e.tagName) || e.getAttribute('role') === 'heading') { return text(e); }
  return kids.length === 0 || kids.every(k => k.getAttribute('aria-hidden') === 'true') ? Array.from(e.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent || '').join('').trim() : '';
};
/** Headings and buttons on screen now (short ones only: long text is a member's own words or a paragraph). Counts and times ("0 current") start with a digit and are skipped. */
const labelled = (): string[] => {
  const out: string[] = [];
  document.querySelectorAll('h1, h2, h3, h4, button, [role="heading"]').forEach(e => {
    const sec: Element | null = e.closest('[data-section]');
    if (sec && LATER.indexOf(sec.getAttribute('data-section') || '') >= 0) { return; }
    const t: string = labelOf(e).replace(/[›‹✕·]+\s*$/, '').trim();
    if (t && t.length < 60 && !/^\d/.test(t)) { out.push(t); }
  });
  return out;
};

let host: HTMLDivElement; let root: Root; let rect: jest.SpyInstance;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear();
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, width: 1200, top: 0, height: 10, right: 1200, bottom: 10, x: 0, y: 0 }) as DOMRect);
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); forceReleaseImmersive(); });

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
/** Files changed in this release by other work; their headings are checked when they land. */
const OTHER_FILES: RegExp = /^(BookFlow|DateStrip|DateArc|StorageView|JoinView|CheckInView|SectionChecklist|WellnessCheck|ChecklistStepper|AddOns|ReservationSummary|OnboardingInfo)/;

describe('Title Case and platform terminology', () => {
  it('the checker itself', () => {
    expect(titleCaseProblems('My Reservations')).toEqual([]);
    expect(titleCaseProblems('Policies and Help')).toEqual([]);
    expect(titleCaseProblems('Check-In/Check-Out')).toEqual([]);
    expect(titleCaseProblems('Make a Reservation')).toEqual([]);
    expect(titleCaseProblems('My reservations')).toEqual(['reservations']);
    expect(titleCaseProblems('and Help')).toEqual(['and']);
  });

  it('every page: headings, nav labels and buttons are Title Case; no old terms', async () => {
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const seen: string[] = labelled();
    const proseNow = (): string => Array.from(document.querySelectorAll('[data-section]')).filter(e => LATER.indexOf(e.getAttribute('data-section') || '') < 0).map(e => e.textContent || '').join('\n');
    const prose: string[] = [proseNow()];
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    const names: string[] = Array.from(nav.querySelectorAll('button')).map(b => text(b));
    expect(names).toContain('Check-In/Check-Out');
    expect(names).toContain('Calendar');
    expect(names).toContain('My Reservations');
    for (const l of names) {
      const b = Array.from(nav.querySelectorAll('button')).filter(x => text(x) === l)[0] as HTMLElement;
      await act(async () => { b.click(); }); await flush(); await flush();
      seen.push(...labelled()); prose.push(proseNow());
    }
    const bad: string[] = seen.filter((t, i, a) => a.indexOf(t) === i && titleCaseProblems(t).length > 0);
    expect(bad).toEqual([]);
    expect(prose.join('\n').match(OLD_TERMS)).toBeNull();
  }, 30000);

  it('every heading, card title, sheet title and text-only button written in the portal source is Title Case', () => {
    const dir: string = cwd() + '/src/webparts/avenuePortal/components';
    const files: string[] = fs.readdirSync(dir).filter(f => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) && !OTHER_FILES.test(f));
    expect(files.length).toBeGreaterThan(20);
    const bad: string[] = [];
    for (const f of files) {
      const src: string = fs.readFileSync(`${dir}/${f}`, 'utf8');
      const found: string[] = [];
      (src.match(/<h[1-4][^>]*>[^<{>]+</g) || []).forEach(m => found.push(m.replace(/^<h[1-4][^>]*>/, '').replace(/<$/, '')));
      (src.match(/<button[^>]*>[A-Za-z][^<{>]*</g) || []).forEach(m => found.push(m.replace(/^<button[^>]*>/, '').replace(/<$/, '')));
      (src.match(/<(?:ModuleCard|Section|Sheet|EmptyState|PageHead)\b[^>]*?\btitle="[^"]+"/g) || []).forEach(m => found.push((m.match(/\btitle="([^"]+)"/) as RegExpMatchArray)[1]));
      found.forEach(x => { if (titleCaseProblems(x.replace(/\s*[›·✕]+\s*$/, '')).length > 0 && !/^\d/.test(x.trim())) { bad.push(`${f}: ${x.trim()}`); } });
    }
    expect(bad).toEqual([]);
  });
});
