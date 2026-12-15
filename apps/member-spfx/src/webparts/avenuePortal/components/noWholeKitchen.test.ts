// Client, 3 Dec 2026: no wording anywhere about reserving the whole kitchen. Pins every member-facing source file.
// The project tsconfig has no Node types, so fs and cwd come through the global require (as in styleRules.test.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;

const walk = (d: string): string[] => fs.readdirSync(d).reduce((a: string[], f: string) => {
  const p: string = `${d}/${f}`;
  return fs.statSync(p).isDirectory() ? a.concat(walk(p)) : a.concat(p);
}, []);

describe('no "whole kitchen" wording', () => {
  it('no member-visible source string says whole kitchen (case-insensitive)', () => {
    // ui-view.ts keeps an unused internal lane definition (KITS), never rendered to members.
    const files: string[] = walk(`${cwd()}/src`).filter(f => /\.(tsx?|scss)$/.test(f) && !/\.test\.tsx?$/.test(f) && !/ui-view\.ts$/.test(f));
    const hits: string[] = files.filter(f => /whole kitchen/i.test(fs.readFileSync(f, 'utf8').split('\n').filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')));
    expect(hits).toEqual([]);
  });
});
export {};
