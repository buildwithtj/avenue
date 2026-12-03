// BUNDLED FALLBACK DATA (not read from SharePoint). Source: client document "Flavors Member Check-In & Food Safety Compliance
// Checklist (replaced entry and exit)", 3 Dec 2026 (same items as 29 Nov), in the document's own words: checklistDocItems.generated.ts,
// built by schema/checklist.v3.build.py, the same builder that makes the list rows. CheckInView uses it for Entry or Exit while
// AvenueChecklistQuestions has no v2 (sectioned) question of that kind; once v2 rows are loaded, the list wins (useBundledChecklist).
// Ids are negative so they cannot collide with list item ids; order = document item number x 10 (as SortOrder on the list).

import type { AnyCheckInKind, IChecklistQuestion } from './contracts';
import { parseQuestion } from './checklistModel';
import { DOC_ITEMS } from './checklistDocItems.generated';

/** Items 1-70 are asked on arrival (Parts 1-2), 71-105 on leaving (Part 3). */
export function docQuestions(kind: 'Entry' | 'Exit'): IChecklistQuestion[] {
  return DOC_ITEMS.filter(([n]) => (kind === 'Entry' ? n <= 70 : n > 70))
    .map(([n, part, section, type, critical, text]) => ({ id: -n, kind, order: n * 10, text: `${part}|${section}|${type}|${critical ? 'c' : '-'}|${text}` }));
}

type Sec = [part: string, section: string, rows: string[]];

/** Builds IChecklistQuestion rows from "<type> <c|-> <text>" lines per section (the event checklists use it). Ids start at -(base + 1). */
export function buildQuestions(kind: AnyCheckInKind, secs: Sec[], base: number): IChecklistQuestion[] {
  const out: IChecklistQuestion[] = [];
  secs.forEach(([part, section, rows]) => rows.forEach(r => {
    const m: RegExpExecArray | null = /^(\S+) (c|-) ([\s\S]+)$/.exec(r);
    if (!m) { throw new Error(`Bad checklist row: ${r}`); }
    const n: number = out.length + 1;
    out.push({ id: -(base + n), kind, order: n, text: `${part}|${section}|${m[1]}|${m[2]}|${m[3]}` });
  }));
  return out;
}

export const FALLBACK_ENTRY: IChecklistQuestion[] = docQuestions('Entry');
export const FALLBACK_EXIT: IChecklistQuestion[] = docQuestions('Exit');

/** A placeholder row left in the list (text starts with "Sample:", any case). */
export const isSampleQuestion = (q: { text: string }): boolean => /^\s*sample:/i.test(q.text);

/**
 * The one rule, decided per kind: the list's rows for a kind are legacy unless at least one carries the v2 section fields
 * ("part|section|type|c|text", checklistModel.ts). Legacy covers no rows, "Sample:" placeholders and the old plain questions,
 * so one leftover plain row (the old Exit "Kitchen Clean?") no longer hides the client's checklist.
 */
export function useBundledChecklist(own: { text: string }[]): boolean { return !own.some(q => parseQuestion({ id: 0, text: q.text }).structured); }

/**
 * Entry and Exit: the list's questions when they are v2, else the bundled client checklist. Wellness (and the rest) has no
 * bundled document: its plain rows are used as they are, except a list of only "Sample:" placeholders, which shows none.
 */
export function withFallback(questions: IChecklistQuestion[], kind: AnyCheckInKind): IChecklistQuestion[] {
  const own: IChecklistQuestion[] = questions.filter(q => q.kind === kind).sort((a, b) => a.order - b.order);
  if (kind === 'Entry' || kind === 'Exit') { return useBundledChecklist(own) ? (kind === 'Entry' ? FALLBACK_ENTRY : FALLBACK_EXIT) : own; }
  return own.every(isSampleQuestion) ? [] : own;
}
