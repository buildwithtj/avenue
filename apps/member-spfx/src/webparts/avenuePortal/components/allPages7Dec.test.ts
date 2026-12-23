// Developer, 7 Dec 2026 (all pages): the design carried to every member screen, pinned on the sources.
// ponytail: regex checks on the source files, not a CSS or TSX parser; each rule is written on one line.
export {}; // a module, so these names do not clash with styleRules.test.ts
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const root: string = cwd() + '/src/';
const dir: string = root + 'webparts/avenuePortal/components/';
const read = (p: string): string => fs.readFileSync(p, 'utf8');
// Locked components (developer, 8 Dec 2026) keep their shipped look: the blocks between LOCKED-BEGIN and LOCKED-END are not checked.
const unlocked = (s: string): string => s.replace(/\/\/ LOCKED-BEGIN[\s\S]*?\/\/ LOCKED-END/g, '');
const noComments = (s: string): string => unlocked(s).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
// The paper-form checklists keep their own look (3 Dec 2026 exception).
const sheets: { f: string; css: string }[] = fs.readdirSync(dir).filter(f => /\.scss$/.test(f) && !/ChecklistTable|Checklist29/.test(f)).map(f => ({ f, css: noComments(read(dir + f)) }));
const sources = (sub: string): { f: string; src: string }[] => fs.readdirSync(root + sub).filter(f => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map(f => ({ f, src: read(root + sub + f) }));
const code: { f: string; src: string }[] = sources('avenue/').concat(sources('webparts/avenuePortal/components/'));

describe('7 Dec 2026 (all pages)', () => {
  it('no ALL-CAPS labels: no uppercase transform or positive tracking; only AVAILABLE and REQUESTED (and the checklist YES/NO) are capitals', () => {
    for (const { f, css } of sheets) {
      expect([f, /text-transform:\s*uppercase/.test(css)]).toEqual([f, false]);
      expect([f, /letter-spacing:\s*\.?[1-9]/.test(css)]).toEqual([f, false]);
    }
    const upper: string[] = code.filter(x => /\.tsx$/.test(x.f) && /\.toUpperCase\(\)/.test(x.src)).map(x => x.f); // the .ts helpers only capitalise a first letter
    expect(upper).toEqual(['SectionChecklist.tsx']);
  });

  it('no mid-dot in member text (a comma or a second line); only the flow Outcome format and the site title split keep it', () => {
    const bad: string[] = [];
    code.forEach(({ f, src }) => noComments(src).split('\n').forEach((l, i) => {
      if (l.indexOf('·') >= 0 && !/split\(' · '\)|' · Note: '/.test(l)) { bad.push(`${f}:${i + 1}`); }
    }));
    expect(bad).toEqual([]);
  });

  it('hairline greys: the 6 Dec 2026 set (developer, 9 Dec 2026: colours as they were on 6 Dec)', () => {
    const greys: Set<string> = new Set();
    for (const { css } of sheets) {
      (css.match(/1px solid #[0-9a-fA-F]{6}\b/g) || []).forEach(m => {
        const h: string = m.slice(-7).toLowerCase();
        const [r, g, b] = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
        if (Math.max(r, g, b) - Math.min(r, g, b) <= 16 && r > 190) { greys.add(h); } // a neutral light grey: a hairline
      });
    }
    expect(Array.from(greys).sort()).toEqual(['#c9d3d8', '#dde1e3', '#e5e7eb', '#e5e9eb', '#e6ebee', '#e8eaec', '#e9ebed', '#eceef0']);
  });

  it('radii from the set: Option A tokens (var(--r-card), var(--r-outer); developer, 8 Dec 2026), 12 inner, 16 the photo tiles and bubbles, 20 the floating panel, 4 small marks, full pills and circles', () => {
    const ok: RegExp = /^(0|4px|12px|16px|20px|999px|50%|inherit|var\([^)]*\)|\$[\w-]+)$/;
    const bad: string[] = [];
    for (const { f, css } of sheets) {
      (css.match(/border-radius:\s*[^;}!]+/g) || []).forEach(d => {
        d.replace(/border-radius:\s*/, '').trim().split(/\s+(?![^(]*\))/).forEach(v => { if (!ok.test(v)) { bad.push(`${f}: ${d}`); } });
      });
    }
    expect(bad).toEqual([]);
  });

  it('motion tokens only: durations 140/160/180/240/280/320 ms (loader loops excepted) and the three curves, no overshoot', () => {
    const okMs: string[] = ['0', '140', '160', '180', '240', '280', '320'];
    const curves: string[] = ['cubic-bezier(.2,0,0,1)', 'cubic-bezier(.05,.7,.1,1)', 'cubic-bezier(.3,0,.8,.15)'];
    const bad: string[] = [];
    for (const { f, css: raw } of sheets) {
      if (f === 'Loaders.module.scss') { continue; }
      // Developer, 9 Dec 2026 (Option A, potadot motion): the scroll reveal, word rise, photo clip and parallax lines run 640-900ms on
      // their own curve; they are pinned in siteMotion.test.tsx.
      const css: string = raw.split('\n').filter(l => !/data-rv|data-parallax|\$rv-ease/.test(l)).join('\n');
      (css.match(/(?:transition|animation)(?:-duration)?\s*:\s*[^;}]+/g) || []).forEach(d => {
        if (/infinite/.test(d)) { return; } // a loader loop (skeleton fade, splash sweep, the send mark's wait)
        let v: string = d.replace(/^[^:]+:/, '');
        while (/\([^()]*\)/.test(v)) { v = v.replace(/\([^()]*\)/g, ''); } // curves and calc() delays out, so commas split the list
        v.split(',').forEach(part => {
          const t: RegExpMatchArray | null = part.match(/(?:^|\s)(\d*\.?\d+)(ms|s)\b/);
          if (t) { const ms: string = String(Math.round(parseFloat(t[1]) * (t[2] === 's' ? 1000 : 1))); if (okMs.indexOf(ms) < 0) { bad.push(`${f}: ${d}`); } }
        });
      });
      (css.match(/cubic-bezier\([^)]*\)/g) || []).forEach(c => { if (curves.indexOf(c.replace(/\s/g, '')) < 0) { bad.push(`${f}: ${c}`); } });
      if (/(?:^|[\s:,])ease(?:-out|-in)?(?=[\s;,)])/m.test(css.replace(/[^\n]*infinite[^\n]*/g, ''))) { bad.push(`${f}: a keyword easing`); }
    }
    expect(bad).toEqual([]);
  });

  it('the page change moves by transform, not left', () => {
    const site: string = read(dir + 'Site.module.scss');
    expect(site).toMatch(/@keyframes pageFromRight \{ from \{ opacity: 0; transform: translate3d\(28px, 0, 0\); \}/);
    expect(/@keyframes page\w+ \{[^\n]*\bleft:/.test(site)).toBe(false);
  });

  it('no chevron after link text: a › or chevron-right is only an icon-only button with a name, or the breadcrumb separator', () => {
    const bad: string[] = [];
    code.filter(x => /\.tsx$/.test(x.f)).forEach(({ f, src }) => noComments(src).split('\n').forEach((l, i) => {
      if (l.indexOf('›') >= 0 && !/aria-label=["{].*>›<\/button>|<i aria-hidden="true">›<\/i>/.test(l)) { bad.push(`${f}:${i + 1}`); }
      if (/name="chevron-right"/.test(l) && !/aria-label=["{].*><RefIcon name="chevron-right" size=\{\d+\} \/><\/button>/.test(l)) { bad.push(`${f}:${i + 1}`); }
    }));
    expect(bad).toEqual([]);
  });

  it('every two-to-four-way switch is the shared Segmented control (Tabs wraps it)', () => {
    const use: Record<string, RegExp> = {
      'BookFlow.tsx': /<Segmented<ReservationKind> radio label="Reservation type"/, 'MyBookings.tsx': /<Segmented<'upcoming' \| 'past'>/,
      'CalendarView.tsx': /<Segmented<'month' \| 'week'>/, 'AddOnsStep.tsx': /<Segmented<Tab>/, 'CheckInView.tsx': /<Segmented<CheckInKind>/,
      'JoinView.tsx': /<Segmented<PlanGroup>/, 'NoticesView.tsx': /<Tabs</
    };
    Object.keys(use).forEach(f => { expect([f, use[f].test(read(dir + f))]).toEqual([f, true]); });
    expect(read(dir + 'RefUi.tsx')).toMatch(/export function Tabs[^\n]*\n\s*return <Segmented /);
    expect(read(dir + 'Ref.module.scss')).toMatch(/^\.segThumb \{[^}]*transition: transform 240ms/m);
  });

  it('sidebar glass: the slate label keeps 4.5:1 even over the dark footer (6 Dec white, at least tint .9 over #14262e)', () => {
    const ref: string = read(dir + 'Ref.module.scss');
    const line: string = ref.split('\n').filter(l => l.indexOf('.app-shell .sidebar, .app-shell.sidebar-collapsed .sidebar {') === 0)[0] || '';
    const a: RegExpMatchArray | null = line.match(/@include liquid-glass\((#fff|rgba\(255, 255, 255, (\.\d+)\))[,)]/);
    expect(a).not.toBeNull();
    const alpha: number = a![1] === '#fff' ? 1 : parseFloat(a![2]);
    const footer: number[] = [0x14, 0x26, 0x2e];
    const bg: number[] = footer.map(c => 255 * alpha + c * (1 - alpha));
    const lum = (rgb: number[]): number => { const l: number[] = rgb.map(v => { const c: number = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
    const slate: number[] = [0x5b, 0x63, 0x70];
    expect((lum(bg) + 0.05) / (lum(slate) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('desktop page head keeps clear of the two floating circles; the tablet bar has no Notices link', () => {
    expect(read(dir + 'Site.module.scss')).toMatch(/\.site\[data-size='wide'\] \.headRow \{ padding-right: 120px; \}/);
    expect(read(dir + 'AvenuePortal.tsx')).toMatch(/PRIMARY\.filter\(t => navOn\(t\.key\) && t\.key !== 'notices'\)/);
  });

  it('buttons are 44px full pills; icon buttons 44px circles', () => {
    const ref: string = read(dir + 'Ref.module.scss');
    expect(ref).toMatch(/^\.primary-button\{[^}]*border-radius:999px;[^}]*height:44px;/m);
    expect(ref).toMatch(/^\.secondary-button\{height:44px;[^}]*border-radius:999px;/m);
    expect(ref).toMatch(/^\.icon-button \{[^}]*border-radius:50%;[^}]*width:44px;height:44px/m);
    expect(read(dir + 'Site.module.scss')).toMatch(/^\.site \.btn \{ min-height: 44px; [^}]*border-radius: 999px;/m);
  });

  it('plain facts are words, not pills; decorative icons have no tinted circle', () => {
    const site: string = read(dir + 'Site.module.scss');
    ['.biChip {', '.mbBadge {', '.msgChip {', '.rvTag {', '.ntTag {', '.wlChip {'].forEach(sel => {
      const r: string = site.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '';
      expect([sel, /border-radius|background/.test(r)]).toEqual([sel, false]);
    });
    const ref: string = read(dir + 'Ref.module.scss');
    expect((ref.split('\n').filter(l => l.indexOf('.dc-chip {') === 0)[0] || '')).not.toMatch(/background|border-radius/);
    expect(read(dir + 'RefUi.tsx')).not.toMatch(/kpi-icon|mv-ico/);
  });
});
