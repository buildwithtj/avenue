/** @jest-environment jsdom */
// Developer, 8 Dec 2026: "proper formatting of all texts ... properly formatted and uniformly placed on the app".
// Pins the type scale and spacing scale on every stylesheet, the shared formats (range dash, dates, money, equipment summary),
// that every switch has one chosen option from the first render, and that Make a Reservation shows no step indicator.
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { RANGE_DASH, timeRange } from '../../../avenue/calendar';
import { formatCents } from '../../../avenue/billing';
import { money } from '../../../avenue/storageRates';
import { equipmentSummary } from '../../../avenue/ui-helpers';
import { forceReleaseImmersive } from '../immersive';
import AvenuePortal from './AvenuePortal';
import { Segmented } from './RefUi';
import { formatDate, formatDay, formatMonthDay, formatWhen } from './ui';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const root0: string = require('process').cwd() + '/src/';
const dir: string = root0 + 'webparts/avenuePortal/components/';
const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');

// Allow-list: the locked pickers (DateSelect.module.scss holds the locked wheel; LOCKED blocks elsewhere), the photo slot and the
// photo lines pinned byte for byte by optionA8Dec (hero, Facility Resources tiles).
const PHOTO: RegExp = /\.hero(\b|-)|\.space(Tile|Tiles|Fade|Tag|Text)\b|\.homeSpaces\b/;
const sheets = (): { f: string; lines: string[] }[] => fs.readdirSync(dir)
  .filter((f: string) => /\.scss$/.test(f) && f !== 'Media.module.scss' && f !== 'DateSelect.module.scss')
  .map((f: string) => ({
    f,
    lines: read(f).replace(/\/\/ LOCKED-BEGIN[\s\S]*?\/\/ LOCKED-END/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
      .map(l => l.replace(/\/\/.*$/, '')).filter(l => !PHOTO.test(l))
  }));

const FONT_SIZES: number[] = [13, 15, 16, 18, 20, 22, 24, 28, 32, 36, 44, 52];   // scale, phone Home one step down, hero 44/52; 32/40 page title (type one step down, 9 Dec 2026)
const LINE_HEIGHTS: number[] = [20, 22, 24, 28, 32, 36, 40, 44, 52, 60];
const SPACES: number[] = [0, 4, 8, 12, 16, 24, 32, 48];

describe('type scale (member-ui.md, 8 Dec 2026)', () => {
  it('every font-size in every stylesheet is on the scale (one fluid exception: the Make a Reservation time, 18 to 28)', () => {
    const bad: string[] = [];
    for (const { f, lines } of sheets()) {
      lines.forEach(l => (l.match(/font-size:\s*[^;}]+/g) || []).forEach(d => {
        const v: string = d.replace(/font-size:\s*/, '').replace(/\s*!important/, '').trim();
        if (/^(inherit|0|var\(|\$)/.test(v)) { return; }
        if (f === 'Reservation.module.scss' && /^clamp\(18px, 7\.6cqi, (24|20)px\)$/.test(v)) { return; }
        const px: RegExpMatchArray | null = v.match(/^(\d+)px$/);
        if (!px || FONT_SIZES.indexOf(Number(px[1])) < 0) { bad.push(`${f}: ${d}`); }
      }));
    }
    expect(bad).toEqual([]);
  });
  it('every line-height is a px value on the scale (no unitless or one-off leading)', () => {
    const bad: string[] = [];
    for (const { f, lines } of sheets()) {
      lines.forEach(l => (l.match(/line-height:\s*[^;}]+/g) || []).forEach(d => {
        const v: string = d.replace(/line-height:\s*/, '').replace(/\s*!important/, '').trim();
        if (/^(inherit|normal|var\(|\$)/.test(v)) { return; }
        const px: RegExpMatchArray | null = v.match(/^(\d+)px$/);
        if (!px || LINE_HEIGHTS.indexOf(Number(px[1])) < 0) { bad.push(`${f}: ${d}`); }
      }));
    }
    expect(bad).toEqual([]);
  });
  it('no text is cut: no line clamps or ellipses outside the phone tab label', () => {
    for (const { f, lines } of sheets()) {
      expect([f, lines.filter(l => /line-clamp:\s*[1-9]|text-overflow:\s*ellipsis/.test(l) && !/^\.capTab span/.test(l))]).toEqual([f, []]);
    }
  });
});

describe('spacing scale (member-ui.md, 8 Dec 2026)', () => {
  it('every margin, padding and gap is 0, 4, 8, 12, 16, 24, 32 or 48, or a layout clearance in steps of 8 above 48', () => {
    // Negative offsets (bleeds, optical alignment) and calc()/max() clearances (bars, safe areas) are geometry, not spacing.
    const bad: string[] = [];
    for (const { f, lines } of sheets()) {
      lines.forEach(l => {
        const re: RegExp = /(?:^|[\s;{])((?:margin|padding)(?:-[a-z-]+)?|gap|row-gap|column-gap)\s*:\s*([^;}{]+)/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(l)) !== null) {
          const v: string = m[2];
          if (/calc\(|max\(|min\(|-\d/.test(v)) { continue; }
          (v.match(/\d+(\.\d+)?px/g) || []).forEach(p => {
            const n: number = parseFloat(p);
            if (SPACES.indexOf(n) < 0 && !(n > 48 && n % 8 === 0)) { bad.push(`${f}: ${m![1]}: ${v.trim()}`); }
          });
        }
      });
    }
    expect(bad).toEqual([]);
  });
  it('inline styles in the screens use the spacing scale too', () => {
    const bad: string[] = [];
    fs.readdirSync(dir).filter((f: string) => /\.tsx$/.test(f) && !/\.test\./.test(f)).forEach((f: string) => {
      (read(f).match(/\b(margin|padding|gap)[A-Za-z]*: '?(\d+)/g) || []).forEach(d => { const n: number = Number(d.replace(/\D+/g, '')); if (SPACES.indexOf(n) < 0) { bad.push(`${f}: ${d}`); } });
    });
    expect(bad).toEqual([]);
  });
});

describe('one format each for times, dates, money and equipment', () => {
  it('time ranges use the spaced en dash', () => {
    expect(RANGE_DASH).toBe(' – ');
    expect(timeRange('2026-12-13T05:00:00Z', '2026-12-13T07:00:00Z', 'America/New_York')).toBe('12:00 AM – 2:00 AM');
    expect(formatWhen('2026-12-13T05:00:00Z', '2026-12-13T07:00:00Z', 'America/New_York')).toBe('Sun, Dec 13, 12:00 AM – 2:00 AM');
  });
  it('no screen builds a time range or a date by hand (hyphen ranges, toLocaleDateString, toLocaleTimeString)', () => {
    const files: string[] = [
      ...fs.readdirSync(dir).filter((f: string) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f: string) => dir + f),
      ...fs.readdirSync(root0 + 'avenue/').filter((f: string) => /\.ts$/.test(f) && !/\.test\./.test(f)).map((f: string) => root0 + 'avenue/' + f)
    ];
    const bad: string[] = [];
    for (const p of files) {
      const src: string = fs.readFileSync(p, 'utf8');
      const hits: string[] = [
        ...(src.match(/(localTime|at12|time)\([^()]*\)\}? - \$?\{?(localTime|at12|time)\(/g) || []),
        ...(src.match(/toLocale(Date|Time)String\(/g) || [])
      ];
      if (hits.length) { bad.push(`${p.replace(root0, '')}: ${hits.join(' | ')}`); }
    }
    expect(bad).toEqual([]);
  });
  it('dates: records "Dec 8, 2026", reservation days "Tue, Dec 8", lines inside a named month "Dec 8"', () => {
    expect(formatDate('2026-12-08')).toBe('Dec 8, 2026');
    expect(formatDay('2026-12-08')).toBe('Tue, Dec 8');
    expect(formatMonthDay('2026-12-08')).toBe('Dec 8');
  });
  it('money is "$1,234.50" from cents, and storage rates use the same formatter', () => {
    expect(formatCents(123450)).toBe('$1,234.50');
    expect(money(1085)).toBe('$1,085.00');
  });
  it('equipment in a row: the first two names, then "+N more" in words', () => {
    const six: string[] = ['Gas Stove w/Under Oven #1', 'Gas Stove w/Under Oven #2', 'Flat Top Gas Grill #1', 'Convection Oven (Upper)', 'Reach-In Double Door Refrigerator #1', '4 Prep Tables'];
    expect(equipmentSummary(six)).toBe('Gas Stove w/Under Oven #1, Gas Stove w/Under Oven #2 +4 more');
    expect(equipmentSummary(six.slice(0, 2))).toBe('Gas Stove w/Under Oven #1, Gas Stove w/Under Oven #2');
    expect(equipmentSummary(six.slice(0, 3))).toBe('Gas Stove w/Under Oven #1, Gas Stove w/Under Oven #2 +1 more');
    expect(equipmentSummary([])).toBe('');
    for (const f of ['HomeView.tsx', 'MyBookings.tsx', 'CheckInView.tsx', 'MonthCalendar.tsx', 'ScheduleCalendar.tsx']) { expect([f, /equipmentSummary\(/.test(read(f))]).toEqual([f, true]); }
  });
});

describe('Home layout (8 Dec 2026 visual sweep)', () => {
  it('the Upcoming pair is equal height with the ink card spread top to bottom (no dead space) and every section header draws its hairline', () => {
    const site: string = read('Site.module.scss');
    expect(site).toMatch(/^\.rowA \{ display: grid; grid-template-columns: minmax\(0, 1fr\); gap: 24px; align-items: start; \}/m); // Option A, 9 Dec 2026
    // 9 Dec 2026: the ink card is one article that fills the pair's height: label on top, the time in the middle, View Reservation at the foot
    expect(site).not.toMatch(/^\.upInk \{[^}]*flex-direction: column/m);   // 9 Dec 2026: no stretched, mostly empty card
    expect(site).not.toMatch(/^\.upInk \{[^}]*space-between/m);
    // 9 Dec 2026: phone headings use the same hairline rail as desktop, not a 2px underline
    expect(site).toMatch(/^\.site\[data-size='phone'\] \.h4 \.secHead \{[^}]*padding-bottom: 0; border-bottom: 0; flex-wrap: nowrap;/m);
    expect(site).toMatch(/^\.site\[data-size='phone'\] \.h4 \.secHead::after \{ display: block; \}/m);
    expect(site).not.toMatch(/\.span4 > \.secHead::after \{ display: none; \}/);
    const home: string = read('HomeView.tsx');
    expect(home).toMatch(/`\$\{toSendN\} to send`/);
    expect(home).toMatch(/\[source, userEmail, isDemo, loadDay\]/); // 9 Dec 2026: This Week reads again when the day changes
    expect(site).not.toMatch(/homeFacts/); // 9 Dec 2026: the facts strip is gone
    expect(home).not.toMatch(/not uploaded/);
  });
});

// ---- Switches and the step indicator, rendered ----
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
/** Every visible Segmented (class .seg) has exactly one chosen option. */
const unchosen = (where: string): string[] => Array.from(document.querySelectorAll('.seg')).filter(g => !g.closest('[hidden]'))
  .filter(g => g.querySelectorAll('[data-on="1"]').length !== 1).map(g => `${where}: ${g.getAttribute('aria-label')}`);

let host: HTMLDivElement; let root: Root; let rect: jest.SpyInstance;
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear();
  rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, width: 1200, top: 0, height: 10, right: 1200, bottom: 10, x: 0, y: 0 }) as DOMRect);
});
afterEach(() => { act(() => root.unmount()); host.remove(); rect.mockRestore(); forceReleaseImmersive(); });

describe('every switch has one chosen option from the first render (developer, 8 Dec 2026)', () => {
  it('Segmented with an undefined or unknown value shows the first option chosen and reports it once', async () => {
    const seen: string[] = [];
    const items = [{ key: 'a', label: 'Alpha' }, { key: 'b', label: 'Beta' }];
    await act(async () => { root.render(<Segmented<string> label="Test" value={undefined as unknown as string} items={items} onChange={k => seen.push(k)} />); });
    expect(Array.from(host.querySelectorAll('[data-on="1"]')).map(b => b.textContent)).toEqual(['Alpha']);
    expect(seen).toEqual(['a']);
    await act(async () => { root.render(<Segmented<string> label="Test" value="zzz" items={items} onChange={k => seen.push(k)} radio />); });
    expect(Array.from(host.querySelectorAll('[aria-checked="true"]')).map(b => b.textContent)).toEqual(['Alpha']);
    await act(async () => { root.render(<Segmented<string> label="Test" value="b" items={items} onChange={k => seen.push(k)} radio />); });
    expect(Array.from(host.querySelectorAll('[aria-checked="true"]')).map(b => b.textContent)).toEqual(['Beta']);
    expect(seen).toEqual(['a']); // reported once; a parent that ignores it still sees the first option chosen
  });
  it('Make a Reservation, My Reservations, Calendar and Check-In/Check-Out each open with one option chosen; no step indicator for any type', async () => {
    await act(async () => { root.render(<AvenuePortal source={source} isDemo={false} userDisplayName="Ana Cook" userEmail="a@b.co" />); });
    await flush();
    const nav = document.querySelector('nav[aria-label="Avenue menu"]') as HTMLElement;
    const bad: string[] = [];
    const visited: string[] = [];
    for (const name of ['My Reservations', 'Calendar', 'Check-In/Check-Out', 'Make a Reservation']) {
      const b = Array.from(nav.querySelectorAll('button')).filter(x => (x.textContent || '').trim() === name)[0] as HTMLElement | undefined;
      if (!b) { continue; }
      await act(async () => { b.click(); }); await flush(); await flush();
      visited.push(name);
      bad.push(...unchosen(name));
    }
    expect(visited).toEqual(expect.arrayContaining(['My Reservations', 'Calendar', 'Check-In/Check-Out']));
    const book = Array.from(document.querySelectorAll('button')).filter(x => (x.textContent || '').trim() === 'Make a Reservation')[0] as HTMLElement;
    await act(async () => { book.click(); }); await flush(); await flush();
    bad.push(...unchosen('Make a Reservation'));
    const types = document.querySelector('[role="radiogroup"][aria-label="Reservation type"]') as HTMLElement;
    expect(types).not.toBeNull();
    const kinds: HTMLElement[] = Array.from(types.querySelectorAll('[role="radio"]'));
    expect(kinds.length).toBeGreaterThan(1);
    for (const k of kinds) {
      await act(async () => { k.click(); }); await flush();
      expect(types.querySelectorAll('[aria-checked="true"]').length).toBe(1);
      const page: Element = types.closest('[data-section]') || document.body;
      expect([k.textContent, page.querySelectorAll('[aria-current="step"]').length, /Date & Time/.test(page.textContent || '')]).toEqual([k.textContent, 0, false]);
    }
    expect(bad).toEqual([]);
  }, 30000);
});
