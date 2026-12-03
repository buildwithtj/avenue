// Style rules from docs/MEMBER_PORTAL_AUDIT_AND_UI_PLAN.md (phases 0-1), checked on the source stylesheets.
// ponytail: a regex check, not a CSS parser; good enough for these rules (each :hover rule is written on its media line).
// Jest runs under Node; the project tsconfig has no Node types, so fs and cwd come through the global require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir = cwd() + '/src/webparts/avenuePortal/components/';
const sheets = ['Site.module.scss', 'AvenuePortal.module.scss', 'Ref.module.scss'].map(f => ({ f, css: fs.readFileSync(dir + f, 'utf8') }));

describe('stylesheet rules', () => {
  it('never squeezes the font (no font-stretch)', () => {
    for (const { f, css } of sheets) { expect([f, /font-stretch\s*:/.test(css)]).toEqual([f, false]); }
  });
  it('has no text smaller than 12px, except the 11px phone tab label (developer, 1.17.15)', () => {
    for (const { f, css } of sheets) {
      const small = (css.split('\n').filter(l => l.indexOf('.tabbar .tab span') < 0).join('\n').match(/font-size:\s*\d+(\.\d+)?px/g) || []).filter((d: string) => parseFloat(d.replace(/[^\d.]/g, '')) < 12);
      expect([f, small]).toEqual([f, []]);
    }
  });
  it('keeps the phone tab bar compact: one --tab-h of 56px, 11px labels (1.17.15)', () => {
    const site = sheets[0].css;
    expect((site.match(/--tab-h:\s*[^;]+;/g) || []).filter(d => d.indexOf('0px') < 0)).toEqual(['--tab-h: 56px;']);
    expect(/\.tabbar \.tab span[^{]*\{[^}]*font-size: 11px;[^}]*white-space: nowrap/.test(site)).toBe(true);
  });
  it('renders photos only through the Media slot: no img or photo rule elsewhere, nothing absolute, sized boxes (1.17.17)', () => {
    // Every stylesheet in the folder except the slot's own. Allowed img lines: the brand logo on the loading splash and the
    // phone safety cap (max-width only). Photo-ish class names (img/photo/bleed) may not be styled outside Media.
    const all: string[] = fs.readdirSync(dir).filter((f: string) => /\.scss$/.test(f) && f !== 'Media.module.scss');
    const allowed = [/^\s*img \{ width: min\(260px, 60vw\); animation: fade/, /:where\(img, svg, video, canvas, table\) \{ max-width: 100%; \}/];
    for (const f of all) {
      const css: string = fs.readFileSync(dir + f, 'utf8');
      const bad = css.split('\n').filter(l => !/^\s*\/\//.test(l) && !allowed.some(a => a.test(l)) &&
        (/(^|[\s,(>])img([\s,{:).]|$)/.test(l.split('{')[0] + '{') || /\.[\w-]*(Img|-img|Photo|photo-|bleed|Bleed)\b/.test(l.split('{')[0])));
      expect([f, bad]).toEqual([f, []]);
    }
    const media: string = fs.readFileSync(dir + 'Media.module.scss', 'utf8');
    expect(/position:\s*absolute/.test(media)).toBe(false);
    const rule = (sel: string): string => (media.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    expect(rule(".media[data-m='thumb']")).toMatch(/width: 96px; height: 72px;/);
    expect(rule("[data-size='phone'] .media[data-m='thumb']")).toMatch(/width: 64px; height: 48px;/);
    expect(rule(".media[data-m='small']")).toMatch(/width: 64px; height: 48px;/);
    expect(rule(".img {")).toMatch(/width: 100%; height: 100%; object-fit: cover;/);
    // height:auto only where an aspect-ratio sizes the box
    for (const l of media.split('\n').filter(x => /height:\s*auto/.test(x))) { expect(l).toMatch(/aspect-ratio/); }
  });
  it('list rows keep a min-width:0 text column beside fixed media and action columns; no decorative chevrons (1.17.17)', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const rule = (css: string, sel: string): string => (css.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    const eq = read('Equip.module.scss');
    expect(rule(eq, '.row {')).toMatch(/grid-template-columns: auto minmax\(0, 1fr\) auto;.*min-width: 0;/);
    expect(rule(eq, '.text {')).toMatch(/min-width: 0;/);
    expect(rule(eq, '.name {')).toMatch(/text-overflow: ellipsis; white-space: nowrap;/);
    expect(rule(eq, '.add {')).toMatch(/width: 44px; height: 44px; flex: none;/);
    const site = read('Site.module.scss');
    expect(rule(site, '.mbBlockMain {')).toMatch(/min-width: 0;/);
    expect(rule(site, '.footCopy {')).toMatch(/min-width: 0;/);
    const ds = read('DateSelect.module.scss');
    expect(rule(ds, '.tile {')).toMatch(/flex: 0 0 var\(--tile-w\); width: var\(--tile-w\); height: var\(--tile-h\);/);
    expect(ds).toContain('.track { --tile-w: 56px; --tile-h: 64px;');
    expect(ds).toContain("[data-size='wide'] .track { --tile-w: 64px; --tile-h: 72px; }");
    for (const f of fs.readdirSync(dir).filter((x: string) => /\.scss$/.test(x))) { expect([f, /content:\s*['"]›['"]/.test(read(f))]).toEqual([f, false]); }
  });
  it('Site.module.scss styles no Ref.module class it cannot reach, and no !important heading font on every h3 (1.17.18)', () => {
    // A class written in Site.module.scss is hashed with Site's hash; a Ref.module class of the same name on the page carries
    // Ref's hash, so such a rule never matches (1.17.15's Membership box fix did nothing on staging for this reason).
    const site = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    const ref = fs.readFileSync(dir + 'Ref.module.scss', 'utf8');
    const tsx: string = fs.readdirSync(dir).filter((f: string) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f)).map((f: string) => fs.readFileSync(dir + f, 'utf8')).join('\n');
    const classes = (css: string): Set<string> => {
      const out = new Set<string>();
      css.replace(/\/\/[^\n]*/g, '').replace(/([^{};]+)\{/g, (_m: string, sel: string) => { if (!/^\s*@/.test(sel)) { (sel.match(/(^|[^\w-])\.[a-zA-Z][\w-]*/g) || []).forEach(c => out.add(c.slice(c.indexOf('.') + 1))); } return ''; });
      return out;
    };
    const used = new Set<string>((tsx.match(/\bs\.([A-Za-z_]\w*)/g) || []).map(x => x.slice(2)).concat((tsx.match(/\bs\['([\w-]+)'\]/g) || []).map(x => x.slice(3, -2))));
    const rc = classes(ref);
    const unreachable = Array.from(classes(site)).filter(c => rc.has(c) && !used.has(c)).sort();
    expect(unreachable).toEqual([]);
    expect(/:where\(h1, h2, h3\)[^{]*\{\s*font-family:[^;]*!important/.test(site)).toBe(false);
    const ds = fs.readFileSync(dir + 'DateSelect.module.scss', 'utf8');
    expect(ds.split('\n').filter(l => l.indexOf('.pop {') === 0)[0]).toMatch(/max-width: calc\(100vw - 32px\)/);
    const eq = fs.readFileSync(dir + 'Equip.module.scss', 'utf8');
    expect(eq.split('\n').filter(l => l.indexOf('.status {') === 0)[0]).toMatch(/font-style: normal;/);
    expect(eq).not.toMatch(/\.row\[data-on='1'\] \{[^}]*padding/);
  });
  it('uses one font family token, not a hard-coded face', () => {
    for (const { f, css } of sheets) { expect([f, /font-family:\s*['"]Avenue /.test(css)]).toEqual([f, false]); }
  });
  it('keeps primary buttons flat: no gradient or inset gloss on .btnCitrus, .primary-button or .cwYes, no sheen layer on .btn (1.17.12)', () => {
    for (const { f, css } of sheets) {
      const glossy = css.split('\n').filter(l => /\.(btnCitrus|primary-button|cwYes)\b[^{]*\{[^}]*(gradient|inset)/.test(l) || /\.site \.btn::(before|after) \{ content/.test(l));
      expect([f, glossy]).toEqual([f, []]);
    }
  });
  it('has no square or framed photos (1.17.13 photo cards replace 1.17.2 / 1.17.3)', () => {
    for (const { f, css } of sheets) {
      const square = css.split('\n').filter(l => /\.(kbCard|kbBtn|kbImg|artTile|artPhoto|photo-card|photo-img|diningStrip img)\b[^{]*\{[^}]*border-radius:\s*0\s*(!important)?\s*;/.test(l));
      expect([f, square, /\$photoEdge/.test(css)]).toEqual([f, [], false]);
    }
  });
  it('draws every button as a 44px pill that scales to .96 when pressed (1.17.13)', () => {
    const site = sheets[0].css; const ref = sheets[2].css;
    const rule = (css: string, sel: string): string => (css.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    for (const r of [rule(site, '.site .btn { min-height'), rule(site, '.cwYes { background'), rule(site, '.cwSkip { border'), rule(site, '.sheetFoot .btn {'), rule(ref, '.primary-button { height'), rule(ref, '.secondary-button { height')]) {
      expect([r, /border-radius:\s*999px/.test(r), /(min-)?height:\s*44px/.test(r)]).toEqual([r, true, true]);
    }
    expect(site).toContain('.site .btn:active:not(:disabled) { transform: scale(.96); }');
    expect(site).toContain('.sheetFoot .btn:active:not(:disabled) { transform: scale(.96); }');
    expect(ref).toMatch(/\.primary-button:active:not\(:disabled\)[^{]*\{ transform: scale\(\.96\); \}/);
    expect(/\.iconBtn, \.site \.iconBtn[^{]*\{[^}]*border-radius: 50% !important/.test(site)).toBe(true);
  });
  it('loads the brand faces through the two font tokens only', () => {
    const portal = sheets[1].css;
    expect(portal).toMatch(/--av-font: Manrope, [^;]*sans-serif;/);
    expect(portal).toMatch(/--av-heading-font: Fraunces, Georgia, [^;]*serif;/);
    for (const { f, css } of sheets) { expect([f, (css.match(/font-family:\s*['"]?(Fraunces|Manrope)/g) || [])]).toEqual([f, []]); }
  });
  it('applies hover styles only where hovering exists', () => {
    for (const { f, css } of sheets) {
      const loose = css.split('\n').filter(l => l.indexOf(':hover') >= 0 && l.indexOf('(hover: hover)') < 0);
      expect([f, loose]).toEqual([f, []]);
    }
  });
  it('checklist tables (developer, 3 Dec 2026): compact, small square answers, 36px send, stacked rows under 600px, nothing under 12px', () => {
    const css: string = fs.readFileSync(dir + 'ChecklistTable.module.scss', 'utf8');
    expect((css.match(/font-size:\s*\d+px/g) || []).filter(d => parseInt(d.replace(/\D/g, ''), 10) < 12)).toEqual([]);
    expect(/\.send \{[^}]*height: 36px;[^}]*border-radius: 999px/.test(css)).toBe(true);           // pill, smaller than the 44px rule: recorded exception
    expect(/\.opt \{[^}]*min-height: 32px/.test(css)).toBe(true);
    expect(/input \{ appearance: none;[^}]*width: 16px; height: 16px/.test(css)).toBe(true);           // small square boxes like the document
    expect(/@media \(max-width: 600px\) \{[\s\S]*\.table thead \{ display: none; \}[\s\S]*\.opt \{ min-height: 36px/.test(css)).toBe(true);
    expect(/\.bar \{ position: sticky; top: var\(--bar-h, 0px\);/.test(css)).toBe(true);   // under the portal's sticky top bar
    expect((css.match(/:hover/g) || []).length).toBe((css.match(/@media \(hover: hover\)/g) || []).length * 2);   // both hovers sit in the one hover block
    const info: string = fs.readFileSync(dir + 'OnboardingInfo.module.scss', 'utf8');
    expect(/@media \(max-width: 600px\)[\s\S]*\.table thead \{ display: none; \}/.test(info)).toBe(true);
  });
  it('1.17.26 the Flavors logo is in the sidebar, the tablet/phone top bar and the page head; white only over the phone Home photo', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const tsx: string = read('AvenuePortal.tsx');
    const aside: string = tsx.slice(tsx.indexOf('<aside className={r.sidebar}'), tsx.indexOf('</aside>'));
    const bar: string = tsx.slice(tsx.indexOf('<header className={wide ? r.topbar : s.topbar}>'), tsx.indexOf('</header>'));
    expect(aside).toMatch(/<FacilityLogo place="side"/);
    expect(bar).toMatch(/<FacilityLogo place="bar" title=/);          // coloured, on the light bar
    expect(bar).toMatch(/<FacilityLogo place="bar" white decorative/); // white twin for the photo
    expect(bar).toMatch(/s\.logoStack/);                               // the Avenue mark stays beside it
    expect((tsx.match(/<SiteEyebrow /g) || []).length).toBe(2);          // page head on every page, and on Join
    expect(read('RefUi.tsx')).toMatch(/<Media src=\{props\.white \? facilityLogoWhite : facilityLogo\} size="logo"/);
    // White is shown only under the phone + hero selector (the bar over the Home photo), never at mid.
    const site: string = read('Site.module.scss');
    const whiteOn: string[] = site.split('\n').filter(l => /(logoOnDark|\[data-variant='white'\])[^{]*\{[^}]*opacity: 1/.test(l));
    expect(whiteOn.length).toBe(2);
    for (const l of whiteOn) { expect(l).toMatch(/^\.site\[data-size='phone'\]\[data-hero='top'\] /); expect(l).not.toMatch(/mid/); }
    expect(site).toMatch(/^\.facStack > \[data-variant='white'\] \{ opacity: 0; \}/m);
  });
  it('client feedback 3 Dec 2026: logo with nothing behind it, Open calendar rows and the next-reservation text can shrink, clash note is not a box', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const rule = (css: string, sel: string): string => (css.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    expect(rule(read('Media.module.scss'), ".media[data-m='logo']")).toMatch(/aspect-ratio: 1703 \/ 279; border-radius: 0; background: none;/);
    expect(rule(read('Ref.module.scss'), '.app-shell .sidebar .workspace-switch {')).toMatch(/background: none; border: 0;/);
    const site = read('Site.module.scss');
    expect(rule(site, '.site .openDay {')).toMatch(/grid-template-columns: 120px minmax\(0, 1fr\) 16px;/);
    expect(rule(site, '.openDay span {')).toMatch(/min-width: 0;/);
    expect(rule(site, '.nextResText {')).toMatch(/min-width: 0;/);
    expect(rule(site, '.nextRes {')).toMatch(/border-radius: 16px;/);
    expect(rule(site, '.clash {')).not.toMatch(/background|border-radius/);
    expect(rule(site, '.site .heroActs .btn.btnCitrus {')).not.toMatch(/gradient|inset/);
  });
});
