// Builds checklist.v2.data.json from the client's 29 Nov 2026 documents (references/client-2026-11-29/*.txt). Run: node schema/checklist.v2.build.mjs
// Question text is the client's, character for character, except: (1) the "● CRITICAL" marker becomes Critical=true and is removed from the text;
// (2) the printed item number is kept in Number; (3) the facility keypad code is replaced by a placeholder (no secrets in the repo; open question Q-S1).
// Ids, order, AnswerType, Kind, Audience and AppliesWhen are mapping decisions, written down in docs/SEED_29NOV_DRYRUN.md section 1.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REF = new URL('../references/client-2026-11-29/', import.meta.url);
const read = f => readFileSync(new URL(f, REF), 'utf8').split(/\r?\n/).map(l => l.trimEnd());
const redact = t => t.replace(/use keypad code \S+ for entry/, 'use the keypad code Flavors staff gave you').replace(/\(Carolina Kitchen dumpster — Code \S+?\)/, '(Carolina Kitchen dumpster — keypad code held by Flavors staff)'); // the source texts carry [withheld], never the code
const CRIT = /^●\s*(?:CRITICAL)?\s*/;
const split = t => ({ critical: CRIT.test(t), text: redact(t.replace(CRIT, '').trim()) });
const YES_NO = ['Yes', 'No'];

const mk = (base, o) => ({ ...base, Audience: 'Member', AppliesWhen: '', Critical: false, ...o });

// ---- 1. Member check-in & food safety checklist ("☐ / number / text / response lines / Notes:") ----
export function memberChecklist() {
  const L = read('Flavors_Member_CheckIn_Food_Safety_Checklist_replaced_entry_and_exit_.txt');
  const rows = []; let part = 0, partTitle = '', sec = '', secTitle = '';
  const end = L.findIndex(l => l.startsWith('MEMBER ATTESTATION'));
  for (let i = 0; i < end; i++) {
    let m;
    if ((m = /^PART (\d) — (.+)$/.exec(L[i]))) { part = +m[1]; partTitle = m[2]; continue; }
    if (/^[123][A-H]$/.test(L[i]) && L[i + 1] !== '✓') { sec = L[i]; secTitle = L[i + 1]; continue; }
    if (L[i] === '☐' && /^\d+$/.test(L[i + 1] ?? '')) {
      const n = +L[i + 1], { critical, text } = split(L[i + 2]);
      let j = i + 3; const resp = [];
      while (!L[j].startsWith('Notes:')) resp.push(L[j++]);
      const r = resp.join(' ');
      const AnswerType = /Temp:/.test(r) ? 'Temperature' : /YES/.test(r) ? 'YesNo' : /N\/A/.test(r) ? 'PassFailNA' : null;
      if (!AnswerType) throw new Error(`member item ${n}: unknown response "${r}"`);
      const extra = n === 40 ? { Unit: '°F', Reading: true } : n === 54 ? { Unit: 'ppm', Reading: true } : AnswerType === 'Temperature' ? { Unit: '°F' } : {};
      rows.push(mk({ QuestionKey: `mc-q${String(n).padStart(3, '0')}`, ChecklistId: 'member-session', Kind: part === 3 ? 'Exit' : 'Entry' },
        { Part: `${part} — ${partTitle}`, Section: `${sec} — ${secTitle}`, Number: String(n), Question: text, AnswerType, Critical: critical, ...extra,
          AppliesWhen: sec === '3G' ? 'last-person-on-site' : sec === '2G' ? 'haccp-plan-required' : '' }));
      i = j;
    }
  }
  return rows;
}

// ---- 2. Dining-room event arrival & departure ----
export function eventChecklist() {
  const L = read('Flavors_Event_Arrival_Departure_Checklist.txt');
  const rows = []; let sec = '', secTitle = '', table = 0;
  const base = key => ({ QuestionKey: `ev-${key}`, ChecklistId: 'event', Kind: 'ABC'.includes(sec) ? 'Arrival' : 'Departure' });
  const ctx = () => ({ Part: sec < 'E' ? 'Section 1 — ARRIVAL & CHECK-IN' : 'Section 2 — DEPARTURE & CHECK-OUT', Section: `${sec} — ${secTitle}` });
  const push = (num, Question, AnswerType, o = {}) => rows.push(mk(base(num), { ...ctx(), Number: num, Question, AnswerType, ...o }));
  for (let i = 0; i < L.length; i++) {
    let m;
    if ((m = /^([A-I])\s+\|\s+(.+)$/.exec(L[i]))) { sec = m[1]; secTitle = m[2]; table = 0; continue; }
    if (L[i] !== '☐') continue;
    if ((m = /^([A-G])-(\d+)\s{2}(.+)$/.exec(L[i + 1] ?? ''))) {
      const num = `${m[1]}-${m[2]}`;
      if (num === 'B-9') push(num, 'Renter confirms alcohol status at this event:', 'Choice', { Options: ['Alcohol present — all three approvals on file with Flavors', 'No alcohol at this event'] });
      else push(num, m[3], sec === 'B' ? 'Acknowledge' : 'YesNo', { Audience: num === 'A-3' || num === 'G-2' ? 'Staff' : num === 'A-2' ? 'Both' : 'Member' });
    } else if (sec === 'C' || sec === 'F') {
      const text = L[i + 1];
      if (!text || text === '☐' || text === '✓' || /^_+$/.test(text)) continue;
      table++; push(`${sec}-${String(table).padStart(2, '0')}`, text, 'PassFailNA', { Audience: sec === 'C' ? 'Both' : 'Staff' });
    }
  }
  sec = 'H'; secTitle = 'DEPOSIT RETURN DETERMINATION';
  push('H-1', 'Deposit return determination', 'Choice', { Audience: 'Staff', Options: ['DEPOSIT APPROVED FOR FULL RETURN', 'DEPOSIT WITHHELD / PARTIAL RETURN'] });
  push('H-2', 'Reason (if withheld)', 'Text', { Audience: 'Staff' });
  return rows;
}

// ---- 3. Pre-operation Food Safety Compliance (staff). Critical items carry a star and no number: numbering is sequential, the printed ones are checked. ----
export function foodCompliance() {
  const L = read('Flavors_Food_Compliance_Checklist.txt');
  const rows = []; let part = '', sec = '', secTitle = '', n = 0, t = 0;
  const push = (key, Number, Question, AnswerType, o = {}) => rows.push(mk({ QuestionKey: `fc-${key}`, ChecklistId: 'food-compliance', Kind: 'Preop' },
    { Audience: 'Staff', Part: part, Section: `${sec} — ${secTitle}`, Number, Question, AnswerType, ...o }));
  const start = L.findIndex(l => l.startsWith('SECTION 1')), end = L.findIndex(l => l.startsWith('SECTION 8'));
  for (let i = start; i < end; i++) {
    let m;
    if ((m = /^SECTION (\d) — (.+)$/.exec(L[i]))) { part = `Section ${m[1]} — ${m[2]}`; continue; }
    if (/^[1-7][A-D]$/.test(L[i])) { sec = L[i]; secTitle = L[i + 1]; continue; }
    if ((sec === '2B' || sec === '2C') && /^_+ °F$/.test(L[i]) && L[i + 1] === '☐ Pass') {
      const unit = L[i - 2], named = /:\s*_+$/.test(unit); t++;
      push(`t${String(t).padStart(2, '0')}`, `T${t}`, named ? unit.replace(/:\s*_+$/, '') + ' (name the item)' : unit, 'Temperature', { Required: L[i - 1], Unit: '°F', ...(named ? { NamedItem: true } : {}) });
      continue;
    }
    if (sec === '2B' || sec === '2C') continue;
    const star = L[i] === '⭐', num = /^\d+$/.test(L[i]) && /^(?!☐|_)/.test(L[i + 1] ?? '') && !/^(C|NC|NA|COS)$/.test(L[i + 1] ?? '');
    if (!star && !num) continue;
    n++; if (num && +L[i] !== n) throw new Error(`food compliance numbering: expected ${n}, printed ${L[i]}`);
    const { critical, text } = split(L[i + 1]);
    if (star !== critical) throw new Error(`food compliance item ${n}: star and CRITICAL disagree`);
    push(`q${String(n).padStart(3, '0')}`, String(n), text, 'CNcNaCos', { Critical: critical, ...(/Actual reading|Calibration result/.test(text) ? { Unit: /ppm/.test(text) ? 'ppm' : '°F', Reading: true } : {}) });
  }
  return rows;
}

// ---- 4. KOS daily operations (staff) ----
export function kosDaily() {
  const L = read('Flavors_KOS_Daily_Operations_Checklist.txt');
  const rows = []; let part = '', sec = '', secTitle = '', when = '';
  const push = (key, Number, Question, AnswerType, o = {}) => rows.push(mk({ QuestionKey: `kos-${key}`, ChecklistId: 'kos-daily', Kind: 'Shift' },
    { Audience: 'Staff', Part: part, Section: `${sec} — ${secTitle}`.replace(/^ — /, ''), Number, Question, AnswerType, AppliesWhen: when, ...o }));
  const idx = s => L.findIndex(l => l.startsWith(s));
  // shift information (header), the client's labels and options
  part = 'KOS SHIFT INFORMATION'; sec = '0'; secTitle = 'KOS SHIFT INFORMATION';
  push('s01', 'S1', 'Active Members On-Site at Shift Start', 'Text');
  push('s02', 'S2', 'Avenue Facility Status', 'Choice', { Options: ['Normal Operations', 'Restricted', 'Maintenance Mode'] });
  push('s03', 'S3', 'Any Open Issues from Prior Shift', 'Choice', { Options: ['None', 'Yes — see Incident Log'] });
  push('s04', 'S4', 'Avenue Incident Log Reviewed', 'Choice', { Options: YES_NO });
  let temp = 0, sup = 0, walk = 0;
  const stop = L.findIndex(l => l.startsWith('HANDOFF DETERMINATION')) - 1;
  for (let i = idx('SECTION 1'); i < stop; i++) {
    let m;
    if ((m = /^SECTION (\d) — (.+)$/.exec(L[i]))) { part = `Section ${m[1]} — ${m[2]}`; sec = m[1]; secTitle = m[2]; continue; }
    if (/^\d[A-C]$/.test(L[i]) && L[i + 1] !== '✓') { sec = L[i]; secTitle = L[i + 1]; continue; }
    if ((m = /^(●\s+)?(\d+)\.\s+(.+)$/.exec(L[i]))) { push(`t${String(m[2]).padStart(2, '0')}`, m[2], redact(m[3]), 'Task', { Critical: !!m[1] }); continue; }
    if (sec === '2' && /^___°F$/.test(L[i]) && /^___°F$/.test(L[i + 2]) && !/^___°F$/.test(L[i - 1])) { temp++; push(`temp${temp}`, `L${temp}`, L[i - 2], 'TemperatureLog', { Required: L[i - 1], Unit: '°F', Options: ['Opening', 'Midday', 'Closing'] }); continue; }
    if (sec === '3' && L[i] === '☐ OK') { sup++; push(`sup${String(sup).padStart(2, '0')}`, `P${sup}`, L[i - 3], 'Supply', { Required: L[i - 2] }); continue; }
    if (sec === '4B' && /^Walkthrough #\d Time:$|^Additional Walkthrough Time \(if needed\):$/.test(L[i])) push(`walk${++walk}`, `W${walk}`, L[i].replace(/:$/, ''), 'TimeAndChoice', { Options: ['All compliant', 'Issues noted — see Incident Log'] });
  }
  // 7B hand-off: Path A (members remain) and Path B (KOS last on site, one task each)
  part = 'Section 7 — KOS DEPARTURE & FACILITY HANDOFF'; sec = '7B'; secTitle = 'HANDOFF DETERMINATION — COMPLETE ONE';
  when = 'members-remaining';
  push('pa1', 'A1', 'Active member name(s) confirmed on-site', 'Text');
  push('pa2', 'A2', 'Member(s) verbally informed of KOS departure', 'Choice', { Options: ['Yes', 'Could not reach — logged in Avenue'] });
  push('pa3', 'A3', 'Member(s) reminded of Entry/Exit Checklist shutdown responsibility', 'Choice', { Options: ['Yes'] });
  when = 'kos-last-person';
  const a = idx('Complete ALL items before departing:'), b = L.findIndex((l, k) => k > a && l.startsWith('KOS Departure Time:'));
  L.slice(a + 1, b).forEach((text, k) => push(`pb${k + 1}`, `B${k + 1}`, text, 'Task'));
  return rows;
}

export function build() {
  const sets = { 'member-session': memberChecklist(), event: eventChecklist(), 'food-compliance': foodCompliance(), 'kos-daily': kosDaily() };
  for (const rows of Object.values(sets)) { const c = {}; for (const r of rows) r.SortOrder = (c[r.Kind] = (c[r.Kind] || 0) + 1) * 10; }
  return sets;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sets = build();
  writeFileSync(new URL('./checklist.v2.data.json', import.meta.url), JSON.stringify(sets, null, 1) + '\n');
  for (const [k, v] of Object.entries(sets)) console.log(k, v.length, 'critical', v.filter(r => r.Critical).length);
}
