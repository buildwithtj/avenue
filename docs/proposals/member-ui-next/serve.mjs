// Local preview of the design proposal: node docs/proposals/member-ui-next/serve.mjs  ->  http://127.0.0.1:4399
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), 'v2');
const types = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const file = join(/^\/v\d+\//.test(u) ? dirname(root) : root, normalize(u)); // /v3/... and /v2/... from the proposal folder
  if (!file.startsWith(dirname(root))) { res.writeHead(403).end(); return; }
  try { const d = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(d); }
  catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT) || 4399, '127.0.0.1');
