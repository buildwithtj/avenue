// BUNDLED FALLBACK DATA (not read from SharePoint). Source: client document "Flavors Member Check-In & Food Safety Compliance
// Checklist (replaced entry and exit)", 3 Dec 2026 (same items as 29 Nov), in the document's own words: checklistDocItems.generated.ts,
// built by schema/checklist.v3.build.py, the same builder that makes the list rows. CheckInView uses it for Entry or Exit while
// AvenueChecklistQuestions has no v2 (sectioned) question of that kind; once v2 rows are loaded, the list wins (useBundledChecklist).
// Ids are negative so they cannot collide with list item ids; order = document item number x 10 (as SortOrder on the list).

import type { AnyCheckInKind, IChecklistQuestion } from './contracts';
import { parseQuestion } from './checklistModel';
import { splitSection } from './checklistDoc';
import { DOC_ITEMS } from './checklistDocItems.generated';

// Client wording of 5 Dec 2026 (Part 2 §6.1, §6.4), by document item number. Applied to the bundled copy AND to list rows, so the
// member sees it whichever source is in use (the generated file and the list rows still hold the 3 Dec text until they are rebuilt).
// Item 92 keeps the repository's safe form for the keypad code (no access codes in the system, Q-S1).
export const PART2_WORDING: Record<number, string> = {
  4: 'You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs).',
  74: 'Fryer Oil: cooled oil is placed in the large oil pans. Fryer is clean, empty, and unplugged.',
  92: 'All trash bags are tied closed and removed from cans. Taken to the dumpster next to Carolina Kitchen — use keypad code (ask Flavors Culinary Hub | Hyattsville staff)'
};
/** Added by the client (§6.4, "Missing, add"), last item of 3G; shown as 101A (order 1015). */
export const LIGHTS_TEXT: string = 'LIGHTS- if you are the last person on-site, ALL lights must be turned off before departure. Please NOTE: There is one light near the back sink that is not controlled by the front light switches that you will need to ensure is switched off before departure.';
const LIGHTS_ORDER: number = 1015;

const encode = (p: ReturnType<typeof parseQuestion>, text: string): string => `${p.part}|${p.section}|${p.type}${p.unit ? '+' + p.unit : ''}|${p.critical ? 'c' : '-'}|${text}`;

/** The 5 Dec wording on structured Entry / Exit rows, and the LIGHTS item after the last 3G row of the Exit. */
export function withPart2Wording(rows: IChecklistQuestion[], kind: 'Entry' | 'Exit'): IChecklistQuestion[] {
  const out: IChecklistQuestion[] = rows.map(q => {
    const t: string | undefined = q.order % 10 === 0 ? PART2_WORDING[q.order / 10] : undefined;
    const p = parseQuestion(q);
    return t && p.structured && p.text !== t ? { ...q, text: encode(p, t) } : q;
  });
  if (kind !== 'Exit' || out.length === 0 || out.some(q => parseQuestion(q).text === LIGHTS_TEXT)) { return out; }
  let at: number = -1;
  out.forEach((q, i) => { if (splitSection(parseQuestion(q).section).code === '3G') { at = i; } });
  const ref = at >= 0 ? parseQuestion(out[at]) : undefined;
  const lights: IChecklistQuestion = { id: -LIGHTS_ORDER, kind: 'Exit', order: LIGHTS_ORDER, text: `${ref ? ref.part : 'PART 3'}|${ref ? ref.section : '3G IF YOU ARE THE LAST PERSON ON-SITE'}|yn|-|${LIGHTS_TEXT}` };
  return at >= 0 ? out.slice(0, at + 1).concat(lights, out.slice(at + 1)) : out.concat(lights);
}

/** Items 1-70 are asked at Check-In (Parts 1-2), 71-105 at Check-Out (Part 3). */
export function docQuestions(kind: 'Entry' | 'Exit'): IChecklistQuestion[] {
  return withPart2Wording(DOC_ITEMS.filter(([n]) => (kind === 'Entry' ? n <= 70 : n > 70))
    .map(([n, part, section, type, critical, text]) => ({ id: -n, kind, order: n * 10, text: `${part}|${section}|${type}|${critical ? 'c' : '-'}|${text}` })), kind);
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
  if (kind === 'Entry' || kind === 'Exit') { return useBundledChecklist(own) ? (kind === 'Entry' ? FALLBACK_ENTRY : FALLBACK_EXIT) : withPart2Wording(own, kind); }
  return own.every(isSampleQuestion) ? [] : own;
}
