// Local preview of the e-mail template: node flows/email-template/serve.mjs  ->  http://127.0.0.1:4398/preview.html
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.png': 'image/png' };
http.createServer(async (req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'preview.html';
  const file = join(root, normalize(u));
  if (!file.startsWith(root) || !types[extname(file)]) { res.writeHead(404).end(); return; }
  try { res.writeHead(200, { 'content-type': types[extname(file)] }).end(await readFile(file)); } catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT) || 4398, '127.0.0.1');
