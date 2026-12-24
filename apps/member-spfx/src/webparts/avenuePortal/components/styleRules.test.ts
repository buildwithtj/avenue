// Style rules from docs/MEMBER_PORTAL_AUDIT_AND_UI_PLAN.md (phases 0-1), checked on the source stylesheets.
// ponytail: a regex check, not a CSS parser; good enough for these rules (each :hover rule is written on its media line).
// Jest runs under Node; the project tsconfig has no Node types, so fs and cwd come through the global require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir = cwd() + '/src/webparts/avenuePortal/components/';
// Locked components (developer, 8 Dec 2026): the blocks between LOCKED-BEGIN and LOCKED-END keep their shipped look and are not checked.
const unlocked = (s: string): string => s.replace(/\/\/ LOCKED-BEGIN[\s\S]*?\/\/ LOCKED-END/g, '');
const sheets = ['Site.module.scss', 'AvenuePortal.module.scss', 'Ref.module.scss'].map(f => ({ f, css: unlocked(fs.readFileSync(dir + f, 'utf8')) }));

describe('stylesheet rules', () => {
  it('never squeezes the font (no font-stretch)', () => {
    for (const { f, css } of sheets) { expect([f, /font-stretch\s*:/.test(css)]).toEqual([f, false]); }
  });
  it('has no text smaller than 12px (developer, 7 Dec 2026: the phone tab label is 13px, so the 11px exception is gone)', () => {
    for (const { f, css } of sheets) {
      const small = (css.match(/font-size:\s*\d+(\.\d+)?px/g) || []).filter((d: string) => parseFloat(d.replace(/[^\d.]/g, '')) < 12);
      expect([f, small]).toEqual([f, []]);
    }
  });
  it('keeps the phone tab bar compact: one --tab-h of 56px; 7 Dec 2026 capsule labels 13px on one line, only the open tab named (320ms reshape)', () => {
    const site = sheets[0].css;
    expect((site.match(/--tab-h:\s*[^;]+;/g) || []).filter(d => d.indexOf('0px') < 0)).toEqual(['--tab-h: 56px;']);
    const span: string = site.split('\n').filter(l => l.indexOf('.capTab span {') === 0)[0] || '';
    expect(span).toMatch(/max-width: 0; opacity: 0;[^}]*white-space: nowrap;[^}]*font-size: 13px;/);
    expect(span).toMatch(/transition: max-width 320ms/);
    expect(site).toMatch(/^\.capOn span \{ max-width: min\(130px, calc\(100vw - 260px\)\); opacity: 1;/m);
    expect(site).not.toMatch(/\.tabbar|\.tabOn|\.tabInk/);
  });
  it('renders photos only through the Media slot: no img or photo rule elsewhere, nothing absolute, sized boxes (1.17.17)', () => {
    // Every stylesheet in the folder except the slot's own. Allowed img lines: the brand logo on the loading splash and the
    // phone safety cap (max-width only). Photo-ish class names (img/photo/bleed) may not be styled outside Media.
    const all: string[] = fs.readdirSync(dir).filter((f: string) => /\.scss$/.test(f) && f !== 'Media.module.scss');
    const allowed = [/\[data-(rvp|parallax)[^{]* img \{/, /^\s*img \{ width: min\(260px, 60vw\); animation: fade/, /:where\(img, svg, video, canvas, table\) \{ max-width: 100%; \}/];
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
    expect(rule(eq, '.name {')).toMatch(/overflow-wrap: anywhere;/); // 7 Dec 2026 (all pages): long names wrap, never cut
    expect(rule(eq, '.name {')).not.toMatch(/white-space: nowrap/);
    expect(rule(eq, '.add {')).toMatch(/width: 44px; height: 44px; flex: none;/);
    const site = read('Site.module.scss');
    expect(rule(site, '.mbBlockMain {')).toMatch(/min-width: 0;/);
    expect(rule(site, '.avFootBrand {')).toMatch(/min-width: 0;/);
    const ds = read('DateSelect.module.scss');
    expect(rule(ds, '.tile {')).toMatch(/flex: 0 0 var\(--tile-w\); width: var\(--tile-w\); height: var\(--tile-h\);/);
    expect(ds).toContain('.track { --tile-w: 64px; --tile-h: 72px;'); // 7 Dec 2026: 13 + 24 + 13 text, gaps, padding and border make 66px, so a 64px tile clipped the time on phone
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
    // 7 Dec 2026: the press is ONE central rule (see the next test); no per-class scale is left to double it.
    expect(site).not.toMatch(/\.site \.btn:active:not\(:disabled\) \{ transform: scale/);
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
  it('checklists (developer, 7 Dec 2026, supersedes the 3 Dec small-box exception; 8 Dec tick boxes): 44px pill buttons, 44px+ answer boxes, one section at a time, nothing under 12px', () => {
    const css: string = fs.readFileSync(dir + 'ChecklistTable.module.scss', 'utf8');
    const ref: string = fs.readFileSync(dir + 'Ref.module.scss', 'utf8');
    expect((css.match(/font-size:\s*\d+px/g) || []).filter(d => parseInt(d.replace(/\D/g, ''), 10) < 12)).toEqual([]);
    expect(/\.send, \.back \{[^}]*height: 44px;[^}]*border-radius: 999px/.test(css)).toBe(true);   // Back and Next are 44px pills
    expect(/\.opt \{[^}]*min-height: 44px/.test(css)).toBe(true);
    expect(/\.face \{[^}]*width: 44px; height: 44px/.test(css)).toBe(true);                         // faces keep 44px targets
    expect(/\.items \.noteIn \{[^}]*max-width: 480px; margin-left: calc\(32px \+ 8px\);[^}]*height: 36px;[^}]*font-size: 13px; line-height: 20px;/.test(css)).toBe(true);   // 9 Dec 2026: compact notes
    expect(css).not.toMatch(/appearance: none;[^}]*width: 16px/);                                         // the 3 Dec 16px square boxes are gone
    expect(css).toMatch(/\.tickCell \{[^}]*width: 56px; min-height: 56px;/);                       // 8 Dec 2026: the answers are YES / NO tick boxes, 44px+ targets (TickAnswer.test.tsx)
    expect(ref).toMatch(/\.segThumb \{[^}]*transition: transform 240ms cubic-bezier\(\.2, 0, 0, 1\)/);   // other switches: the thumb travels at 240ms
    expect(/\.meter \{[\s\S]*?transition: transform 240ms \$ease/.test(css)).toBe(true);              // the progress bar scales (transform only)
    expect(/@keyframes stageInFwd \{ from \{ opacity: 0; transform: translateX\(32px\); \}/.test(css)).toBe(true);
    expect(css).toMatch(/\.enterFwd \{ animation: stageInFwd 320ms cubic-bezier\(\.05, \.7, \.1, 1\)/);   // section change: 320ms enter curve
    expect(css).toMatch(/\.leaveFwd \{ animation: stageOutFwd 180ms cubic-bezier\(\.3, 0, \.8, \.15\)/);  // exit curve
    expect(/\.faces\[data-chosen='1'\] \.face \{ opacity: \.45; \}/.test(css)).toBe(true);           // the others settle to .45
    expect(/\.face \{[^}]*transform: scale\(\.9\)/.test(css) && /\.face\[aria-pressed='true'\] \{ transform: scale\(1\); opacity: 1; \}/.test(css)).toBe(true);
    expect(/\.faceRing \{[^}]*transform: translateX\(calc\(var\(--i\) \* 52px\)\); transition: transform 240ms/.test(css)).toBe(true);   // the ring travels by transform
    expect(/@media \(max-width: 600px\) \{[\s\S]*\.table thead \{ display: none; \}/.test(css)).toBe(true);
    expect((css.match(/:hover/g) || []).length).toBe((css.match(/@media \(hover: hover\)/g) || []).length * 3);   // all three hovers sit in the one hover block
    const info: string = fs.readFileSync(dir + 'OnboardingInfo.module.scss', 'utf8');
    expect(/@media \(max-width: 600px\)[\s\S]*\.table thead \{ display: none; \}/.test(info)).toBe(true);
  });
  it('the press animation is one central rule for every tappable: scale .96 over 140ms, touch-action manipulation, off under reduced motion (7 Dec 2026)', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    expect(site).toMatch(/\$tappable: "button, a\[href\], \[role='button'\], \[role='radio'\], \[role='tab'\], \[role='menuitem'\], \[role='switch'\], \[role='slider'\], summary, label:has\(> input\[type='radio'\]\), label:has\(> input\[type='checkbox'\]\)";/);
    expect(site).toContain("transition: scale 140ms cubic-bezier(.2, 0, 0, 1); }");
    expect(site).toMatch(/:active:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ scale: var\(--press, \.96\); animation: pressIn 140ms cubic-bezier\(\.2, 0, 0, 1\); \}/);
    expect(site).toContain('@keyframes pressIn { from { scale: 1; } to { scale: var(--press, .96); } }');
    // 22 Dec 2026: a wide control must not shrink away from the pointer (the click was lost)
    expect(site).toMatch(/:where\(summary\):active[^{]*\{ scale: none; animation: none; opacity: \.7; \}/);
    expect(site).toMatch(/button, a, \[role='button'\], input, select, textarea, summary, \[role='radio'\][^{]*\{ touch-action: manipulation; \}/);
    // the off-switch: the OS setting and the portal's own [data-motion='reduce']
    expect(site).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*:where\(#\{\$tappable\}\) \{ transition: none; \}\s*:where\(#\{\$tappable\}\):active:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ scale: none; animation: none; \}/);
    expect(site).toContain("[data-motion='reduce'] :where(#{$tappable}):active:not(:disabled):not([aria-disabled='true']) { scale: none; animation: none; }");
    // no component keeps its own scale-on-press (it would double the central one)
    for (const { f, css } of sheets) { expect([f, /:active[^{}]*\{[^}]*transform:\s*[^;}]*scale\(\.\d/.test(css)]).toEqual([f, false]); }
    // iOS needs a touch listener for :active
    const portal: string = fs.readFileSync(dir + 'AvenuePortal.tsx', 'utf8');
    expect(portal).toContain("'--press', String(1 - 8 / el.offsetWidth)");
    expect(portal).toMatch(/addEventListener\('touchstart', noop, \{ passive: true \}\)/);
  });
  it('checklist section change keeps the progress header in view (scroll-margin-top on .wrap)', () => {
    expect(fs.readFileSync(dir + 'ChecklistTable.module.scss', 'utf8')).toMatch(/\.wrap \{ scroll-margin-top:/);
  });
  it('sent state: the sent line and the team are spaced by the shared .ciFlow gap (24px), not a one-off margin', () => {
    const view: string = fs.readFileSync(dir + 'CheckInView.tsx', 'utf8');
    expect(view).toMatch(/<div className=\{s\.ciFlow\} aria-live="polite" aria-label="Checklist already sent">/);
    expect(fs.readFileSync(dir + 'Site.module.scss', 'utf8')).toMatch(/\.ciFlow \{ display: flex; flex-direction: column; gap: 24px/);
  });
  it('Check-In landing (7 Dec 2026): flat reservation block, spaced segmented control, flat team rows, no table borders', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    const css: string = fs.readFileSync(dir + 'ChecklistTable.module.scss', 'utf8');
    const rule = (src: string, sel: string): string => (src.split('\n').filter(l => l.indexOf(sel + ' {') === 0)[0] || '');
    expect(rule(site, '.ciFlow')).toMatch(/flex-direction: column; gap: 24px/);          // root cause of the touching control: no gap in the flow container
    const res: string = rule(site, '.ciResRow');
    expect(res).not.toMatch(/border:\s*[1-9]|border-radius|background:\s*#|box-shadow/);   // no outlined, rounded or tinted box
    expect(res).toMatch(/border-top: 1px solid #e6ebee/);
    const team: string = css.slice(css.indexOf('// Checked-In Team'), css.indexOf('// Plain choices'));
    expect(team).not.toMatch(/border:\s*1px|border-bottom|border-left|border-right|2px solid/);   // hairlines between rows only (border-top), no cell boxes
    expect(team).toMatch(/\.teamList li \{[^}]*border-top: 1px solid \$line/); // the checklist hairline, #d5dbdf as on 6 Dec (9 Dec 2026)
    const view: string = fs.readFileSync(dir + 'CheckInView.tsx', 'utf8');
    expect(view).not.toMatch(/title="Checklist"/);                                         // the h1 is the only heading above Today's Reservation
  });
  it('1.17.26 the Flavors logo is in the sidebar and the tablet/phone top bar only (never a page head); 7 Dec 2026: always the coloured logo (the phone capsule is light)', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const tsx: string = read('AvenuePortal.tsx');
    const aside: string = tsx.slice(tsx.indexOf('<aside className={r.sidebar}'), tsx.indexOf('</aside>'));
    const bar: string = tsx.slice(tsx.indexOf('<header className={wide ? `${r.topbar} ${s.deskTools}` : s.topbar}>'), tsx.indexOf('</header>'));
    expect(aside).toMatch(/<FacilityLogo place="side"/);
    expect(bar).toMatch(/<FacilityLogo place="bar" decorative title=/);          // coloured, on the light bar
    expect(bar).not.toMatch(/tone="white"/); // 7 Dec 2026: the logo sits in a light glass capsule, so no white twin
    expect(/SiteEyebrow|shellMark|shell-wordmark/.test(tsx + read('RefUi.tsx'))).toBe(false); // 1.17.34: no page-head logo anywhere; the sidebar (wide) or the top bar (tablet, phone) carries the one Flavors logo
    expect(tsx).toMatch(/\{!wide && <button type="button" className=\{s\.brand\}/);
    expect(read('RefUi.tsx')).toMatch(/variant === 'mark' \? brandMarkF : tone === 'white' \? facilityLogoWhite : facilityLogo/);
    const site: string = read('Site.module.scss');
    expect(site.split('\n').filter(l => /(logoOnDark|\[data-tone='white'\])[^{]*\{[^}]*opacity: 1/.test(l))).toEqual([]);
    expect(site).not.toMatch(/facStack/);
  });
  it('client feedback 3 Dec 2026: logo with nothing behind it, the next-reservation text can shrink, clash note is not a box', () => {
    const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
    const rule = (css: string, sel: string): string => (css.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    expect(rule(read('Media.module.scss'), ".media[data-m='logo']")).toMatch(/aspect-ratio: 1703 \/ 279; border-radius: 0; background: none;/);
    const site = read('Site.module.scss');
    expect(rule(site, '.nextResText {')).toMatch(/min-width: 0;/);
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
  it('1.17.27 buttons: the secondary on the photo has the 6 Dec colours (white, dark text; developer, 9 Dec 2026) through the glass mixin; the secondary elsewhere has a 3:1 teal edge', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0)[0] || '');
    const onPhoto = rule('.site .heroActs .btn.heroBtn2 {');
    expect(onPhoto).toMatch(/color: #14262e; border: 1px solid #fff; @include liquid-glass\(#fff, #fff, #fff, false, null, 10px\);/);
    // #14262e on the solid white stays far above 4.5:1 whatever the photo.
    const lum = (c: number): number => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const ink = [0x14, 0x26, 0x2e];
    expect(1.05 / (0.2126 * lum(ink[0]) + 0.7152 * lum(ink[1]) + 0.0722 * lum(ink[2]) + 0.05)).toBeGreaterThanOrEqual(4.5);
    expect(rule('.site .heroActs .btn.btnCitrus {')).toMatch(/background: #c9a24d !important;.*color: #14262e !important;/);
    expect(rule('.site .btn { min-height')).toMatch(/border: 1px solid #0f4c5c; border-radius: 999px; background: #fff; color: #0f4c5c;/);
    expect(rule("[data-size='phone'] .btn:not(.btnCitrus) {")).toMatch(/background: #fff;/);
  });
  it('1.17.27 Home: the photo is full width at a normal height (460 / 380 / 320), no scroll cue; title 52/60 (44/52 tablet, 24/32 phone since 8 Dec 2026 option B), the client line 20/28 (15/22 phone); stacked buttons on phone', () => {
    const ref = sheets[2].css; const site = sheets[0].css;
    expect(ref).toContain("[data-size='wide'] .hero { min-height: 0; height: 460px; }");
    expect(ref).toContain("[data-size='mid'] .hero { height: 380px; }");
    expect(ref).toContain("[data-size='phone'] .hero { min-height: 0; height: 368px; }"); // 7 Dec 2026: room for the two stacked hero buttons
    expect(ref).not.toMatch(/100svh|--hero-h|hero-cue/);
    expect(ref).toMatch(/\[data-size='wide'\] \.hero \{[^}]*margin: -32px -32px 0 -12px;/); // 9 Dec 2026 (developer): starts right of the floating sidebar, never under it
    expect(ref).toContain('.hero { border-radius: 0 !important; }');
    expect(ref).toContain('.hero .hero-copy h1 { font-size: 52px; line-height: 60px;');
    expect(ref).toContain("[data-size='mid'] .hero .hero-copy h1 { font-size: 44px; line-height: 52px; }");
    expect(ref).toContain("[data-size='phone'] .hero .hero-copy h1 { font-size: 24px; line-height: 32px;"); // phone Home option B (8 Dec 2026)
    expect(ref).toContain('.hero .hero-copy p:not(.hero-greet) { font-size: 20px; line-height: 28px; font-weight: 500; color: #fff; max-width: 640px; }');
    expect(ref).toContain("[data-size='phone'] .hero .hero-copy p:not(.hero-greet) { font-size: 15px; line-height: 22px; max-width: none; }"); // phone Home option B (8 Dec 2026): body 15/22
    // 7 Dec 2026: each hero label stays on one line (390 and 360): side by side when both fit, else they wrap to full-width rows
    expect(site).toContain(".site[data-size='phone'] .heroActs { flex-direction: row; flex-wrap: wrap; gap: 8px; }");
    expect(site).toMatch(/\.site\[data-size='phone'\] \.heroActs \.btn \{ flex: 1 1 auto; min-width: 0; width: auto; min-height: 44px;[^}]*white-space: nowrap; \}/);
  });
  it('8 Dec 2026 Home below the photo (option B): flat day columns (the four-fact strip removed 9 Dec 2026); the sections are the bento (developer, 8 Dec 2026, supersedes the flat pairs)', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || ''); // the last one wins
    expect(site).not.toMatch(/\.homeFacts/); // 9 Dec 2026 (developer): the facts strip is gone, each fact repeated a section
    expect(site).not.toMatch(/\.homeBlock|\.homePair|\.upList/); // Home bento (8 Dec 2026): no 32px + hairline splits, no pairs
    expect(rule('.weekTiles {')).toMatch(/repeat\(7, minmax\(0, 1fr\)\)/);
    expect(rule(".site[data-size='phone'] .weekTiles {")).toMatch(/grid-auto-columns: 104px; overflow-x: auto;/); // 9 Dec 2026: no overlapping state words on phone
    expect(rule(".site[data-size='phone'] .weekTile {")).toMatch(/padding-left: 0; padding-right: 0;/); // 24 Dec 2026: "2 Reservations" wraps at the space
    expect(rule('.site .weekTile {')).toMatch(/border: 0;[^}]*background: none;/);
    expect(rule('.weekTile b {')).toMatch(/font-size: 18px; line-height: 24px;/); // type one step down (9 Dec 2026)
    expect(rule('.weekTile small {')).toMatch(/font-size: 13px; line-height: 20px;/);
    for (const gone of ['.pillars', '.homeCard', '.homeSecIcon', '.homeSecTitle', '.homeGrid', '.planBar', '.dcReq']) { expect([gone, site.indexOf(gone + ' ') >= 0 || site.indexOf(gone + '{') >= 0]).toEqual([gone, false]); }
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
    // 7 Dec 2026: no white twin any more; every FacilityLogo or BrandLogo here is colour.
    const whites: string[] = (tsx + read('CalendarView.tsx') + read('BookFlow.tsx') + read('NoticesView.tsx') + ui).match(/tone="white"/g) || [];
    expect(whites.length).toBe(0); // the footer's white wordmark is in SiteFooter.tsx (its own test)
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
  it('1.17.27 Home filled out: resource tiles in style A (Option A rail, 9 Dec 2026; on phone a 280 x 200 swipe row), hairline rows, no boxes', () => {
    const site = sheets[0].css;
    const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
    // Option A (developer, 9 Dec 2026): a snapping photo rail, tiles 360px wide (320 tablet), 240px high (200 tablet and phone), radius 12
    expect(rule('.spaceTiles {')).toMatch(/display: flex; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory;.*scrollbar-width: none;/);
    expect(rule('.spaceTiles > li {')).toMatch(/flex: 0 0 360px;.*scroll-snap-align: start;/);
    expect(rule('.site .spaceTile {')).toMatch(/height: 240px;.*border-radius: 12px; overflow: hidden;/);
    expect(rule(".site[data-size='mid'] .spaceTile {")).toMatch(/height: 200px;/);
    expect(rule(".site[data-size='phone'] .spaceTile {")).toMatch(/height: 200px;/);
    expect(rule(".site[data-size='phone'] .spaceTiles {")).toMatch(/grid-auto-flow: column; grid-auto-columns: 280px; overflow-x: auto; scroll-snap-type: x mandatory;.*scrollbar-width: none;/);
    expect(rule('.spaceTag {')).toMatch(/align-self: end; justify-self: end;/);
    expect(rule('.spaceFade {')).toMatch(/linear-gradient\(0deg/);
    expect(rule('.homeRows > li {')).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto;/);
    expect(rule('.homeRows > li + li {')).toMatch(/border-top: 1px solid #e6ebee;/);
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
  it('8 Dec 2026 (locked): Make a Reservation uses DateArc on a phone (the locked wheel) and the straight DateStrip on tablet and desktop', () => {
    const book: string = fs.readFileSync(dir + 'BookFlow.tsx', 'utf8');
    expect(book).toMatch(/size === 'phone'\s*\? <div className=\{s\.bkDateCard\}><DateArc /);
    // Part 2 (5 Dec 2026): the form's own month row (month arrows, calendar) is the strip's head.
    expect(book).toMatch(/<DateStrip [^\n]*hideHead \/>/);   // [^\n]: the props hold arrow functions, so [^>] would stop early
    expect(sheets[0].css).toMatch(/\[data-size='phone'\] \.bkSide \.bkDateHead \.bkLabel \{ margin: 0; \}/);
  });
  it('8 Dec 2026 (developer): the Make a Reservation headings (Date, Requested Time) draw no dashed rule after them', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    const label: string = (site.match(/\n\.bkLabel \{[^}]*\}/) || [''])[0];
    expect(label).not.toMatch(/dashed|::after/);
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

describe('7 Dec 2026 shell (developer): glass on the control layer only, five phone tabs, visible titles, segmented reservation type', () => {
  const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
  const scss: { f: string; css: string }[] = fs.readdirSync(dir).filter((f: string) => /\.scss$/.test(f)).map((f: string) => ({ f, css: unlocked(read(f)) }));
  it('blurs only through the liquid-glass mixin', () => {
    for (const { f, css } of scss) {
      if (f !== '_glass.scss') { expect([f, /backdrop-filter:\s*blur/.test(css)]).toEqual([f, false]); }
    }
  });
  it('puts liquid-glass only on the named control-layer surfaces', () => {
    const allowed = [/\.app-shell \.sidebar\b/, /\.app-shell \.topbar \.icon-button/, /\.topbar \.brand \{/, /\.topbar \.bell, /, /\.tabCap \{/, /\.bfBar\.bk7Bar/, /\.rsThumb \{/,
      /^\.sheet \{/, /^\.toast \{/, /^\.bellMenu \{/, /^\.moreSheet \{/, /\.heroBtn2 \{/, /^\.spaceTag \{/, /^\.site\[data-size='phone'\] \.heroActs \.btn\.heroBtn2 \{/,
    ]; // Option A (developer, 9 Dec 2026): no glass on the Upcoming surface any more
    const uses: string[] = [];
    for (const { f, css } of scss) {
      if (f === '_glass.scss') { continue; }
      css.split('\n').filter(l => /@include liquid-glass/.test(l)).forEach(l => uses.push(l));
    }
    expect(uses.length).toBe(allowed.length);
    for (const l of uses) { expect([l.slice(0, 90), allowed.some(a => a.test(l))]).toEqual([l.slice(0, 90), true]); }
  });
  it('keeps the blur behind both gates, with literal values (no var() in backdrop-filter)', () => {
    const g: string = read('_glass.scss');
    const body: string = g.slice(g.indexOf('@mixin liquid-glass'), g.indexOf('@mixin glass-surface'));
    const sup: number = body.indexOf('@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    const pref: number = body.indexOf('@media (prefers-reduced-transparency: no-preference)');
    const blur: number = body.indexOf('backdrop-filter: blur($blur)');
    expect(sup).toBeGreaterThan(0);
    expect(pref).toBeGreaterThan(sup);
    expect(blur).toBeGreaterThan(pref);
    expect(body.slice(0, sup)).toMatch(/backdrop-filter: none/); // solid first
    for (const l of g.split('\n').filter(x => /backdrop-filter:/.test(x))) { expect(l).not.toMatch(/var\(/); }
  });
  it('phone tab bar: five tabs in order (Home, Reservations, My Reservations, Calendar, More); Notices is not one', () => {
    const tsx: string = read('AvenuePortal.tsx');
    expect(tsx).toContain("const PHONE: TabKey[] = ['home', 'book', 'bookings', 'calendar'];");
    const cap: string = tsx.slice(tsx.indexOf('<nav className={s.tabCap}'), tsx.indexOf('</nav>', tsx.indexOf('<nav className={s.tabCap}')));
    expect((cap.match(/className=\{`\$\{s\.capTab\}/g) || []).length).toBe(2); // the four mapped tabs + More
    expect(cap).toMatch(/<span>More<\/span>/);
  });
  it('inner pages show a visible h1 title', () => {
    const ui: string = read('RefUi.tsx');
    const head: string = ui.slice(ui.indexOf('export function PageHead'), ui.indexOf('\n}\n', ui.indexOf('export function PageHead')));
    expect(head).toContain('<h1><Words text={props.title} /></h1>'); // 9 Dec 2026: the words rise out of a mask (plain text without motion)
    expect(read('MyBookings.tsx')).toContain('<h1 className={s.pageTitle}>My Reservations</h1>');
    expect(read('Ref.module.scss')).toMatch(/^\.greeting-row h1, \[data-size='phone'\] \.greeting-row h1 \{ font-family: var\(--av-heading-font\); font-size: 32px !important; line-height: 40px;/m); // type one step down (9 Dec 2026)
  });
  it('Reservations: one segmented control (radiogroup with a travelling thumb) replaces the type tiles', () => {
    const tsx: string = read('BookFlow.tsx');
    const ui: string = read('RefUi.tsx');
    expect(tsx).toMatch(/<Segmented<ReservationKind> radio label="Reservation type"/); // 7 Dec 2026 (all pages): the shared control
    expect(ui).toMatch(/role=\{props\.radio \? 'radiogroup' : 'group'\}/);
    expect(ui).toMatch(/role=\{props\.radio \? 'radio' : undefined\}/);
    expect(ui).toMatch(/r\.segThumb/);
    expect(/modeCard|bkModes|modeRow|KIND_ICON/.test(tsx + read('Site.module.scss'))).toBe(false);
    expect(read('Ref.module.scss')).toMatch(/\.segThumb \{[^}]*transition: transform 240ms/);
  });

  it('7 Dec 2026 (phone screenshot): the shared pill never breaks a label mid-word, and My Reservations controls stack below 600px', () => {
    const site = read('Site.module.scss');
    expect(site).toMatch(/\n\.btn \{ min-height: 44px; border-radius: 999px;[^}]*white-space: nowrap; \}/);
    expect(site).toContain('@media (max-width: 599px) { .mb .headRow .row > * { flex: 1 1 100%; min-width: 0; } .mb .headRow .row > .btn { justify-content: center; } }');
  });
});

describe('Phone Home (developer, 8 Dec 2026, option B)', () => {
  const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
  const site: string = read('Site.module.scss');
  const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
  it('type one step down on phone Home: title 24/32, section 18/24, body 15/22, key figure 22/28 (the gaps are the bento\'s 24px since 8 Dec 2026)', () => {
    expect(read('Ref.module.scss')).toContain("[data-size='phone'] .hero .hero-copy h1 { font-size: 24px; line-height: 32px;");
    expect(rule(".site[data-size='phone'] .h4 .homeSecHead {")).toMatch(/font-size: 20px !important; line-height: 28px !important;/);
    expect(rule(".site[data-size='phone'] .h4 .nextResText p,")).toMatch(/\.homeRowText b,.*\.homeEmpty \{ font-size: 15px; line-height: 22px; \}/);
    expect(rule(".site[data-size='phone'] .h4 .planName,")).toMatch(/\.planFigs dd,.*\{ font-size: 20px; line-height: 28px; \}/); // type one step down (9 Dec 2026)
    // tablet and desktop 24/32 over a 2px ink rule (client, 24 Dec 2026: the headers stand out)
    expect(rule('.site .h4 .homeA .homeSecHead {')).toMatch(/font-size: 24px !important; line-height: 32px !important;/);
    expect(rule('.site .h4 .homeA .secHead {')).toMatch(/border-bottom: 2px solid #14262e;/);
  });
  it('the next reservation: the time is the 22/28 key figure, Starts in a 13/20 status word, Entry opens behind a 44px (i) in the Sheet', () => {
    expect(rule(".site[data-size='phone'] .h4 .nextResText .nextResTime {")).toMatch(/font-family: var\(--av-heading-font\); font-size: 20px; line-height: 28px;/); // type one step down (9 Dec 2026)
    expect(rule(".site[data-size='phone'] .h4 .nextResText .nextResSoon {")).toMatch(/font-size: 13px; line-height: 20px;/);
    expect(rule('.site .nextResInfo {')).toMatch(/width: 44px; height: 44px;.*border-radius: 50%; background: none;/);
    const tsx: string = read('HomeView.tsx');
    expect(tsx).toMatch(/aria-label="Entry details"/);
    expect(tsx).toMatch(/<Sheet title=\{label\} peek onClose=\{\(\) => setEntryOpen\(false\)\}><p className=\{s\.nextResEntry\}[^>]*>\{l\.entry\}<\/p><\/Sheet>/);
  });
  it('the next reservation (Option A, 9 Dec 2026: the one surface on Home); the time is the 28/36 key figure, the countdown a 13/20 status word', () => {
    expect(site).not.toMatch(/^\.upCard \{/m); // This Week and the three columns sit on the page
    expect(rule('.nextResRow.nextResTop {')).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto; grid-template-areas: 'label info' 'text side';/);
    expect(rule(".site[data-size='phone'] .nextResRow.nextResTop {")).toMatch(/grid-template-areas: 'label info' 'text text' 'side side';/);
    expect(rule('.nextResText .nextResTime {')).toMatch(/font-family: var\(--av-heading-font\); font-size: 24px; line-height: 32px; font-weight: 600; color: #14262e;/); // type one step down (9 Dec 2026)
    expect(rule('.nextResText .nextResSoon {')).toMatch(/font-size: 13px; line-height: 20px; font-weight: 600; color: #0f4c5c;/);
    expect(rule('.nextResText .upRowTime {')).toMatch(/font-size: 16px; line-height: 24px; font-weight: 600;/);
    expect(rule('.nextResText .upRowMeta {')).toMatch(/font-size: 13px; line-height: 20px; color: #5b6370;/);
    const tsx: string = read('HomeView.tsx');
    expect(tsx).toMatch(/\{entryOpen && <Sheet/); // Entry opens behind (i) on every width
    expect(tsx).not.toMatch(/props\.phone/);
  });
  it('Facility Resources on phone: a 280 x 200 swipe row, faded trailing edge by an overlay (no mask over the glass tags), no scrollbar', () => {
    expect(rule(".site[data-size='phone'] .spaceTiles {")).toMatch(/grid-auto-columns: 280px;.*scroll-snap-type: x mandatory;.*scrollbar-width: none;/);
    expect(rule(".site[data-size='phone'] .spaceTiles::-webkit-scrollbar {")).toMatch(/display: none;/);
    expect(rule(".site[data-size='phone'] .spaceTile {")).toMatch(/height: 200px;/);
    expect(rule(".site[data-size='phone'] .h4 .homeSpaces::after {")).toMatch(/linear-gradient\(90deg, rgba\(244, 245, 247, 0\), #f4f5f7\)/);
    expect(site.split('\n').filter(l => /spaceTiles/.test(l) && /mask/.test(l))).toEqual([]);
  });
  it('the phone glass is the deeper variant, still through the mixin (solid first, blur behind both gates)', () => {
    for (const sel of [".site.site[data-size='phone'] .topbar .brand {", ".site.site[data-size='phone'] .topbar .bell,", ".site[data-size='phone'] .tabCap {"]) {
      expect([sel, /@include liquid-glass\(rgba\(250, 250, 247, \.78\), #fafaf7, rgba\(255, 255, 255, \.55\), true, null, 28px, true\)/.test(rule(sel))]).toEqual([sel, true]); // the 6 Dec phone bar tint
    }
    expect(rule(".site[data-size='phone'] .heroActs .btn.heroBtn2 {")).toMatch(/@include liquid-glass\(.*, 14px, true\);/);
    expect(rule('.capOn {')).toMatch(/background: #0f4c5c; color: #fff;/); // the 6 Dec open tab: ink with white (developer, 9 Dec 2026)
    const g: string = read('_glass.scss');
    expect(g).toMatch(/\$deep: false\)/);
    expect(g).toMatch(/@if \$deep \{ \$sat: 200%; \}/);
  });
});

describe('Home bento and Documents status first (developer, 8 Dec 2026): three levels, Option A surfaces', () => {
  const site: string = unlocked(fs.readFileSync(dir + 'Site.module.scss', 'utf8'));
  const rule = (sel: string): string => (site.split('\n').filter(l => l.indexOf(sel) === 0).pop() || '');
  it('Home Option A (developer, 9 Dec 2026): flat sections split by 32px and one hairline; Upcoming 7 + 5 on desktop; three flat columns split by vertical hairlines', () => {
    expect(rule('.homeA {')).toMatch(/display: grid; grid-template-columns: minmax\(0, 1fr\); gap: 32px;/);
    expect(rule('.homeA > * + * {')).toMatch(/border-top: 1px solid #e6ebee; padding-top: 32px;/);
    expect(rule(".site[data-size='wide'] .rowA {")).toMatch(/grid-template-columns: minmax\(0, 7fr\) minmax\(0, 5fr\);/);
    expect(rule('.rowA {')).toMatch(/align-items: start;/); // each its own height, nothing stretched
    expect(rule(".site[data-size='wide'] .threeA[data-n='3'] {")).toMatch(/repeat\(3, minmax\(0, 1fr\)\)/);
    expect(rule(".site[data-size='wide'] .threeA > .homeSec + .homeSec {")).toMatch(/border-left: 1px solid #e6ebee;/);
    expect(rule('.laterA > .nextResRow {')).toMatch(/border-top: 1px solid #e6ebee;/);
    expect(rule('.wkInd {')).toMatch(/transition: transform 240ms/);
    expect(rule('.wkOut p[data-swap] {')).toMatch(/opacity: 0;/);
    expect(site).not.toMatch(/^\.(bento|bentoRow|span4|span8|homePanel|upCard) \{/m);
  });
  it('the three levels in the 6 Dec colours (developer, 9 Dec 2026): L1 and L3 white with dark text, the View Reservation white with the ink edge; L2 white; no border', () => {
    expect(rule('.upInk {')).toMatch(/padding: 24px; @include kf\.l1;/);
    expect(rule('.site .upInk .btn.btnCitrus {')).toMatch(/background: #fff !important; border-color: #0f4c5c !important; color: #0f4c5c !important;/);
    expect(rule('.dcBand {')).toMatch(/padding: 24px 32px; @include kf\.l1; \}/);
    expect(rule('.dcFig {')).toMatch(/font-size: 36px; line-height: 44px;/); // type one step down (9 Dec 2026)
    expect(rule(".site[data-size='phone'] .dcFig {")).toMatch(/font-size: 28px; line-height: 36px;/);
    expect(rule('.site .dcBand .btn.btnCitrus {')).toMatch(/background: #0f4c5c !important; border-color: #0f4c5c !important; color: #fff !important;/);
    expect(site).not.toMatch(/#d6e4e7|#9fe0bf|#f2c66d|#eaeef0/); // no text colours for an ink surface, no L3 tint
    expect(rule('.dcSec {')).toMatch(/padding: 24px; @include kf\.l2; \}/);
    expect(rule('.dcName b {')).toMatch(/font-size: 15px; line-height: 22px; font-weight: 600;/);
    expect(rule('.dcName small {')).toMatch(/font-size: 13px; line-height: 20px; color: #5b6370;/);
  });
});

describe('Upcoming Reservations glass and later-row divider (developer, 8 Dec 2026)', () => {
  const site: string = sheets[0].css;
  const line = (start: string): string => site.split('\n').filter(l => l.indexOf(start) === 0)[0] || '';
  it('Option A (developer, 9 Dec 2026): the next reservation is a plain white surface, no glass', () => {
    expect(site).not.toMatch(/\.upInk[^{\n]*\{[^}\n]*liquid-glass/);
  });
  it('no colour field behind the pair (developer, 9 Dec 2026: colours as on 6 Dec)', () => {
    expect(site).not.toMatch(/\.bentoRow::before/);
  });
  it('later rows are plain rows split by the hairline, none above the first (Option A, 9 Dec 2026)', () => {
    expect(line('.laterA > .nextResRow {')).toMatch(/padding: 12px 0; border-top: 1px solid #e6ebee;/);
    expect(line('.laterA > .nextResRow:first-child {')).toMatch(/padding-top: 0; border-top: 0;/);
  });
  it('phone Home photo starts at the very top: its pull-up matches the 24px page padding plus the 53px bar (9 Dec 2026, white line fix)', () => {
    const ref: string = fs.readFileSync(dir + 'Ref.module.scss', 'utf8');
    expect(ref).toMatch(/\[data-size='phone'\] \.hero \{[^}]*margin: calc\(-24px - 53px\)/);
  });
  it('9 Dec 2026: Storage and Events form fields are compact (44px fields, 15/24 text; 24 Dec: no 720px cap, one page width)', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    expect(site).not.toMatch(/\.site \.nmForm \{ max-width/);
    expect(site).toMatch(/main > \[data-section\]:not\(\[data-section='home'\]\) \{ width: 100%; max-width: 1340px;/);
    expect(site).toMatch(/\.site \.nmForm select \{ min-height: 44px; padding: 8px 48px 8px 12px; font-size: 15px; line-height: 24px; \}/);
    expect(site).toMatch(/\.site \.nmForm textarea \{ min-height: 72px;/);
  });
  it('20 Dec 2026 portal test: phone clearance above the bars, compact banner and bar, full-width composer and events strip', () => {
    const site: string = fs.readFileSync(dir + 'Site.module.scss', 'utf8');
    expect(site).toMatch(/\.site\[data-size='phone'\] \.bf \{ padding-bottom: calc\(var\(--tab-h\) \+ 128px/);
    expect(site).toMatch(/\.site\[data-size='phone'\] \.edge \{ z-index: 29;/);
    expect(site).toMatch(/\.site \.legacy \.msgComposer \{ max-width: none; \}/);
    expect(site).toMatch(/\.nmForm:has\(> \.evDate\) \{ max-width: none;/);
  });
  it('keeps text on white surfaces dark: no on-ink colours left from the ink surfaces (22 Dec 2026, Guests label and error line were white on white)', () => {
    const site = sheets[0].css;
    expect(site).toMatch(/\.inlineErr \{ color: #b3261e;/);
    expect(site).not.toMatch(/\.diningForm[^\n]*\$onInk/);
    expect(site).not.toMatch(/#F0A5B2/i);
  });
});
