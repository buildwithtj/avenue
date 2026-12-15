// Developer, 8 Dec 2026: option A "Concentric" (docs/proposals/member-ui-next/v4/cards.html) at the portal's own type scale.
// ponytail: regex checks on the source files, not a CSS parser; each rule is written on one line.
export {};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const crypto: { createHash(a: string): { update(s: string): { digest(e: string): string } } } = require('crypto');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir: string = cwd() + '/src/webparts/avenuePortal/components/';
const read = (f: string): string => fs.readFileSync(dir + f, 'utf8');
const tokens: string = read('_tokens.scss');
const site: string = read('Site.module.scss');
const line = (css: string, start: string): string => css.split('\n').filter(l => l.indexOf(start) === 0).pop() || '';

describe('Option A, Concentric (developer, 8 Dec 2026)', () => {
  it('radius tokens: outer 28, cards 12 on every width (Option A, developer, 9 Dec 2026), inner 12; squircle 44 / 16; set once on the portal root', () => {
    for (const t of ['$r-outer: 28px;', '$r-card: 12px;', '$r-card-phone: 12px;', '$r-inner: 12px;', '$rs-outer: 44px;', '$rs-card: 16px;', '$rs-card-phone: 16px;']) { expect(tokens).toContain(t); }
    expect(read('AvenuePortal.module.scss')).toMatch(/--av-taken: #5B6370;\n {2}@include kf\.surface-vars;/);
  });
  it('shadow tokens: L2 a 1px top light over four soft layers, L1 deeper, L3 recessed; no borders on any level; 6 Dec colours (9 Dec 2026)', () => {
    expect(tokens).toMatch(/^\$shadow-l2: inset 0 1px 0 rgba\(255, 255, 255, \.9\), 0 0 0 1px rgba\(8, 24, 30, \.04\), 0 1px 2px rgba\(8, 24, 30, [^)]*\), 0 4px 10px -2px rgba\(8, 24, 30, [^)]*\), 0 16px 32px -14px rgba\(8, 24, 30, [^)]*\);$/m);
    expect(tokens).toMatch(/^\$shadow-l1: inset 0 1px 0 rgba\(255, 255, 255, \.16\), 0 2px 4px rgba\(8, 24, 30/m);
    expect(tokens).toMatch(/^\$shadow-l3: inset 0 1px 2px /m);
    for (const l of ['l1', 'l2', 'l3']) { expect(line(tokens, `@mixin ${l}(`)).toMatch(/border: 0 \$imp; box-shadow: \$shadow-l\d \$imp; @include corners\(card, \$imp\);/); }
    // Developer, 9 Dec 2026: colours back to 6 Dec. L1 and L3 are the 6 Dec white card surface with #14262e text; no ink, no tint.
    expect(line(tokens, '$l1-fill:')).toBe('$l1-fill: #fff;');
    expect(line(tokens, '$l3-fill:')).toBe('$l3-fill: #fff;');
    expect(line(tokens, '@mixin l1(')).toMatch(/color: #14262e;/);
    expect(tokens).not.toMatch(/#186a7e|#eaeef0|rgba\(11, 58, 71|rgba\(15, 40, 48/);
  });
  it('squircle only where supported: round radius first, corner-shape and the larger radius only inside @supports', () => {
    expect(line(tokens, '@mixin squircle')).toBe('@mixin squircle { @supports (corner-shape: squircle) { corner-shape: squircle; } }');
    expect(line(tokens, '@mixin corners(')).toMatch(/\{ \$v: var\(--r-#\{\$r\}\); border-radius: \$v \$imp; @include squircle; \}/);
    const vars: string = tokens.slice(tokens.indexOf('@mixin surface-vars'), tokens.indexOf('@mixin squircle'));
    expect(vars.indexOf('--r-card: #{$r-card};')).toBeLessThan(vars.indexOf('@supports (corner-shape: squircle)'));
    expect(vars.indexOf('--r-card: #{$rs-card};')).toBeGreaterThan(vars.indexOf('@supports (corner-shape: squircle)'));
    expect(site.replace(/@supports \(corner-shape: squircle\)/g, '')).not.toMatch(/corner-shape/); // never outside the feature query
  });
  it('cards have no 1px border and come from the level mixins, on every screen', () => {
    for (const sel of ['.dcSec {', '.mbList { padding', '.mcSide {', '.mbCard { @include', '.wkBox, .wkPanel {', '.mbdCard {', '.mbdMore {', '.bk7Cart {', ".site[data-size='phone'] .factRow { @include", '.mbDays .mbDay,', '.datePanel { @include']) {
      const r: string = line(site, sel);
      expect([sel, /@include kf\.l2/.test(r), /border: 1px/.test(r)]).toEqual([sel, true, false]);
    }
    expect(line(site, '.upInk {')).toMatch(/@include kf\.l1;/);
    expect(line(site, '.dcBand {')).toMatch(/@include kf\.l1;/);
    expect(site).not.toMatch(/\$ds-card-shadow/);
  });
  it('sheets and the More sheet use the outer radius', () => {
    expect(site).toMatch(/^\.sheet \{ @include kf\.corners\(outer, !important\);/m);
    expect(line(site, '.sheetBottom {')).toMatch(/border-radius: var\(--r-outer\) var\(--r-outer\) 0 0 !important;/);
    expect(site).toMatch(/^\.moreSheet \{ position: absolute;.*border-radius: var\(--r-outer\) var\(--r-outer\) 0 0;.*@include kf\.squircle; \}$/m);
  });
  it('attention: no top edge anywhere (developer, 9 Dec 2026); the header rail and words built only from real data', () => {
    expect(tokens).not.toMatch(/@mixin attn|shadow-attn-lift|inset 0 3px 0/);
    for (const f of fs.readdirSync(dir).filter((x: string) => /\.scss$/.test(x))) { expect([f, /kf\.attn|shadow-attn-lift|inset 0 3px 0/.test(read(f))]).toEqual([f, false]); }
    expect(tokens).toMatch(/&::after \{ content: ''; order: 1; flex: 1 1 24px; height: 1px;/);
    expect(site).not.toMatch(/\[data-attn/); // the data-attn attribute stays in the markup but draws nothing
    expect(line(site, '.attWord {')).toMatch(/font-size: 13px; line-height: 20px; font-weight: 600; color: #8a5a00;/);
    const home: string = read('HomeView.tsx');
    expect(home).toMatch(/data-attn=\{waitingN > 0 \? 'warn' : undefined\}/);
    expect(home).toMatch(/word=\{waitingN > 0 \? `\$\{waitingN\} waiting` : undefined\}/);
    expect(home).toMatch(/word=\{overH > 0 \? `\$\{fmtUsed\(overH\)\} h over` : undefined\}/);
    expect(home).toMatch(/word=\{toSendN > 0 \? `\$\{toSendN\} to send` : undefined\}/); // 8 Dec 2026 sweep: the Documents verb
    expect(home).toMatch(/\{props\.word && <span className=\{s\.attWord\}/);
    // Developer, 9 Dec 2026: the Documents section heads show only "N of M sent"; the band holds the one "N to send".
    expect(read('DocumentsView.tsx')).not.toMatch(/className=\{s\.attWord\}/);
  });
  it('photo rules are pinned: the hero and Facility Resources tile rules change only on the developer word (Option A rail, 9 Dec 2026)', () => {
    // The pinned text: every Site/Ref line naming the hero or the resource tiles, then Media.module.scss whole. Change only on the developer's word.
    const re: RegExp = /\.hero(\b|-)|\.space(Tile|Tiles|Fade|Tag|Text)\b|\.homeSpaces\b/;
    const text: string = ['Site.module.scss', 'Ref.module.scss'].map(f => read(f).split('\n').filter(l => re.test(l)).join('\n')).join('\n') + '\n' + read('Media.module.scss');
    expect(crypto.createHash('sha256').update(text).digest('hex')).toBe('68177b95e55dab65f72d8467aad5bbc3db2774378ba6d3b5fa9c635a3e5b7e86'); // 9 Dec 2026 (developer, Option A): the tiles are a 360px rail, 240px high, radius 12, with a trailing fade; earlier 9 Dec: only the phone hero pull-up changed (-73 to -77px, white line at the top) and the desktop hero starts right of the sidebar (developer, 9 Dec)
    expect(line(site, '.site .spaceTile {')).toMatch(/padding: 0; border: 0; border-radius: 12px; overflow: hidden;/); // Option A (9 Dec 2026): radius 12 on photos // the photo fills the tile, no frame or inset
    expect(site).not.toMatch(/\.(spaceTile|hero)[^{\n]*\{[^}\n]*kf\.(l1|l2|l3|corners|attn)/);
  });
});
