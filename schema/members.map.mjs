// Pure mapping helpers for the client's member sheet (docs/MEMBER_IMPORT_PLAN.md). Reads nothing from the repo; the sheet itself is PRIVATE
// (names, amounts) and lives outside it. CLI prints AGGREGATE counts only, never a name or a per-member amount:
//   node schema/members.map.mjs /path/to/Current_Members.txt
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildPlans } from './plans.seed.mjs';

/** Excel serial day number (1900 system, as Excel exports it) to YYYY-MM-DD. */
export function excelSerialToYmd(n) {
  if (!Number.isInteger(n) || n < 1 || n > 80000) throw new Error(`not an Excel serial: ${n}`);
  return new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10);
}

/** Permit renewal cell -> {kind:'date'|'new'|'blank'|'unparsed', ymd?, suffix?}. "9/30/2027-FCH": date plus an unexplained suffix (open question). */
export function parsePermit(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { kind: 'blank' };
  if (/^new$/i.test(s)) return { kind: 'new' };
  if (/^\d{5}$/.test(s)) return { kind: 'date', ymd: excelSerialToYmd(Number(s)) };
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*-\s*([A-Za-z]+))?$/.exec(s);
  if (m) {
    const [, mo, d, y, suffix] = m, dt = new Date(Date.UTC(+y, +mo - 1, +d));
    if (dt.getUTCMonth() === +mo - 1 && dt.getUTCDate() === +d) return { kind: 'date', ymd: dt.toISOString().slice(0, 10), ...(suffix ? { suffix } : {}) };
  }
  return { kind: 'unparsed' };
}

/** Base amount cell -> {dollars} only for a plain number; anything with notes is {flagged:true} (never guessed). */
export function parseAmount(raw) {
  const s = String(raw ?? '').trim();
  if (/^\d+(\.\d{1,2})?$/.test(s)) return { dollars: Number(s) };
  return { flagged: true };
}

const norm = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
/** Sheet plan label -> existing PlanId (plans.seed.mjs) or null. "Legacy- Mobile Kitchen- 10A" and "Legacy-Mobile Kitchen -10A" are the same plan. */
export function planKey(label, planIds = buildPlans().map(p => p.key)) {
  const m = planIds.filter(id => norm(id) === norm(label));
  return m.length === 1 ? m[0] : null;
}

/** Parses the private sheet text ("A=1 | B=Plan | C=... " per line; letters = Excel columns). Returns rows keyed by column letter. */
export function parseSheet(text) {
  return text.split(/\r?\n/).filter(l => /^A=\d+ \|/.test(l)).map(l => Object.fromEntries(l.split(' | ').map(c => [c[0], c.slice(2).trim()])));
}

/** Aggregates only. No name, e-mail or per-member amount leaves this function. */
export function summarise(rows, planIds = buildPlans().map(p => p.key)) {
  const plans = new Map(), out = { members: rows.length, unmatchedLabels: new Set(), flaggedAmounts: 0, permit: { date: 0, new: 0, blank: 0, unparsed: 0, withSuffix: 0 }, noteInName: 0, emailColumn: false };
  for (const r of rows) {
    const key = planKey(r.B ?? '', planIds);
    if (!key) out.unmatchedLabels.add(r.B ?? '');
    const p = plans.get(key ?? `(no plan: ${r.B})`) ?? { hours: new Set(), amounts: new Set(), count: 0 };
    p.count++; if (r.F) p.hours.add(Number(r.F));
    const a = parseAmount(r.G); if (a.flagged) out.flaggedAmounts++; else p.amounts.add(a.dollars);
    plans.set(key ?? `(no plan: ${r.B})`, p);
    const pm = parsePermit(r.H); out.permit[pm.kind]++; if (pm.suffix) out.permit.withSuffix++;
    if (/double billing|storage/i.test(r.E ?? '')) out.noteInName++;
    if (/@/.test(Object.values(r).join(' '))) out.emailColumn = true;
  }
  return { ...out, unmatchedLabels: [...out.unmatchedLabels], plans: Object.fromEntries([...plans].map(([k, v]) => [k, { count: v.count, hours: [...v.hours].sort((a, b) => a - b), amounts: [...v.amounts].sort((a, b) => a - b) }])) };
}

const MOBILE = /truck|trailer|mobile/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * Sheet rows + {memberCount: email} -> {members, permits, skipped}. A row without a valid e-mail, without a plan, or with a duplicate e-mail is SKIPPED with a reason
 * (never guessed). CollectionDay is not in the sheet and is left out. Status 'Onboarding' is [PROPOSED] (Q-S5). Permit dates become unverified County food permit rows.
 */
export function buildMemberRows(rows, emails, { facilityId = 'flavors-hyattsville', planIds = buildPlans().map(p => p.key) } = {}) {
  const members = [], permits = [], skipped = [], seen = new Set();
  for (const r of rows) {
    const n = r.A, email = String(emails[n] ?? '').trim().toLowerCase(), plan = planKey(r.B ?? '', planIds);
    const why = !EMAIL.test(email) ? 'no valid e-mail' : seen.has(email) ? 'duplicate e-mail' : !plan ? 'no plan decided' : '';
    if (why) { skipped.push({ n, why }); continue; }
    seen.add(email);
    members.push({ n, fields: { Title: email, FacilityId: facilityId, MemberId: email, BusinessName: r.E, PlanId: plan, Status: 'Onboarding', Mobile: MOBILE.test(r.C ?? ''), CompanyType: r.C ?? '' },
      review: /double billing|storage|\*/i.test(`${r.E} ${r.G}`) });
    const pm = parsePermit(r.H);
    if (pm.kind === 'date') permits.push({ n, fields: { Title: `import-${email}-permit`, FacilityId: facilityId, MemberId: email, DocType: 'County food permit', ExpiryDate: pm.ymd, Verified: false, SourceSubmissionId: 'import-29nov' } });
  }
  return { members, permits, skipped };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) { console.error('usage: node schema/members.map.mjs <sheet.txt>'); process.exit(2); }
  console.log(JSON.stringify(summarise(parseSheet(readFileSync(process.argv[2], 'utf8'))), null, 1));
}
