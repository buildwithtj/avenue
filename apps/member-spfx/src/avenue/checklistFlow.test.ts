import { CHECKIN_QUESTION_TEXTS, checkInSet, firstOpen, gate, readingLimit, readingState, reviewFlags, summaryLine, totals } from './checklistFlow';
import { REMINDERS, SIGN_TEXT } from './checklistDoc';
import { withFallback } from './checklistFallback';
import type { IChecklistQuestion } from './contracts';
import { FALLBACK_ENTRY, FALLBACK_EXIT } from './checklistFallback';
import { DOC_ITEMS } from './checklistDocItems.generated';
import { emptyState, parseQuestion, sectionsOf, type IStructuredState } from './checklistModel';
import type { Answer } from './checkin';

const sections = sectionsOf(checkInSet(FALLBACK_ENTRY).shown);
const all = sections.reduce((a, s) => a.concat(s.items), [] as ReturnType<typeof parseQuestion>[]);
const state = (f: (p: ReturnType<typeof parseQuestion>) => Answer | undefined, values: Record<number, string> = {}): IStructuredState => {
  const st = emptyState();
  all.forEach(p => { const a = f(p); if (a) { st.answers[p.id] = a; } if (values[p.id]) { st.values[p.id] = values[p.id]; } else if (p.unit && a === 'Yes') { st.values[p.id] = '38'; } });
  return st;
};
const num = (id: number): string => String(-id);

describe('the Check-In set (the client\'s screenshots, 7 Dec 2026)', () => {
  it('the five Check-In Questions are exact, in order, under stable new ids that touch no document item', () => {
    expect(CHECKIN_QUESTION_TEXTS).toEqual([
      'Are you wearing clean clothes?', 'Are you wearing slip-free shoes?', 'Are you wearing closed-toe shoes?',
      'Please confirm that you have access to a hair net and/or beard net.', 'Please confirm that you are not wearing jewelry (a plain band ring is allowed).']);
    const q = checkInSet(FALLBACK_ENTRY).questions;
    expect(q.map(x => x.id)).toEqual([-9001, -9002, -9003, -9004, -9005]);
    expect(q.map(x => parseQuestion(x).text)).toEqual(CHECKIN_QUESTION_TEXTS);
    expect(q.every(x => x.kind === 'Wellness' && parseQuestion(x).type === 'yn')).toBe(true);
  });
  it('the Reminders are the client\'s four, in order', () => {
    expect(checkInSet(FALLBACK_ENTRY).reminders.map(r => r.text)).toEqual(['Wash your hands before starting your shift.', 'Change gloves frequently in accordance with food safety protocols.', 'Rinse food and dishes only in the rinse sink, not in the 3-compartment sink.', 'Soap and sanitizer are located above the 3-compartment sink.']);
  });
  it('sends every critical Part 1 and 2 item of the document and nothing else; shows all but items 32 and 36', () => {
    const critical = DOC_ITEMS.filter(([n, part, , , c]) => c && n <= 70 && /^PART [12]$/.test(part));
    const sent = checkInSet(FALLBACK_ENTRY).sent;
    expect(sent.map(q => -q.id)).toEqual(critical.map(([n]) => n));                   // same items, same order
    expect(sent.length).toBe(32);
    expect(sent.every(q => parseQuestion(q).critical)).toBe(true);
    expect(sent.some(q => /^PART 3/.test(parseQuestion(q).part))).toBe(false);
    const shown = checkInSet(FALLBACK_ENTRY).shown;
    expect(shown.length).toBe(30);
    expect(shown.map(q => -q.id)).not.toContain(32);                                  // washed hands: Reminder 1
    expect(shown.map(q => -q.id)).not.toContain(36);                                  // gloves changed: Reminder 2
    expect(checkInSet(FALLBACK_ENTRY).covered).toEqual([{ id: -32, reminder: 0 }, { id: -36, reminder: 1 }]);
    expect(checkInSet(FALLBACK_ENTRY).signText).toBe(SIGN_TEXT);
    // keeps the document's wording, and no non-critical Part 1/2 item survives
    shown.forEach(q => { const d = DOC_ITEMS.find(([n]) => -q.id === n)!; expect(parseQuestion(q).text).toBe(d[5]); expect(d[4]).toBe(true); });
    expect(checkInSet(FALLBACK_EXIT).sent).toEqual([]);                               // Check-Out rows are never Check-In
  });
  it('groups the shown items by their document sections (11 sections)', () => {
    expect(sections.map(s => s.title.split(' ')[0])).toEqual(['1B', '1C', '1D', '2A', '2B', '2C', '2D', '2E', '2F', '2G', '2H']);
  });
});

describe('section progress, Next gating and Review', () => {
  it('Next is enabled only when the section is fully answered, and says why when not', () => {
    const empty = emptyState();
    expect(gate(sections[0], empty)).toEqual({ ok: false, why: 'Answer 3 more items to continue.' });
    const one = { ...empty, answers: { [sections[0].items[0].id]: 'Yes' as Answer } };
    expect(gate(sections[0], one).why).toBe('Answer 2 more items to continue.');
    const full = state(() => 'Yes');
    expect(gate(sections[0], full)).toEqual({ ok: true, why: '' });
  });
  it('a critical No still needs a note before Next', () => {
    const st = state(p => (p.id === sections[0].items[0].id ? 'No' : 'Yes'));
    expect(gate(sections[0], st)).toEqual({ ok: false, why: 'Add a note to each critical item answered No.' });
    st.notes[sections[0].items[0].id] = 'Found a problem';
    expect(gate(sections[0], st).ok).toBe(true);
  });
  it('counts answered of total and sections done; firstOpen is the first unfinished section, then the Review step', () => {
    const st = state(p => (sections[0].items.some(x => x.id === p.id) ? 'Yes' : undefined));
    expect(totals(sections, st)).toEqual({ answered: 3, total: 30, sectionsDone: 1 });
    expect(firstOpen(sections, st)).toBe(1);
    expect(firstOpen(sections, state(() => 'Yes'))).toBe(sections.length);
    expect(summaryLine(sections[0], st)).toBe('3 answered');
  });
  it('Review lists every No, Fail and out-of-range reading, critical first', () => {
    const fridge = all.find(p => p.unit === '°F' && /Reach-in refrigerator/.test(p.text))!;
    const freezer = all.find(p => p.unit === '°F' && /Freezer/.test(p.text))!;
    const first = sections[0].items[0];
    const pf = all.find(p => p.type === 'pf' && !p.unit)!;
    const st = state(p => (p.id === first.id || p.id === pf.id ? 'No' : 'Yes'), { [fridge.id]: '45', [freezer.id]: '-2' });
    const flags = reviewFlags(sections, st, id => num(id));
    expect(flags.map(f => [f.no, f.why])).toEqual(expect.arrayContaining([[num(first.id), 'No'], [num(pf.id), 'Fail'], [num(fridge.id), 'Out of range']]));
    expect(flags.some(f => f.id === freezer.id)).toBe(false);                         // -2 is within "0°F or below"
    expect(flags.every(f => f.critical)).toBe(true);                                  // every item in this set is critical, so the order is the document's
    expect(flags.map(f => f.id)).toEqual(all.filter(p => flags.some(f => f.id === p.id)).map(p => p.id));
  });
  it('critical flags come before non-critical ones', () => {
    const mixed = sectionsOf([{ id: 1, kind: 'Exit', order: 10, text: 'PART 3|3A X|yn|-|Plain item' }, { id: 2, kind: 'Exit', order: 20, text: 'PART 3|3A X|yn|c|Critical item' }]);
    const st: IStructuredState = { answers: { 1: 'No', 2: 'No' }, notes: {}, values: {}, session: {} };
    expect(reviewFlags(mixed, st, String).map(f => f.id)).toEqual([2, 1]);
  });
  it('readings: only a limit the item itself states is checked ("must be 40°F or below")', () => {
    expect(readingLimit('Reach-in refrigerator / cooler temperature — must be 40°F or below before any food is stored.')).toBe(40);
    expect(readingLimit('Freezer temperature — must be 0°F or below.')).toBe(0);
    expect(readingLimit('Calibration reading confirmed: _______ °F')).toBeUndefined();
    const p = parseQuestion({ id: 1, text: 'PART 1|1D X|tf+°F|c|Freezer temperature — must be 0°F or below.' });
    const sani = { ...p, text: 'Chlorine: 50–100 ppm  OR  Quaternary ammonium: 200–400 ppm. Actual reading: _______ ppm' };
    expect(['38', '75', '150', '300'].map(v => readingState(sani, v))).toEqual(['out', 'in', 'out', 'in']);
    expect(readingState(p, '0')).toBe('in'); expect(readingState(p, '5')).toBe('out'); expect(readingState(p, 'abc')).toBeUndefined();
  });
});

import { titleCase } from './checklistDoc';
describe('titleCase (client: Title Case everywhere)', () => {
  it('keeps the same words, changes only the capitals', () => {
    expect(titleCase('DRESS CODE & PERSONAL READINESS')).toBe('Dress Code & Personal Readiness');
    expect(titleCase('IF YOU ARE THE LAST PERSON ON-SITE')).toBe('If You Are The Last Person On-Site');
    expect(titleCase('HACCP PLAN & FOOD SAFETY SYSTEMS (IF APPLICABLE)')).toBe('HACCP Plan & Food Safety Systems (If Applicable)');
    expect(titleCase('PART 2 — FOOD SAFETY COMPLIANCE (BEFORE FOOD PREP BEGINS)')).toBe('Part 2 — Food Safety Compliance (Before Food Prep Begins)');
  });
});

// ---- Staff-editable rows (list over fallback) -------------------------------------------------------------------------------------
const E = (id: number, order: number, section: string, type: string, text: string, c: string = '-'): IChecklistQuestion => ({ id, kind: 'Entry', order, text: `PART 1|${section}|${type}|${c}|${text}` });
const listRows: IChecklistQuestion[] = FALLBACK_ENTRY.concat([
  E(501, 9110, 'Check-In Questions', 'yn', 'Is your hair tied back?'),
  E(502, 9120, 'Check-In Questions', 'yn', 'Are your nails short?'),
  E(503, 9210, 'Reminders', 'ack@32', 'Wash hands now.'),
  E(504, 9220, 'Reminders', 'ack', 'Wipe the bench.'),
  E(505, 9310, 'Sign Here', 'ack', 'I agree to the rules.')
]);

describe('Check-In rows from the list', () => {
  it('list rows override the fallback, questions go out as Wellness, reminders and sign text come from rows', () => {
    const set = checkInSet(withFallback(listRows, 'Entry'));
    expect(set.questions.map(q => [q.id, q.kind, parseQuestion(q).text])).toEqual([[501, 'Wellness', 'Is your hair tied back?'], [502, 'Wellness', 'Are your nails short?']]);
    expect(set.reminders).toEqual([{ text: 'Wash hands now.', covers: ['32'] }, { text: 'Wipe the bench.', covers: [] }]);
    expect(set.signText).toBe('I agree to the rules.');
    expect(set.sent.some(q => [501, 502, 503, 504, 505].indexOf(q.id) >= 0)).toBe(false);      // those sections are not items
  });
  it('covered critical items are hidden and answered Yes by their reminder; only the covers named in the row', () => {
    const set = checkInSet(withFallback(listRows, 'Entry'));
    expect(set.covered).toEqual([{ id: -32, reminder: 0 }]);                                    // item 36 no longer covered: it is shown
    expect(set.shown.map(q => q.id)).not.toContain(-32);
    expect(set.shown.map(q => q.id)).toContain(-36);
    expect(set.sent.map(q => q.id)).toContain(-32);                                             // still sent, so the record holds it
  });
  it('a staff-added Entry row shows under its section, critical or not, and a non-critical document slot does not', () => {
    const add = listRows.concat([E(601, 10010, 'Back door', 'yn', 'Is the back door locked?'), E(602, 10020, '1C New', 'pf', 'Light on?', 'c'), E(603, 715, 'Odd', 'yn', 'Between items'), E(604, 320, 'Doc', 'yn', 'Not critical item on slot 32')]);
    const shown = checkInSet(withFallback(add, 'Entry')).shown.map(q => q.id);
    expect(shown).toEqual(expect.arrayContaining([601, 602, 603]));
    expect(shown).not.toContain(604);
    expect(sectionsOf(checkInSet(withFallback(add, 'Entry')).shown).map(s => s.title)).toContain('Back door');
  });
  it('an inactive row is not read (the reader asks Active = Yes), so it is absent; nothing active in a section uses the fallback', () => {
    const noQ = checkInSet(withFallback(listRows.filter(q => q.id !== 501 && q.id !== 502), 'Entry'));
    expect(noQ.questions.map(q => parseQuestion(q).text)).toEqual(CHECKIN_QUESTION_TEXTS);
    expect(checkInSet(withFallback(listRows.filter(q => q.id !== 504), 'Entry')).reminders.map(r => r.text)).toEqual(['Wash hands now.']);
    expect(checkInSet(withFallback(listRows.filter(q => q.id !== 503 && q.id !== 504), 'Entry')).reminders.map(r => r.text)).toEqual(REMINDERS);
  });
  it('Check-Out shows every active Exit row, including one staff add', () => {
    const exit: IChecklistQuestion[] = FALLBACK_EXIT.concat([{ id: 700, kind: 'Exit', order: 20000, text: 'PART 3|Extra|yn|-|Taps off?' }]);
    expect(withFallback(exit, 'Exit').map(q => q.id)).toEqual(exit.slice().sort((a, b) => a.order - b.order).map(q => q.id));
  });
  it('the ack type parses with its covers and answers Yes/No', () => {
    expect(parseQuestion({ id: 1, text: 'PART 1|Reminders|ack@32,101a|-|Hi' })).toMatchObject({ type: 'ack', covers: ['32', '101A'], text: 'Hi', structured: true });
  });
});
