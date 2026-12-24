import { buildText, checklistText, setChecklistText, TEXT_SECTIONS } from './checklistText';
import { ATTEST, ATTEST_LEAD, ATTEST_TITLE, FACE_CHOICES, PARTS, PROTOCOL, RECORD_NOTE, SECTIONS, WELCOME_TEXT, WELCOME_TITLE, WELLNESS_FACES, REMINDERS, SIGN_TEXT } from './checklistDoc';
import { CHECKIN_QUESTION_TEXTS, checkInSet } from './checklistFlow';
import { FALLBACK_ENTRY } from './checklistFallback';
import { parseQuestion } from './checklistModel';
import { validateCheckIn } from './checkin';
import type { IChecklistQuestion } from './contracts';

// The project tsconfig has no Node types: fs and cwd come through the global require (as in noWholeKitchen.test.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs: { readFileSync(p: string, enc: string): string } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cwd: () => string = require('process').cwd;
const seed = (f: string): IChecklistQuestion[] => (JSON.parse(fs.readFileSync(`${cwd()}/../../schema/${f}`, 'utf8')).rows as { Kind: string; Question: string; SortOrder: number }[])
  .map((r, i) => ({ id: 1000 + i, kind: r.Kind as 'Entry', text: r.Question, order: r.SortOrder }));
const E = (id: number, order: number, section: string, text: string, key: string = 'PART 1'): IChecklistQuestion => ({ id, kind: 'Entry', order, text: `${key}|${section}|ack|-|${text}` });

afterEach(() => setChecklistText([]));

describe('checklist document text: bundled copy is the fallback', () => {
  it('no rows gives exactly the bundled text', () => {
    const t = buildText([]);
    expect([t.welcomeTitle, t.welcomeText, t.faceNames, t.faces, t.protocol, t.attestTitle, t.attestLead, t.attest, t.recordNote])
      .toEqual([WELCOME_TITLE, WELCOME_TEXT, WELLNESS_FACES, FACE_CHOICES, PROTOCOL, ATTEST_TITLE, ATTEST_LEAD, ATTEST, RECORD_NOTE]);
    expect(t.part('part 2')).toEqual({ title: PARTS['PART 2'].title, note: PARTS['PART 2'].note, warn: PARTS['PART 2'].warn });
    expect(t.section('3G IF YOU ARE THE LAST PERSON ON-SITE')).toEqual({ note: SECTIONS['3G'].note, warn: SECTIONS['3G'].warn, lastPerson: true });
    expect(t.section('Other')).toEqual({ note: undefined, warn: undefined, lastPerson: undefined });
  });
});

describe('checklist document text: list rows win', () => {
  const rows: IChecklistQuestion[] = [
    E(1, 9410, 'Welcome Title', 'Hello'), E(2, 9420, 'Welcome Text', 'Start here.'),
    E(3, 9510, 'Wellness Names', 'Body'), E(4, 9520, 'Wellness Names', 'Mind'),
    E(5, 9540, 'Wellness Faces', 'Great|🙂'), E(6, 9550, 'Wellness Faces', 'Poor|🙁'),
    E(7, 9610, 'Part Title', 'PART 1 NEW', 'PART 1'), E(8, 9640, 'Part Note', ' ', 'PART 1'), E(9, 9670, 'Part Warning', 'Careful', 'PART 1'),
    E(10, 9710, 'Section Note', 'Walk the area.', '1C'), E(11, 9750, 'Section Warning', ' ', '3G'),
    E(12, 9810, 'Protocol Title', 'Clean in 3'), E(13, 9820, 'Protocol Lines', 'One'), E(14, 9830, 'Protocol Lines', 'Two'),
    E(15, 9910, 'Attestation Title', 'SIGN OFF'), E(16, 9920, 'Attestation Lead', 'I say:'), E(17, 9930, 'Attestation', 'A'), E(18, 9940, 'Attestation', 'B'), E(19, 9980, 'Record Note', 'Kept.')
  ];
  it('replaces each text, keeps the bundled value for what has no row, and a blank row blanks it', () => {
    const t = buildText(rows);
    expect([t.welcomeTitle, t.welcomeText, t.faceNames, t.faces]).toEqual(['Hello', 'Start here.', ['Body', 'Mind'], [{ value: 'Great', face: '🙂' }, { value: 'Poor', face: '🙁' }]]);
    expect(t.part('PART 1')).toEqual({ title: 'PART 1 NEW', note: '', warn: 'Careful' });
    expect(t.part('PART 3')).toEqual({ title: PARTS['PART 3'].title, note: PARTS['PART 3'].note, warn: PARTS['PART 3'].warn });
    expect(t.section('1C PRE-SESSION').note).toBe('Walk the area.');
    expect(t.section('1D X').note).toBe(SECTIONS['1D'].note);
    expect(t.section('3G LAST').warn).toBeUndefined();
    expect(t.section('3G LAST').note).toBe(SECTIONS['3G'].note);
    expect(t.section('3G LAST').lastPerson).toBe(true);                 // behaviour stays in code
    expect([t.protocol, t.attestTitle, t.attestLead, t.attest, t.recordNote]).toEqual([{ title: 'Clean in 3', lines: ['One', 'Two'] }, 'SIGN OFF', 'I say:', ['A', 'B'], 'Kept.']);
  });
  it('the reader publishes the rows to every screen, and these rows are never Check-In items', () => {
    setChecklistText(rows);
    expect(checklistText().welcomeTitle).toBe('Hello');
    const set = checkInSet(FALLBACK_ENTRY.concat(rows));
    expect(set.sent.some(q => q.id >= 1 && q.id <= 19)).toBe(false);
    expect(TEXT_SECTIONS).toContain('wellness faces');
  });
  it('Wellness validation follows the list names and face values', () => {
    setChecklistText(rows);
    const input = { facilityId: 'f', bookingId: 'b1', kind: 'Wellness' as const, answers: {}, personName: 'Ana', session: { Body: 'Great', Mind: 'Poor' } };
    expect(validateCheckIn(input, [])).not.toContain('Choose a face for Mental, Emotional and Physical Wellness.');
    expect(validateCheckIn({ ...input, session: { Body: 'Good', Mind: 'Poor' } }, [])).toContain('Choose a face for Mental, Emotional and Physical Wellness.');
  });
});

describe('the seed files hold the exact current texts', () => {
  const rows: IChecklistQuestion[] = seed('checklist-checkin.seed.json').concat(seed('checklist-text.seed.json'));
  it('every seed row parses in the encoding', () => {
    expect(rows.length).toBeGreaterThan(40);
    rows.forEach(r => expect(parseQuestion(r).structured).toBe(true));
  });
  it('built from the seed rows, the text is identical to the bundled fallback', () => {
    const plain = (t: ReturnType<typeof buildText>): unknown => ({ ...t, part: ['PART 1', 'PART 2', 'PART 3'].map(k => t.part(k)), section: ['1C X', '1D X', '3C X', '3G X', '1B X'].map(k => t.section(k)) });
    expect(plain(buildText(rows))).toEqual(plain(buildText([])));
  });
  it('the Check-In set from the seed rows equals the fallback set, and nothing else is added', () => {
    const a = checkInSet(FALLBACK_ENTRY.concat(rows.map((r, i) => ({ ...r, id: 5000 + i }))));
    const b = checkInSet(FALLBACK_ENTRY);
    expect(a.questions.map(q => parseQuestion(q).text)).toEqual(CHECKIN_QUESTION_TEXTS);
    expect(a.reminders).toEqual(b.reminders);
    expect(a.reminders.map(r => r.text)).toEqual(REMINDERS);
    // The seed row (and the live list) still holds the 3 Dec wording; the bundled text has the client's full name (24 Dec 2026).
    expect(a.signText).toBe(SIGN_TEXT.replace('Flavors Culinary Hub | Hyattsville.', 'the Flavors shared commercial kitchen.'));
    expect(a.sent.map(q => q.id)).toEqual(b.sent.map(q => q.id));
  });
});
