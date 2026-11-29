// Daily copy of the host database (webhook de-duplication state, invoice order, sensor history). `VACUUM INTO` writes a consistent snapshot while the host runs.
// Keeps the newest `keep` copies. Local copies die with the disk: also take an AWS EBS snapshot / copy /var/lib/avenue/backups off the instance (docs/GO_LIVE_RUNBOOK_29NOV.md).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function backup(dbPath, dir, { keep = 14, now = new Date() } = {}) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `host-${now.toISOString().replace(/[:.]/g, '-')}.db`);
  const db = new DatabaseSync(dbPath);
  try { db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`); } finally { db.close(); }
  chmodSync(file, 0o600);
  for (const old of readdirSync(dir).filter(f => /^host-.*\.db$/.test(f)).sort().slice(0, -keep)) unlinkSync(join(dir, old));   // oldest first; only files this script made
  return file;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = backup(process.env.DB_PATH || './avenue-host.db', process.env.BACKUP_DIR || '/var/lib/avenue/backups', { keep: Number(process.env.BACKUP_KEEP) || 14 });
  console.log(`backup written: ${f}`);
}
