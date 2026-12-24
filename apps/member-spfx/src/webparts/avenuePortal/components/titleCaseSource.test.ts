// Client, 5 Dec 2026 (Part 2 sec. 0): Title Case for every heading and button. titleCase.test.tsx checks each page's first screen;
// this one reads the source so buttons and headings in inner steps, dialogs and sheets are covered too (8 Dec 2026).
// A label is the element's own text, its <strong>/<b> and the quoted strings in its braces. Captions in <span>, <em>, <small>,
// <p> and <i> are sentences, not labels, and are not checked. Busy states end with "…".
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const dir: string = `${cwd()}/src/webparts/avenuePortal/components/`;
const MINOR: string[] = ['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'as', 'but', 'nor', 'from'];
const strip = (w: string): string => w.replace(/^[^A-Za-z0-9]+/, '');
const sentenceCase = (t: string): boolean => {
  const ws: string[] = t.trim().split(/[\s/-]+/).filter(w => /[A-Za-z]/.test(w));
  return ws.length > 1 && ws.some((w, i) => /^[a-z]/.test(strip(w)) && !(i > 0 && MINOR.indexOf(strip(w).toLowerCase()) >= 0));
};
/** Index of the ">" that closes a tag opened before `i`, skipping braces and "=>". */
const tagEnd = (s: string, i: number): number => {
  let d: number = 0;
  for (; i < s.length; i++) {
    const c: string = s[i];
    if (c === '{') { d++; } else if (c === '}') { d--; } else if (c === '>' && d === 0 && s[i - 1] !== '=') { return i; }
  }
  return -1;
};
const SKIP_BEFORE = /(indexOf\(|===\s*|!==\s*|startsWith\(|className=\{?|testid=|key=|aria-[a-z]+=\{?|setTab\(|onNavigate\(|data-[a-z]+=\{?|\[)$/;
const labels = (raw: string): string[] => {
  const body: string = raw.replace(/<(span|em|small|p|i|b)\b[\s\S]*?<\/\1>/g, ' ');
  const out: string[] = [];
  let depth: number = 0; let buf: string = '';
  for (let i = 0; i < body.length; i++) {
    const c: string = body[i];
    if (c === '{') { if (depth === 0 && buf.trim()) { out.push(buf); buf = ''; } depth++; } else if (c === '}') { depth--; } else if (depth === 0) {
      if (c === '<') { const j: number = tagEnd(body, i + 1); if (buf.trim()) { out.push(buf); } buf = ''; if (j > 0) { i = j; } } else { buf += c; }
    }
  }
  if (buf.trim()) { out.push(buf); }
  const lit = /'([^'\n]{2,70})'|`([^`$\n]{2,70})(?:\$|`)/g; let m: RegExpExecArray | null;
  while ((m = lit.exec(body)) !== null) {
    const t: string = m[1] || m[2];
    if (/^[A-Z]/.test(t.trim()) && !SKIP_BEFORE.test(body.slice(0, m.index))) { out.push(t); }
  }
  return out.map(t => t.replace(/\s+/g, ' ').trim());
};

// The client's own wording wins over Title Case (client comment, 24 Dec 2026).
const CLIENT_WORDS: string[] = ['Yes, Cancel this Reservation'];

describe('Title Case in source: buttons, summaries and headings (client, 5 Dec 2026)', () => {
  it('no Sentence-case label on a button, summary or h1-h4 in any screen', () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync(dir).filter(n => /\.tsx$/.test(n) && !/\.test\./.test(n))) {
      const s: string = fs.readFileSync(dir + f, 'utf8');
      const open = /<(h[1-4]|button|summary)\b/g; let m: RegExpExecArray | null;
      while ((m = open.exec(s)) !== null) {
        const e: number = tagEnd(s, m.index + m[0].length);
        const close: number = e < 0 ? -1 : s.indexOf(`</${m[1]}>`, e);
        if (close < 0 || close - e > 1500) { continue; }
        for (const t of labels(s.slice(e + 1, close))) {
          if (t.split(/\s+/).length <= 8 && !/…$/.test(t) && sentenceCase(t) && CLIENT_WORDS.indexOf(t) < 0) { bad.push(`${f}: ${t}`); }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
export {};
