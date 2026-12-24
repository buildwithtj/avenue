// Structured checklists (client documents of 29 Nov 2026): parts and sections, YES/NO or Pass/Fail/N/A per item, a notes field
// per item, CRITICAL items, a reading (temperature, ppm) on some items, and session header fields.
//
// [PROPOSED] question encoding. AvenueChecklistQuestions has only Kind, Question, SortOrder, so each structured question keeps
// its metadata inside the Question text, five fields separated by "|":
//     part | section | type | c or - | text
//   e.g. `Part 1|1A Sign-in and Avenue check-in|yn|c|Avenue compliance status confirmed: Good Standing.`
//   type: yn = Yes/No, pf = Pass/Fail/N/A, tf = Pass/Fail (no N/A); add "+unit" for a reading, e.g. tf+°F, pf+ppm.
//   c = critical, - = not critical. Text may itself contain "|" (only the first four separators count).
//   ack = acknowledge (Check-In Reminders, Sign Here): `ack` or `ack@32,36`, the document item numbers (SortOrder / 10, "101A" for x10+5)
//   the acknowledgement also answers Yes. Check-In reads the sections "Check-In Questions", "Reminders" and "Sign Here" (checklistFlow.ts).
// A question without this form is a plain Yes/No question with no section (the old behaviour).

import type { Answer } from './checkin';
import type { IChecklistQuestion } from './contracts';
import { ATTEST, sectionDoc } from './checklistDoc';

export type ItemType = 'yn' | 'pf' | 'tf' | 'ack';

export interface IParsedQuestion {
  id: number;
  /** Display text, without the metadata. */
  text: string;
  part: string;
  section: string;
  type: ItemType;
  /** Reading unit (°F, ppm); empty when the item takes no reading. */
  unit: string;
  critical: boolean;
  /** `ack@32,36`: item numbers this acknowledgement answers Yes (upper case); empty otherwise. */
  covers: string[];
  allowNA: boolean;
  /** True when the question carried metadata (it belongs to a section). */
  structured: boolean;
}

const META: RegExp = /^([^|]{1,40})\|([^|]{1,80})\|(yn|pf|tf|ack)(?:\+([^|@]{1,6})|@([0-9A-Za-z,]{1,40}))?\|(c|-)\|([\s\S]+)$/;

export function parseQuestion(q: { id: number; text: string }): IParsedQuestion {
  const m: RegExpExecArray | null = META.exec(q.text);
  if (!m) { return { id: q.id, text: q.text, part: '', section: '', type: 'yn', unit: '', critical: false, covers: [], allowNA: false, structured: false }; }
  const type: ItemType = m[3] as ItemType;
  return { id: q.id, text: m[7].trim(), part: m[1].trim(), section: m[2].trim(), type, unit: m[4] || '', critical: m[6] === 'c', covers: m[5] ? m[5].toUpperCase().split(',').filter(Boolean) : [], allowNA: type === 'pf', structured: true };
}

/** Question text for storing in the record: the readable text only. */
export function plainText(text: string): string { return parseQuestion({ id: 0, text }).text; }

export const isStructured = (questions: IChecklistQuestion[]): boolean => questions.some(q => parseQuestion(q).structured);

/** Button label and stored value for each answer of an item type. */
export function choices(type: ItemType): { label: string; value: Answer }[] {
  return type === 'yn' || type === 'ack' ? [{ label: 'Yes', value: 'Yes' }, { label: 'No', value: 'No' }]
    : type === 'pf' ? [{ label: 'Pass', value: 'Yes' }, { label: 'Fail', value: 'No' }, { label: 'N/A', value: 'N/A' }]
    : [{ label: 'Pass', value: 'Yes' }, { label: 'Fail', value: 'No' }];
}

export interface ISection { key: string; part: string; title: string; items: IParsedQuestion[] }

/** Sections in question order (the list is sorted by SortOrder before this). */
export function sectionsOf(questions: IChecklistQuestion[]): ISection[] {
  const out: ISection[] = [];
  questions.map(parseQuestion).forEach(p => {
    const key: string = `${p.part}|${p.section}`;
    const last: ISection | undefined = out[out.length - 1];
    if (last && last.key === key) { last.items.push(p); } else { out.push({ key, part: p.part, title: p.section, items: [p] }); }
  });
  return out;
}

// ---- Header and sign-off fields -------------------------------------------------------------------------------------

export interface ISessionField {
  key: string; label: string; /** The document's own label, shown on screen (label stays the stored name). */ docLabel?: string;
  kind: 'text' | 'long' | 'select'; required: boolean; options?: string[]; max?: number; hint?: string;
  /** Filled from the member's records (read-only on screen) and hidden while there is no data; never typed by the member. */
  fromData?: boolean;
}
export interface IStructuredConfig {
  head: ISessionField[]; foot: ISessionField[]; attest?: string[];
  /** Part 2 §6.3: optional issue photos with a short report (CheckInPhotos), and §2.5: the overnight storage declaration (Exit). */
  issue?: boolean; storage?: boolean;
}

/** Part 2 §6.3: the member's short report of an issue or repair (optional), sent with the issue photos. */
export const ISSUE_FIELD: ISessionField = { key: 'issueNote', label: 'Issue or concern reported', kind: 'long', required: false, max: 500 };

// ---- Overnight Storage Declaration (client 5 Dec 2026, Part 2 §2.5 and §6.4: declared at Check-Out with the refrigerator(s) used) --
export const STORAGE_KEY: string = 'overnightStorage';
export const STORAGE_LABEL: string = 'Overnight Storage Declaration';
export const NO_STORAGE: string = 'No Overnight Storage';
export const FRIDGES: string[] = ['Member Refrigerator 1', 'Member Refrigerator 2'];
/** The stored value: "No Overnight Storage", "Yes: Member Refrigerator 1 and Member Refrigerator 2", or "Yes" while no refrigerator is ticked (invalid). */
export const storageValue = (yes: boolean, fridges: string[]): string => !yes ? NO_STORAGE : FRIDGES.some(f => fridges.indexOf(f) >= 0) ? `Yes: ${FRIDGES.filter(f => fridges.indexOf(f) >= 0).join(' and ')}` : 'Yes';
export const storageFridges = (v: string): string[] => FRIDGES.filter(f => (v || '').indexOf(f) >= 0);
export function storageError(v: string | undefined): string | undefined {
  const x: string = (v || '').trim();
  if (x === NO_STORAGE || (x.indexOf('Yes: ') === 0 && x === storageValue(true, storageFridges(x)))) { return undefined; }
  return x.indexOf('Yes') === 0 ? 'Choose the Member Refrigerator(s) used for overnight storage.' : 'Answer the Overnight Storage Declaration.';
}

const SIGN: ISessionField = { key: 'signedName', label: 'Type your full name as your signature', docLabel: 'Member Signature (type your full name)', kind: 'text', required: true, max: 80 };

export const STRUCTURED: Record<'Entry' | 'Exit' | 'EventArrival' | 'EventDeparture', IStructuredConfig> = {
  Entry: {
    head: [
      // Client 5 Dec 2026 (Part 2 §6.2): pre-filled from the member's records, not typed. The records do not exist yet (Phase B:
      // permit number on the document, cert number on the team member with Role FSM), so these show only when the data is passed in.
      // "Menu / Products Being Prepared Today" is removed (§6.2).
      { key: 'fsmName', label: 'Food Service Manager on duty', docLabel: 'FSM On Duty', kind: 'select', required: false, max: 80, fromData: true },
      { key: 'fsmCert', label: 'FSM certificate number', docLabel: 'FSM Cert #', kind: 'text', required: false, max: 40, fromData: true },
      { key: 'permitNo', label: 'Permit or license number', docLabel: 'Permit #', kind: 'text', required: false, max: 40, fromData: true }
    ],
    foot: [],
    issue: true
  },
  Exit: {
    head: [],
    foot: [SIGN, { key: 'fsmSignedName', label: 'FSM name as signature, if different from yours', docLabel: 'FSM Signature (if different)', kind: 'text', required: false, max: 80 }],
    attest: ATTEST,
    issue: true,
    storage: true
  },
  EventArrival: {
    head: [
      { key: 'attendant', label: 'Kitchen Event Attendant name', kind: 'text', required: true, max: 80 },
      { key: 'contact1', label: 'Additional contact 1, name and phone', kind: 'text', required: false, max: 120 },
      { key: 'contact2', label: 'Additional contact 2, name and phone', kind: 'text', required: false, max: 120 },
      { key: 'alcohol', label: 'Alcohol at this event', kind: 'select', required: true, options: ['No alcohol at this event', 'Alcohol present, all three approvals on file with Flavors Culinary Hub | Hyattsville'] }
    ],
    foot: [SIGN]
  },
  EventDeparture: { head: [], foot: [SIGN] }
};

export type StructuredKind = keyof typeof STRUCTURED;

/** Client, 2 Dec 2026: a HACCP plan is always required, so it is no longer asked; the record still says so, as the answer "Yes" did. */
export const FIXED_INFO: Partial<Record<StructuredKind, { q: string; v: string }[]>> = {
  Entry: [{ q: 'HACCP plan required?', v: 'Yes, on file in Avenue' }]
};
export const structuredKind = (k: string): k is StructuredKind => Object.prototype.hasOwnProperty.call(STRUCTURED, k);

export interface IStructuredState {
  answers: Record<number, Answer>;
  notes: Record<number, string>;
  values: Record<number, string>;
  session: Record<string, string>;
}

const MAX_NOTE: number = 500;
const MAX_VALUE: number = 8;

/** 3G "IF YOU ARE THE LAST PERSON ON-SITE": asked only when the member ticks that they are (session.lastPerson = 'yes'). */
export const LAST_PERSON_LABEL: string = 'Last person on-site';
export const applies = (p: IParsedQuestion, st: IStructuredState): boolean => !sectionDoc(p.section).lastPerson || st.session.lastPerson === 'yes';

/** True when the item is answered (and, if it takes a reading, the reading is a number unless N/A). */
export function itemDone(p: IParsedQuestion, st: IStructuredState): boolean {
  const a: Answer | undefined = st.answers[p.id];
  if (a !== 'Yes' && a !== 'No' && !(a === 'N/A' && p.allowNA)) { return false; }
  if (p.unit && a !== 'N/A') { return /^-?\d{1,4}(\.\d{1,2})?$/.test((st.values[p.id] || '').trim()); }
  return true;
}

/** A critical item answered No needs a note saying what was found. */
export const criticalNeedsNote = (p: IParsedQuestion, st: IStructuredState): boolean => p.critical && st.answers[p.id] === 'No' && (st.notes[p.id] || '').trim().length === 0;
export const criticalFailed = (p: IParsedQuestion, st: IStructuredState): boolean => p.critical && st.answers[p.id] === 'No';

export interface ISectionProgress { answered: number; total: number; blocked: number; complete: boolean }

export function sectionProgress(sec: ISection, st: IStructuredState): ISectionProgress {
  const items: IParsedQuestion[] = sec.items.filter(p => applies(p, st));
  const answered: number = items.filter(p => itemDone(p, st)).length;
  const blocked: number = items.filter(p => criticalNeedsNote(p, st)).length;
  return { answered, total: items.length, blocked, complete: answered === items.length && blocked === 0 };
}

export function fieldErrors(fields: ISessionField[], session: Record<string, string>): string[] {
  const e: string[] = [];
  fields.forEach(f => {
    const v: string = (session[f.key] || '').trim();
    if (f.required && !v) { e.push(`Fill in: ${f.label}.`); }
    if (v.length > (f.max || 200)) { e.push(`${f.label} is too long.`); }
    if (f.options && v && f.options.indexOf(v) < 0) { e.push(`Choose one of the options for: ${f.label}.`); }
  });
  return e;
}

/** Fail-closed validation of a structured submission (the flow checks again). */
export function validateStructured(kind: StructuredKind, questions: IChecklistQuestion[], st: IStructuredState): string[] {
  const cfg: IStructuredConfig = STRUCTURED[kind];
  const errors: string[] = [];
  const all: IParsedQuestion[] = questions.filter(q => q.kind === kind).map(parseQuestion);
  if (all.length === 0) { return ['This checklist is not set up yet.']; }
  const parsed: IParsedQuestion[] = all.filter(p => applies(p, st));
  if (parsed.some(p => !itemDone(p, st))) { errors.push('Answer every item, with a reading where one is asked.'); }
  if (parsed.some(p => criticalNeedsNote(p, st))) { errors.push('Add a note to every critical item answered No.'); }
  if (parsed.some(p => (st.notes[p.id] || '').length > MAX_NOTE || (st.values[p.id] || '').length > MAX_VALUE)) { errors.push('A note or reading is too long.'); }
  errors.push(...fieldErrors(cfg.head.concat(cfg.foot, cfg.issue ? [ISSUE_FIELD] : []), st.session));
  const storage: string | undefined = cfg.storage ? storageError(st.session[STORAGE_KEY]) : undefined;
  if (storage) { errors.push(storage); }
  if (cfg.attest && st.session.attested !== 'yes') { errors.push('Confirm the statements at the end.'); }
  return errors;
}

/** The answers array stored in the intake item. Plain entries keep the old shape {q, a}; extras are n (note), v (reading), c (critical), s (section). */
export function toAnswerEntries(kind: StructuredKind, questions: IChecklistQuestion[], st: IStructuredState): Record<string, unknown>[] {
  const cfg: IStructuredConfig = STRUCTURED[kind];
  const all: IParsedQuestion[] = questions.filter(q => q.kind === kind).sort((a, b) => a.order - b.order).map(parseQuestion);
  const rows: Record<string, unknown>[] = all.filter(p => applies(p, st)).map(p => {
    const a: Answer = st.answers[p.id];
    const note: string = (st.notes[p.id] || '').trim();
    const val: string = (st.values[p.id] || '').trim();
    return { q: p.text, a, ...(note ? { n: note } : {}), ...(p.unit && a !== 'N/A' && val ? { v: `${val} ${p.unit}` } : {}), ...(p.critical ? { c: 1 } : {}), s: p.section };
  });
  // [PROPOSED] header and sign-off values travel as Info entries (a = "Info") so the Answers column keeps one shape.
  const info: Record<string, unknown>[] = cfg.head.concat(cfg.foot, cfg.issue ? [ISSUE_FIELD] : [], cfg.storage ? [{ key: STORAGE_KEY, label: STORAGE_LABEL, kind: 'text' as const, required: true }] : [])
    .concat(cfg.attest ? [{ key: 'attested', label: 'Attestation confirmed', kind: 'text' as const, required: true }] : [])
    .filter(f => (st.session[f.key] || '').trim()).map(f => ({ q: f.label, a: 'Info', v: (st.session[f.key] || '').trim() }));
  const fixed: Record<string, unknown>[] = (FIXED_INFO[kind] || []).map(f => ({ q: f.q, a: 'Info', v: f.v }))
    .concat(all.some(p => sectionDoc(p.section).lastPerson) ? [{ q: LAST_PERSON_LABEL, a: 'Info', v: st.session.lastPerson === 'yes' ? 'Yes' : 'No' }] : []);
  return info.filter(x => cfg.head.some(f => f.label === x.q)).concat(fixed, rows, info.filter(x => !cfg.head.some(f => f.label === x.q)));
}

export const emptyState = (): IStructuredState => ({ answers: {}, notes: {}, values: {}, session: {} });
