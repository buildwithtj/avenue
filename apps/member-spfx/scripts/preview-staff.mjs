// Opens the staff portal on this computer with made-up data: no SharePoint, no sign-in, nothing is saved or sent.
// Usage: npm run preview:staff, then http://localhost:4400 (add ?as=helper to see an account with some switches off).
// `node scripts/preview-staff.mjs --once` only builds temp/preview.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import webpack from 'webpack';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = at('../temp/preview'); const port = Number(process.env.PORT) || 4400;
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/index.html`, '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Avenue staff portal (sample data)</title><style>body{margin:0}</style><div id="root"></div><script src="staff.js"></script></html>');
const config = {
  mode: 'development', devtool: false, entry: at('./preview-staff-entry.tsx'), output: { path: out, filename: 'staff.js' }, resolve: { extensions: ['.tsx', '.ts', '.js'] },
  module: { rules: [{ test: /\.(tsx?|scss)$/, use: at('./preview-loader.cjs') }] }, performance: false
};
const once = process.argv.includes('--once'); let first = true;
const done = (err, stats) => {
  if (err || stats.hasErrors()) { console.error(err || stats.toString({ all: false, errors: true })); if (once) { process.exitCode = 1; } return; }
  if (once || !first) { console.log('Built.'); return; }
  first = false;
  createServer((q, r) => {
    const js = q.url.startsWith('/staff.js'); const page = q.url === '/' || q.url.startsWith('/?');
    r.writeHead(js || page ? 200 : 404, { 'Content-Type': js ? 'text/javascript' : page ? 'text/html' : 'text/plain', 'Cache-Control': 'no-store' });
    r.end(js || page ? readFileSync(`${out}/${js ? 'staff.js' : 'index.html'}`) : 'Files are not part of the sample data.');
  }).listen(port, '127.0.0.1', () => console.log(`Staff portal with sample data: http://localhost:${port}`));
};
const c = webpack(config);
if (once) { c.run((e, s) => { done(e, s); c.close(() => undefined); }); } else { c.watch({}, done); }
