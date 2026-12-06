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
    expect(rule(site, '.avFootBrand {')).toMatch(/min-width: 0;/);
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
  it('1.17.26 the Flavors logo is in the sidebar and the tablet/phone top bar only (never a page head); white only over the phone Home photo', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const tsx: string = read('AvenuePortal.tsx');
    const aside: string = tsx.slice(tsx.indexOf('<aside className={r.sidebar}'), tsx.indexOf('</aside>'));
    const bar: string = tsx.slice(tsx.indexOf('<header className={wide ? r.topbar : s.topbar}>'), tsx.indexOf('</header>'));
    expect(aside).toMatch(/<FacilityLogo place="side"/);
    expect(bar).toMatch(/<FacilityLogo place="bar" decorative title=/);          // coloured, on the light bar
    expect(bar).toMatch(/<FacilityLogo place="bar" tone="white" decorative/); // white twin for the photo
    expect(/SiteEyebrow|shellMark|shell-wordmark/.test(tsx + read('RefUi.tsx'))).toBe(false); // 1.17.34: no page-head logo anywhere; the sidebar (wide) or the top bar (tablet, phone) carries the one Flavors logo
    expect(tsx).toMatch(/\{!wide && <button type="button" className=\{s\.brand\}/);
    expect(read('RefUi.tsx')).toMatch(/variant === 'mark' \? brandMarkF : tone === 'white' \? facilityLogoWhite : facilityLogo/);
    // White is shown only under the phone + hero selector (the bar over the Home photo), never at mid.
    const site: string = read('Site.module.scss');
    const whiteOn: string[] = site.split('\n').filter(l => /(logoOnDark|\[data-tone='white'\])[^{]*\{[^}]*opacity: 1/.test(l));
    expect(whiteOn.length).toBe(1);
    for (const l of whiteOn) { expect(l).toMatch(/^\.site\[data-size='phone'\]\[data-hero='top'\] /); expect(l).not.toMatch(/mid/); }
    expect(site).toMatch(/^\.facStack > \[data-tone='white'\] \{ opacity: 0; \}/m);
  });
  it('client feedback 3 Dec 2026: logo with nothing behind it, the next-reservation text can shrink, clash note is not a box', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const rule = (css: string, sel: string): string => (css.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    expect(rule(read('Media.module.scss'), ".media[data-m='logo']")).toMatch(/aspect-ratio: 1703 \/ 279; border-radius: 0; background: none;/);
    const site = read('Site.module.scss');
    expect(rule(site, '.nextResText {')).toMatch(/min-width: 0;/);
    expect(rule(site, '.nextRes {')).toMatch(/border-radius: 16px;/);
    expect(rule(site, '.clash {')).not.toMatch(/background|border-radius/);
    expect(rule(site, '.site .heroActs .btn.btnCitrus {')).not.toMatch(/gradient|inset/);
  });
  it('1.17.27 Home hero (developer, 4 Dec: "too dark"): a left-to-right scrim under the copy only; phone darkens from the bottom; white text stays 4.5:1 over a white photo', () => {
    const ref = sheets[2].css;
    const lumOf = (c: number[]): number => { const l = c.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
    const onWhite = (rgb: number[], a: number): number => lumOf(rgb.map(v => v * a + 255 * (1 - a)));
    const rules = ['.hero .hero-scrim {', "[data-size='mid'] .hero .hero-scrim {", "[data-size='phone'] .hero .hero-scrim {"].map(sel => ref.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    // Desktop: dark under the copy (left half), clear by 76 %, so the right of the photo is not darkened.
    expect(rules[0]).toMatch(/linear-gradient\(90deg, rgba\(15, 23, 28, \.72\) 0, rgba\(15, 23, 28, \.68\) 50%, rgba\(15, 23, 28, 0\) 76%\)/);
    expect(ref).toMatch(/\[data-size='wide'\] \.hero \.hero-copy \{ max-width: 736px;/);
    // Tablet: the copy runs to 77 % of the photo, so the dark part runs to 80 %.
    expect(rules[1]).toMatch(/rgba\(15, 23, 28, \.68\) 80%/);
    // Phone: from the bottom under the copy (.72 up to the greeting at 382 px), plus a short top band behind the white bar logo (4 Dec: 1.0:1 without it).
    expect(rules[2]).toMatch(/linear-gradient\(0deg, rgba\(15, 23, 28, \.82\) 0, rgba\(15, 23, 28, \.68\) 240px, rgba\(15, 23, 28, 0\) 300px\)/);
    expect(rules[2]).toMatch(/linear-gradient\(180deg, rgba\(15, 23, 28, \.6\) 0, rgba\(15, 23, 28, \.6\) 40px, rgba\(15, 23, 28, 0\) 84px\)/);
    expect((1.05) / (onWhite([15, 23, 28], 0.6) + 0.05)).toBeGreaterThanOrEqual(4.5);
    expect(ref).toMatch(/\.hero \.hero-copy h1, \.hero \.hero-copy p \{ text-shadow: 0 1px 12px rgba\(0, 0, 0, \.35\); \}/);
    // The lightest scrim behind any line of copy is .68: white text on it over a white photo.
    expect((1.05) / (onWhite([15, 23, 28], 0.68) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
  it('1.17.27 buttons: the secondary on the photo is solid white with dark text; the secondary elsewhere has a 3:1 teal edge', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    const onPhoto = rule('.site .heroActs .btn.heroBtn2 {');
    expect(onPhoto).toMatch(/background: #fff; color: #14262e; border: 1px solid #fff;/);
    expect(onPhoto).not.toMatch(/none|transparent|rgba/);
    expect(rule('.site .heroActs .btn.btnCitrus {')).toMatch(/background: #c9a24d !important;.*color: #14262e !important;/);
    expect(rule('.site .btn { min-height')).toMatch(/border: 1px solid #0f4c5c; border-radius: 999px; background: #fff; color: #0f4c5c;/);
    expect(rule("[data-size='phone'] .btn:not(.btnCitrus) {")).toMatch(/background: #fff;/);
  });
  it('1.17.27 Home: the photo is full width at a normal height (460 / 380 / 320), no scroll cue; title 52/60 (44/52 tablet, 36/44 phone), the client line 18/28 (17/26 phone); stacked buttons on phone', () => {
    const ref = sheets[2].css; const site = sheets[0].css;
    expect(ref).toContain("[data-size='wide'] .hero { min-height: 0; height: 460px; }");
    expect(ref).toContain("[data-size='mid'] .hero { height: 380px; }");
    expect(ref).toContain("[data-size='phone'] .hero { min-height: 0; height: 320px; }");
    expect(ref).not.toMatch(/100svh|--hero-h|hero-cue/);
    expect(ref).toMatch(/\[data-size='wide'\] \.hero \{[^}]*margin: -32px -35px 0;/); // flush with the sidebar edge and the screen edge
    expect(ref).toContain('.hero { border-radius: 0 !important; }');
    expect(ref).toContain('.hero .hero-copy h1 { font-size: 52px; line-height: 60px;');
    expect(ref).toContain("[data-size='mid'] .hero .hero-copy h1 { font-size: 44px; line-height: 52px; }");
    expect(ref).toContain("[data-size='phone'] .hero .hero-copy h1 { font-size: 36px; line-height: 44px;");
    expect(ref).toContain('.hero .hero-copy p:not(.hero-greet) { font-size: 18px; line-height: 28px; font-weight: 500; color: #fff; max-width: 640px; }');
    expect(ref).toContain("[data-size='phone'] .hero .hero-copy p:not(.hero-greet) { font-size: 17px; line-height: 26px; max-width: none; }");
    expect(site).toContain(".site[data-size='phone'] .heroActs { flex-direction: row; flex-wrap: nowrap; gap: 8px; }");
    expect(site).toMatch(/\.site\[data-size='phone'\] \.heroActs \.btn \{ flex: 1 1 0; min-width: 0; width: auto; min-height: 44px;/);
  });
  it('1.17.27 Home below the photo: four client columns split by hairlines (2 x 2 off desktop), two equal columns, seven day tiles, a slim alert row', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || ''); // the last one wins
    expect(rule('.pillars {')).toMatch(/grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
    expect(rule('.pillars > li {')).toMatch(/min-width: 0;.*border-left: 1px solid #e6ebee;/);
    expect(rule('.pillars > li {')).not.toMatch(/background|border-radius|box-shadow/);
    expect(rule(".site:not([data-size='wide']) .pillars {")).toMatch(/repeat\(2, minmax\(0, 1fr\)\)/);
    expect(site).toContain(".site[data-size='wide'] .homeGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }");
    expect(rule('.weekTiles {')).toMatch(/repeat\(7, minmax\(0, 1fr\)\)/);
    expect(rule('.site .weekTile {')).toMatch(/border: 1px solid #e6ebee; border-radius: 16px; background: #fff;/);
    expect(rule(".site[data-size='phone'] .weekTiles {")).toMatch(/overflow-x: auto;/);
    // Developer, 4 Dec: compact day tiles like the Reservations date strip (84 px tall, 68 px on phone), equal heights; link 8-12 px under the status.
    expect(rule('.site .weekTile {')).toMatch(/height: 84px; min-height: 0;/);
    expect(rule('.weekTile b {')).toMatch(/font-size: 22px; line-height: 28px;/);
    expect(rule('.weekTile small {')).toMatch(/font-size: 12px;/);
    expect(rule('.weekTile span {')).toMatch(/white-space: nowrap;/);
    expect(rule(".site[data-size='phone'] .weekTiles {")).toMatch(/grid-auto-columns: 68px;/);
    expect(rule('.site .pillarLink {')).toMatch(/margin-top: 0;/);
    expect(rule('.site .attn4 > div {')).toMatch(/min-height: 52px; padding: 4px 4px 4px 12px;/);
    expect(sheets[2].css).toContain('.sidebar .brand-home .facility-logo { width: 192px; max-width: none; }');
  });
  it('1.17.30 logo by background: one BrandLogo component (tone, variant), white only over a photo, the F mark in the rail (the splash shows Avenue), readable sizes', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const tsx: string = read('AvenuePortal.tsx');
    const ui: string = read('RefUi.tsx');
    expect(ui).toMatch(/export function BrandLogo\(props: \{ tone\?: 'color' \| 'white'; variant\?: 'wordmark' \| 'mark'/);
    expect(ui).not.toMatch(/filter:/);
    expect(tsx).toMatch(/\{rail\s*\? <FacilityLogo place="rail" variant="mark"/);
    // White appears only in the top bar twin (shown over the phone Home photo); every other FacilityLogo or BrandLogo is colour.
    const whites: string[] = (tsx + read('CalendarView.tsx') + read('BookFlow.tsx') + read('NoticesView.tsx') + ui).match(/tone="white"/g) || [];
    expect(whites.length).toBe(1); // the footer's white wordmark is in SiteFooter.tsx (its own test)
    const ref: string = sheets[2].css;
    expect(ref).toMatch(/\.facility-logo\[data-place='rail'\] \{ width: 40px;/);
    expect(ref).toMatch(/\[data-size='phone'\] \.facility-logo\[data-place='bar'\] \{ width: (1[5-9]\d|[2-9]\d\d)px; \}/);
    expect(ref).toMatch(/\.sidebar \.brand-home \.facility-logo \{ width: (19\d|[2-9]\d\d)px;/);
  });
  it('1.17.27 the Flavors logo is the top of every page; the Avenue logo appears only in the footer brand column', () => {
    const tsx: string = fs.readFileSync(dir + 'AvenuePortal.tsx', 'utf8');
    const top: string = tsx.slice(tsx.indexOf('<aside className={r.sidebar}'), tsx.indexOf('</header>'));
    const foot: string = fs.readFileSync(dir + 'SiteFooter.tsx', 'utf8');
    expect(top).toMatch(/data-testid="sidebar-logo"[\s\S]*<FacilityLogo place="side"/);
    expect(top).toMatch(/<FacilityLogo place="bar" decorative title=/);
    // No Avenue image anywhere in the sidebar, top bar or page heads; exactly one, in the footer, after "Powered by".
    expect(/brandLogoOnLight|brandLogoOnDark|brandMark|alt="Avenue"/.test(top)).toBe(false);
    expect(foot).toMatch(/<img className=\{s\.avFootLogo\} src=\{brandLogoOnDark\} alt="Avenue" \/>/); // the footer's one Avenue logo, in the brand column
    const avenueImgs: string[] = tsx.match(/src=\{brandLogo(OnLight|OnDark)\}/g) || [];
    expect(avenueImgs.length).toBe(1); // the splash only (the footer's is in SiteFooter.tsx, see the 1.17.33 test); and the initial loading splash, which shows Avenue's branding (developer, 4 Dec)
    expect(tsx).toMatch(/className=\{s\.splash\}[^>]*><img src=\{brandLogoOnDark\} alt="Avenue"/);
    expect(fs.readFileSync(dir + 'RefUi.tsx', 'utf8')).not.toMatch(/brandLogoOn|alt="Avenue"/); // RefUi uses only the Flavors mark (brandMarkF)
  });

  it('1.17.27 Open calendar: equal day columns over 24 hours, windows sized by length (no absolute positioning), text columns that can shrink', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
    expect(rule('.ocWeek {')).toMatch(/grid-template-columns: 48px repeat\(7, minmax\(0, 1fr\)\);/);
    expect(rule('.ocAxis, .ocCol {')).toMatch(/height: 672px; display: flex; flex-direction: column; min-width: 0;/);
    expect(rule('.site .ocWin {')).toMatch(/flex: 1 1 0; min-height: 0; overflow: hidden;/);
    expect(site.split('\n').filter(l => /^\.(site )?\.?oc/.test(l)).join('\n')).not.toMatch(/position: absolute/);
    expect(rule('.ocList > li {')).toMatch(/grid-template-columns: 12px minmax\(0, 1fr\) auto;/);
  });
  it('1.17.27 Home filled out: resource tiles in style A (radius 16, 200 / 180 px, three equal columns, a sideways strip on phone), hairline rows, no boxes', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
    expect(rule('.spaceTiles {')).toMatch(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(rule('.site .spaceTile {')).toMatch(/height: 200px;.*border-radius: 16px; overflow: hidden;/);
    expect(rule(".site[data-size='phone'] .spaceTile {")).toMatch(/height: 180px;/);
    expect(rule(".site[data-size='phone'] .spaceTiles {")).toMatch(/grid-auto-flow: column;.*overflow-x: auto;/);
    expect(rule('.spaceTag {')).toMatch(/align-self: end; justify-self: end;/);
    expect(rule('.spaceFade {')).toMatch(/linear-gradient\(0deg/);
    expect(rule('.homeRows > li {')).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto;.*border-bottom: 1px solid #e6ebee;/);
    expect(rule('.homeRowText {')).toMatch(/min-width: 0;/);
    const homeRules: string = site.split('\n').filter(l => /^\.(site )?\.?(space|homeRow|planB|planF|upList|nextResRow)/.test(l)).join('\n');
    expect(homeRules).not.toMatch(/position: absolute|box-shadow/);
    expect(rule('.homeRows {')).not.toMatch(/background|border-radius/);
    expect(rule('.planBlock {')).not.toMatch(/background|border|border-radius/);
  });
  it('1.17.27 nothing overrides the hero scrim (two older !important layers had silently replaced it)', () => {
    for (const sh of sheets) { expect(sh.css).not.toMatch(/hero-scrim[^{]*\{[^}]*!important/); }
  });

  it('1.17.27 tablet top bar never pushes the avatar off the page: logo 122px at mid width, links can shrink and scroll inside the bar', () => {
    expect(sheets[2].css).toMatch(/\[data-size='mid'\] \.facility-logo\[data-place='bar'\] \{ width: 122px; \}/);
    expect(sheets[0].css).toMatch(/\n {2}\.links \{ gap: 0; min-width: 0; overflow-x: auto;/);
  });
  it('1.17.29 tablet top bar (4 Dec audit): links scroll under faded edges with room clear of the fade; More is shown only at mid width, never shrinks', () => {
    const site: string = sheets[0].css;
    expect(site).toMatch(/\n {2}\.links \{ padding: 0 24px 0 8px; -webkit-mask-image: linear-gradient\(90deg, transparent 0, #000 8px, #000 calc\(100% - 24px\), transparent 100%\);/);
    expect(site).toMatch(/\n\.linkMore \{ display: none; \}/);
    expect(site).toMatch(/\n {2}\.linkMore \{ display: block; flex: none;[^}]*white-space: nowrap;/);
  });
  it('1.17.29 one date picker at every size: Book uses the straight DateStrip on phone too, never the curved wheel', () => {
    const book: string = fs.readFileSync(dir + 'BookFlow.tsx', 'utf8');
    expect(book).not.toMatch(/<DateArc\b/);
    // Part 2 (5 Dec 2026): the form's own month row (month arrows, calendar) is the strip's head at every size.
    expect(book).toMatch(/<DateStrip [^\n]*hideHead \/>/);   // [^\n]: the props hold arrow functions, so [^>] would stop early
    expect(sheets[0].css).toMatch(/\[data-size='phone'\] \.bkSide \.bkDateHead \.bkLabel \{ margin: 0; \}/);
  });
  it('1.17.34 footer: one Avenue logo in the brand column, no Flavors logo, nothing Avenue in the bottom row, no More links pill, every link a known tab, no "booking"', () => {
    const foot: string = fs.readFileSync(dir + 'SiteFooter.tsx', 'utf8');
    const tsx: string = fs.readFileSync(dir + 'AvenuePortal.tsx', 'utf8');
    const top: string = foot.slice(foot.indexOf('avFootTop'), foot.indexOf('avFootBase'));
    const base: string = foot.slice(foot.indexOf('avFootBase'));
    expect(top).toMatch(/<img className=\{s\.avFootLogo\} src=\{brandLogoOnDark\} alt="Avenue" \/>/);
    expect(/FacilityLogo|brandMarkF/.test(foot)).toBe(false);
    expect(/alt="Avenue"|brandLogo|Powered by/.test(base)).toBe(false);
    expect((foot.match(/alt="Avenue"/g) || []).length).toBe(1);
    expect(foot + tsx).not.toMatch(/More links|footMore|moreRow/);
    expect(foot).toMatch(/B Street HQ/);
    expect(tsx).toMatch(/<SiteFooter [^>]*allow=\{allow\}/); // inactive members: the nav filter
    expect(foot).toMatch(/tabOn\(l\.tab, props\.isDemo\) && props\.allow\(l\.tab\)/);
    const known: string[] = ((tsx.match(/export type TabKey = ([^;]+);/) || ['', ''])[1].match(/'(\w+)'/g) || []).map((x: string) => x.replace(/'/g, ''));
    const used: string[] = (foot.slice(foot.indexOf('FOOT_GROUPS'), foot.indexOf('siteCity')).match(/tab: '(\w+)'/g) || []).map((x: string) => x.slice(6, -1));
    expect(used.length).toBeGreaterThan(6);
    for (const k of used) { expect([k, known.indexOf(k) >= 0]).toEqual([k, true]); }
    for (const a of (foot.match(/anchor: 'policy-(\w+)'/g) || [])) { expect(fs.readFileSync(dir + 'PoliciesView.tsx', 'utf8')).toContain(`id: '${a.slice(a.indexOf('policy-') + 7, -1)}'`); }
    expect(/booking/i.test(foot)).toBe(false);
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
    expect(rule(".avFootTop {")).toMatch(/repeat\(3, minmax\(0, 1fr\)\)/);
    expect(rule(".site[data-size='mid'] .avFootTop {")).toMatch(/repeat\(2, minmax\(0, 1fr\)\)/);
    expect(rule(".site[data-size='phone'] .avFootTop {")).toMatch(/repeat\(2, minmax\(0, 1fr\)\)/);
    expect(rule(".site .avFoot .avFootLink {")).toMatch(/font-size: 15px; line-height: 24px;/);
    expect(rule(".site .siteFooter.avFoot {")).toMatch(/margin: auto 0 0;/); // sits at the bottom of short pages
    expect(rule(".site[data-size='phone'] .siteFooter.avFoot {")).toMatch(/var\(--tab-h\) \+ 16px \+ env\(safe-area-inset-bottom/);
  });
});
