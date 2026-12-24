// Client, 24 Dec 2026: "use full client name at all times". No member text may say "Flavors" on its own.

// The project tsconfig has no Node types: fs and cwd come through the global require (as in noWholeKitchen.test.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean }; readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;

// Line fragments that may keep the short name, each with its reason.
const ALLOWED: [string, string][] = [
  // Rows of schema/checklist-text.seed.json hold the same words (checklistText.test.ts); change both together.
  ['notify Flavors staff immediately.\'', 'seed text: Part 2 warning'],
  ['Use the Flavors 3-Step Cleaning Protocol', 'seed text: section 3C note'],
  ['Flavors is a 24/7 facility', 'seed text: section 3G warning'],
  ['title: \'Flavors 3-Step Cleaning Protocol', 'seed text: protocol title'],
  ['following Flavors adopted Standard', 'seed text: attestation']
];

const files = (dir: string): string[] => fs.readdirSync(dir).reduce((all: string[], f: string) => {
  const p: string = `${dir}/${f}`;
  if (fs.statSync(p).isDirectory()) { return all.concat(files(p)); }
  return /\.tsx?$/.test(f) && !/\.(test|generated)\./.test(f) ? all.concat(p) : all;
}, []);

it('member text always uses the full client name', () => {
  const short: string[] = [];
  files(`${cwd()}/src`).forEach(p => {
    const code: string = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');
    code.split('\n').forEach((line, i) => {
      // "Flavors, LLC" is the legal entity; a letter or underscore either side is an identifier.
      if (/(?<![A-Za-z_])Flavors(?![A-Za-z_]| Culinary Hub|, LLC)/.test(line) && !ALLOWED.some(a => line.indexOf(a[0]) >= 0)) {
        short.push(`${p.slice(cwd().length + 1)}:${i + 1} ${line.trim()}`);
      }
    });
  });
  expect(short).toEqual([]);
});

export {};
