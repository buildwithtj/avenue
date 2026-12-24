// Presentation logic for the one-section-at-a-time checklist (developer, 7 Dec 2026), and the Check-In set (developer, 7 Dec 2026:
// the client's screenshots). Nothing here changes what is sent: the submit logic and data shape stay in checkin.ts / checklistModel.ts.

import type { IChecklistQuestion } from './contracts';
import { applies, parseQuestion, sectionProgress, type IParsedQuestion, type ISection, type IStructuredState } from './checklistModel';
import { REMINDERS, SIGN_TEXT, itemNumber, splitSection } from './checklistDoc';
import { TEXT_SECTIONS } from './checklistText';

// ---- Check-In: built from the Entry rows of AvenueChecklistQuestions (staff-editable); the texts below are the fallback only -----------

/** Section names Check-In reads (case-insensitive). Their rows are Kind Entry, `PART 1|<section>|yn or ack|-|text` (docs/DATA_AND_ACCESS.md). */
export const SEC_QUESTIONS: string = 'Check-In Questions';
export const SEC_REMINDERS: string = 'Reminders';
export const SEC_SIGN: string = 'Sign Here';

/** FALLBACK ONLY, used while the list has no active row in that section: the client's Check-In Questions (her screenshots, 7 Dec 2026). */
export const CHECKIN_QUESTION_TEXTS: string[] = [
  'Are you wearing clean clothes?',
  'Are you wearing slip-free shoes?',
  'Are you wearing closed-toe shoes?',
  'Please confirm that you have access to a hair net and/or beard net.',
  'Please confirm that you are not wearing jewelry (a plain band ring is allowed).'
];
export const CHECKIN_QUESTION_BASE: number = 9000;
/** Fallback covers: reminder index -> item numbers it answers (washed hands 32, gloves changed 36). */
const FALLBACK_COVERS: string[] = ['@32', '@36', '', ''];
const row = (id: number, order: number, section: string, type: string, text: string): IChecklistQuestion => ({ id, kind: 'Entry', order, text: `PART 1|${section}|${type}|-|${text}` });
export const FALLBACK_QUESTIONS: IChecklistQuestion[] = CHECKIN_QUESTION_TEXTS.map((t, i) => row(-(CHECKIN_QUESTION_BASE + i + 1), 9110 + i * 10, SEC_QUESTIONS, 'yn', t));
export const FALLBACK_REMINDERS: IChecklistQuestion[] = REMINDERS.map((t, i) => row(-(CHECKIN_QUESTION_BASE + 100 + i + 1), 9210 + i * 10, SEC_REMINDERS, 'ack' + FALLBACK_COVERS[i], t));

/** Document items 1-70 sit at SortOrder 10..700 (n x 10). A NON-critical row on one of those slots is a document item that Check-In does not ask. */
const isDocSlot = (order: number): boolean => order >= 10 && order <= 700 && order % 10 === 0;

export interface ICheckInSet {
  /** Check-In Questions, asked per person and sent as Kind Wellness (so the rows are returned with kind 'Wellness'). */
  questions: IChecklistQuestion[];
  /** Reminders in SortOrder, with the item numbers each one answers. */
  reminders: { text: string; covers: string[] }[];
  /** Sign Here statement. */
  signText: string;
  /** Every other Entry row Check-In sends (critical, or any row staff added), in SortOrder; this is what the Entry submission holds. */
  sent: IChecklistQuestion[];
  /** `sent` minus the rows a Reminder answers: what the member is shown as items. */
  shown: IChecklistQuestion[];
  /** Rows answered Yes when the member acknowledges the Reminder: row id -> reminder index. */
  covered: { id: number; reminder: number }[];
}

/**
 * THE Check-In rule. Input: the Entry rows (active rows only: the reader asks the list for Active = Yes).
 *  1. Rows in section "Check-In Questions" -> the questions step; "Reminders" -> the reminders step; "Sign Here" -> the sign text.
 *     A section with no active row uses the fallback above.
 *  2. Every other structured Entry row is SENT and (unless covered) SHOWN if it is critical, or if it is not on a document slot
 *     (SortOrder not 10, 20 ... 700). So a row staff add, critical or not, in any section, shows under its section;
 *     only a non-critical row sitting on a document item's own slot stays out, as the client's document items always have.
 *  3. A critical row whose item number (SortOrder / 10, e.g. "32") is in a Reminder's `@covers` is not shown; the Reminder answers it Yes.
 * Plain (unencoded) rows are ignored, as everywhere else.
 */
export function checkInSet(entryRows: IChecklistQuestion[]): ICheckInSet {
  const rows = entryRows.filter(q => q.kind === 'Entry').sort((a, b) => a.order - b.order || a.id - b.id).map(q => ({ q, p: parseQuestion(q) })).filter(x => x.p.structured);
  const inSec = (name: string): { q: IChecklistQuestion; p: IParsedQuestion }[] => rows.filter(x => x.p.section.trim().toLowerCase() === name.toLowerCase());
  const listQ = inSec(SEC_QUESTIONS).map(x => x.q);
  const listR = inSec(SEC_REMINDERS).map(x => x.q);
  const listS = inSec(SEC_SIGN).map(x => x.p.text);
  const questions: IChecklistQuestion[] = (listQ.length ? listQ : FALLBACK_QUESTIONS).map(q => ({ ...q, kind: 'Wellness' }));
  const reminders = (listR.length ? listR : FALLBACK_REMINDERS).map(parseQuestion).map(p => ({ text: p.text, covers: p.covers }));
  const special: string[] = [SEC_QUESTIONS, SEC_REMINDERS, SEC_SIGN].map(n => n.toLowerCase()).concat(TEXT_SECTIONS);
  const sent: IChecklistQuestion[] = rows.filter(x => special.indexOf(x.p.section.trim().toLowerCase()) < 0 && (x.p.critical || !isDocSlot(x.q.order))).map(x => x.q);
  const covered = sent.filter(q => parseQuestion(q).critical).map(q => ({ id: q.id, reminder: reminders.findIndex(r => r.covers.indexOf(itemNumber(q.order)) >= 0) })).filter(c => c.reminder >= 0);
  return { questions, reminders, signText: listS.length ? listS.join(' ') : SIGN_TEXT, sent, shown: sent.filter(q => !covered.some(c => c.id === q.id)), covered };
}

// ---- Readings ---------------------------------------------------------------------------------------------------------------------

/** "must be 40°F or below": the limit the document states in the item itself; no other range is assumed. */
export function readingLimit(text: string): number | undefined {
  const m: RegExpExecArray | null = /must be (-?\d{1,3}(?:\.\d+)?)\s*°F or below/.exec(text);
  return m ? Number(m[1]) : undefined;
}
export type ReadingState = 'in' | 'out' | undefined;
export function readingState(p: IParsedQuestion, value: string): ReadingState {
  const limit: number | undefined = readingLimit(p.text);
  const v: string = (value || '').trim();
  // "50–100 ppm OR 200–400 ppm": in range when the reading falls in any range the item states.
  const ppm: string[] = p.text.match(/\d+\s*[–-]\s*\d+(?=\s*ppm)/g) || [];
  if (ppm.length > 0 && /^\d{1,4}(\.\d{1,2})?$/.test(v)) {
    return ppm.some(r => { const [lo, hi] = r.split(/[–-]/).map(Number); return Number(v) >= lo && Number(v) <= hi; }) ? 'in' : 'out';
  }
  if (limit === undefined || !/^-?\d{1,4}(\.\d{1,2})?$/.test(v)) { return undefined; }
  return Number(v) <= limit ? 'in' : 'out';
}

// ---- Sections ---------------------------------------------------------------------------------------------------------------------

/** Existing wording of the critical alert (SectionChecklist, 29 Nov): shown at once under a critical No / Fail. */
export const CRITICAL_CONSEQUENCE: string = 'Tell Flavors Culinary Hub | Hyattsville staff now. If a critical item cannot be corrected, do not proceed.';

export interface IGate { ok: boolean; why: string }
/** Next is enabled only when the section is fully answered; otherwise `why` says what is left. */
export function gate(sec: ISection, st: IStructuredState): IGate {
  const p = sectionProgress(sec, st);
  if (p.complete) { return { ok: true, why: '' }; }
  const left: number = p.total - p.answered;
  if (left > 0) { return { ok: false, why: `Answer ${left} more ${left === 1 ? 'item' : 'items'} to continue.` }; }
  return { ok: false, why: 'Add a note to each critical item answered No.' };
}

export interface ITotals { answered: number; total: number; sectionsDone: number }
export function totals(sections: ISection[], st: IStructuredState): ITotals {
  const ps = sections.map(s => sectionProgress(s, st));
  return { answered: ps.reduce((n, x) => n + x.answered, 0), total: ps.reduce((n, x) => n + x.total, 0), sectionsDone: ps.filter(x => x.complete).length };
}

/** "5 answered" or "5 answered, 1 No": the one line a completed section shows. */
export function summaryLine(sec: ISection, st: IStructuredState): string {
  const items: IParsedQuestion[] = sec.items.filter(p => applies(p, st));
  const bad: number = items.filter(p => st.answers[p.id] === 'No').length;
  const base: string = `${items.length} answered`;
  return bad > 0 ? `${base}, ${bad} ${items.some(p => p.type !== 'yn' && st.answers[p.id] === 'No') ? 'Fail' : 'No'}` : base;
}

/** "1B" and the name unchanged: the code only moves into a small label. */
export const sectionLabel = (title: string): { code: string; name: string } => splitSection(title);

export type FlagWhy = 'No' | 'Fail' | 'Out of range';
export interface IFlag { id: number; no: string; text: string; critical: boolean; why: FlagWhy; section: number }

/** Review: every No / Fail and every reading over its stated limit, critical ones first, each group in document order. */
export function reviewFlags(sections: ISection[], st: IStructuredState, numberOf: (id: number) => string): IFlag[] {
  const out: IFlag[] = [];
  sections.forEach((sec, i) => sec.items.forEach(p => {
    if (!applies(p, st)) { return; }
    const a = st.answers[p.id];
    const why: FlagWhy | undefined = a === 'No' ? (p.type === 'yn' ? 'No' : 'Fail') : a !== 'N/A' && readingState(p, st.values[p.id] || '') === 'out' ? 'Out of range' : undefined;
    if (why) { out.push({ id: p.id, no: numberOf(p.id), text: p.text, critical: p.critical, why, section: i }); }
  }));
  return out.filter(f => f.critical).concat(out.filter(f => !f.critical));
}

/** First section not yet complete, or sections.length (the Review step) when all are. */
export function firstOpen(sections: ISection[], st: IStructuredState): number {
  const i: number = sections.findIndex(s => !sectionProgress(s, st).complete);
  return i < 0 ? sections.length : i;
}
