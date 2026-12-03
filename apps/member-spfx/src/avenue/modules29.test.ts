import { FALLBACK_ENTRY, FALLBACK_EXIT, useBundledChecklist, withFallback } from './checklistFallback';
import { EVENT_ARRIVAL, EVENT_DEPARTURE, eventChecklistsOpen } from './eventChecklist';
import { parseQuestion, sectionsOf, validateStructured, emptyState, STRUCTURED, type IStructuredState } from './checklistModel';
import { toCheckInItem, validateCheckIn, type ICheckInInput } from './checkin';
import { docsFor, isMobileMember, onbByType, ONB_DOCS } from './onboardingDocs';
import { emptyHaccp, haccpToText, validateHaccp } from './haccp';
import { validateDocument } from './documents';
import type { IChecklistQuestion } from './contracts';

function fill(qs: IChecklistQuestion[], base: IStructuredState = emptyState()): IStructuredState {
  const st: IStructuredState = { ...base, answers: { ...base.answers }, values: { ...base.values } };
  qs.map(parseQuestion).forEach(p => { st.answers[p.id] = 'Yes'; if (p.unit) { st.values[p.id] = '38'; } });
  return st;
}
const head = { fsmName: 'Ana', fsmCert: 'C1', permitNo: 'P1', products: 'Rice' };

describe('structured checklists', () => {
  it('bundles the 3 Dec client entry (67 of items 1-70) and exit (31 of 71-105) in the document\'s words, numbered as the document', () => {
    expect(FALLBACK_ENTRY.length).toBe(67);
    expect(FALLBACK_EXIT.length).toBe(31);
    expect(sectionsOf(FALLBACK_ENTRY).map(s => s.title.slice(0, 2))).toEqual(['1B', '1C', '1D', '2A', '2B', '2C', '2D', '2E', '2F', '2G', '2H']);
    expect(sectionsOf(FALLBACK_EXIT).map(s => s.title.slice(0, 2))).toEqual(['3A', '3B', '3C', '3D', '3E', '3F', '3G']);
    expect(sectionsOf(FALLBACK_ENTRY).filter(s => s.part === 'PART 1').length).toBe(3);
    // Left out (Avenue records or enforces them): 1, 2, 3, 102-105 (CHECKLIST_ITEMS_TO_REVIEW.md).
    const nos = FALLBACK_ENTRY.concat(FALLBACK_EXIT).map(q => q.order / 10);
    expect(nos[0]).toBe(4);
    expect(nos[nos.length - 1]).toBe(101);
    [1, 2, 3, 102, 103, 104, 105].forEach(n => expect(nos).not.toContain(n));
    // Exact document wording: dashes and capitals kept.
    expect(parseQuestion(FALLBACK_ENTRY[0]).text).toBe('You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs).');
    expect(sectionsOf(FALLBACK_ENTRY)[1].title).toBe('1C PRE-SESSION WALK-THROUGH — FACILITY SURFACES & CLEANLINESS');
    expect(FALLBACK_ENTRY.concat(FALLBACK_EXIT).map(parseQuestion).filter(p => p.critical).length).toBe(44 - 4);   // 3, 103, 104, 105 were critical
    expect(new Set(FALLBACK_ENTRY.concat(FALLBACK_EXIT, EVENT_ARRIVAL, EVENT_DEPARTURE).map(q => q.id)).size).toBe(67 + 31 + EVENT_ARRIVAL.length + EVENT_DEPARTURE.length);
    expect(JSON.stringify([FALLBACK_ENTRY, FALLBACK_EXIT])).not.toContain('3124');
  });
  it('parses the question encoding, keeps "|" in the text, and treats plain text as a legacy Yes/No question', () => {
    const p = parseQuestion({ id: 1, text: 'Part 2|2C Probe|pf|c|Poultry 165°F | Ground meat 155°F' });
    expect([p.part, p.section, p.type, p.critical, p.allowNA, p.text]).toEqual(['Part 2', '2C Probe', 'pf', true, true, 'Poultry 165°F | Ground meat 155°F']);
    expect(parseQuestion({ id: 2, text: 'tf+°F' }).structured).toBe(false);
    expect(parseQuestion({ id: 3, text: 'Part 1|1D|tf+°F|-|Temp' }).unit).toBe('°F');
    expect(parseQuestion({ id: 4, text: 'Sample: Clean?' })).toMatchObject({ structured: false, type: 'yn', critical: false });
  });
  it('the list wins once it has v2 rows; the fallback is used only when that kind has none', () => {
    const own: IChecklistQuestion[] = [{ id: 7, kind: 'Entry', text: 'Part 1|1A Sign-in|yn|-|Checked in?', order: 1 }];
    expect(withFallback(own, 'Entry')).toEqual(own);
    expect(withFallback(own, 'Exit')).toBe(FALLBACK_EXIT);
    expect(withFallback(own, 'Wellness')).toEqual([]);
  });
  it('bundled checklist rule, per kind: no v2 row (empty, Sample rows, or old plain questions) uses it', () => {
    const row = (id: number, text: string, kind: IChecklistQuestion['kind'] = 'Entry'): IChecklistQuestion => ({ id, kind, text, order: id });
    expect(useBundledChecklist([])).toBe(true);
    expect(useBundledChecklist([row(1, 'Sample: Clean?'), row(2, '  sample: Dry?')])).toBe(true);
    expect(useBundledChecklist([row(1, 'Sample: Clean?'), row(2, 'Floors swept?')])).toBe(true);
    expect(useBundledChecklist([row(1, 'Part 3|3A Food|yn|c|Stored?')])).toBe(false);
    expect(withFallback([row(1, 'Sample: Clean?')], 'Entry')).toBe(FALLBACK_ENTRY);
    expect(withFallback([row(1, 'Floors swept?')], 'Entry')).toBe(FALLBACK_ENTRY);
    // The 30 Nov live case: Exit had "Kitchen Clean?" plus six Sample rows while Entry was v2. Exit must use the client checklist too.
    const live: IChecklistQuestion[] = [row(1, 'Part 1|1A Sign-in|yn|-|Checked in?'), row(2, 'Kitchen Clean?', 'Exit')]
      .concat([3, 4, 5, 6, 7, 8].map(n => row(n, `Sample: exit ${n}`, 'Exit')));
    expect(withFallback(live, 'Exit')).toBe(FALLBACK_EXIT);
    expect(withFallback(live, 'Entry')).toHaveLength(1);
    // Wellness has no bundled document: real rows stay, Sample-only shows none.
    expect(withFallback([row(1, 'Sample: Well?', 'Wellness')], 'Wellness')).toEqual([]);
    expect(withFallback([row(1, 'Feeling well?', 'Wellness'), row(2, 'Sample: x', 'Wellness')], 'Wellness')).toHaveLength(2);
  });
  it('blocks finishing: header fields, readings, and a note on every critical No', () => {
    const base = fill(FALLBACK_ENTRY, { ...emptyState(), session: head });
    expect(validateStructured('Entry', FALLBACK_ENTRY, base)).toEqual([]);
    expect(validateStructured('Entry', FALLBACK_ENTRY, { ...base, session: { ...head, fsmName: '' } }).join(' ')).toContain('Food Service Manager on duty');
    const crit = FALLBACK_ENTRY.map(parseQuestion).filter(p => p.critical)[0];
    const bad: IStructuredState = { ...base, answers: { ...base.answers, [crit.id]: 'No' } };
    expect(validateStructured('Entry', FALLBACK_ENTRY, bad).join(' ')).toContain('critical');
    expect(validateStructured('Entry', FALLBACK_ENTRY, { ...bad, notes: { [crit.id]: 'Sink has no soap' } })).toEqual([]);
    const temp = FALLBACK_ENTRY.map(parseQuestion).filter(p => p.unit)[0];
    expect(validateStructured('Entry', FALLBACK_ENTRY, { ...base, values: { ...base.values, [temp.id]: 'warm' } }).length).toBeGreaterThan(0);
    const noNA = FALLBACK_ENTRY.map(parseQuestion).filter(p => p.type === 'yn')[0];
    expect(validateStructured('Entry', FALLBACK_ENTRY, { ...base, answers: { ...base.answers, [noNA.id]: 'N/A' } }).length).toBeGreaterThan(0);
  });
  it('client 2 Dec: "HACCP plan required?" is not asked; the entry record still says a plan is required and on file', () => {
    expect(STRUCTURED.Entry.head.map(f => f.key)).toEqual(['fsmName', 'fsmCert', 'permitNo', 'products']);
    const st: IStructuredState = fill(FALLBACK_ENTRY, { ...emptyState(), session: head });
    expect(validateStructured('Entry', FALLBACK_ENTRY, st)).toEqual([]);
    const input: ICheckInInput = { facilityId: 'f', bookingId: 'b1', kind: 'Entry', answers: st.answers, notes: {}, values: st.values, session: st.session };
    const rows = JSON.parse(toCheckInItem(input, FALLBACK_ENTRY, 'chk-h').Answers as string) as Record<string, unknown>[];
    expect(rows.filter(r => r.q === 'HACCP plan required?')).toEqual([{ q: 'HACCP plan required?', a: 'Info', v: 'Yes, on file in Avenue' }]);
    expect(rows.slice(0, 5).map(r => r.a)).toEqual(['Info', 'Info', 'Info', 'Info', 'Info']);   // header values first, then the items
  });
  it('exit needs the attestation and a typed name; the intake item keeps notes, readings and header values', () => {
    const st = fill(FALLBACK_EXIT);
    expect(validateStructured('Exit', FALLBACK_EXIT, st).length).toBeGreaterThan(0);
    const done: IStructuredState = { ...st, session: { signedName: 'Ana Diaz', attested: 'yes' } };
    expect(validateStructured('Exit', FALLBACK_EXIT, done)).toEqual([]);
    const input: ICheckInInput = { facilityId: 'f', bookingId: 'b1', kind: 'Exit', answers: done.answers, notes: { [FALLBACK_EXIT[0].id]: 'ok' }, values: done.values, session: done.session };
    expect(validateCheckIn(input, FALLBACK_EXIT)).toEqual([]);
    const item = toCheckInItem(input, FALLBACK_EXIT, 'chk-1');
    const rows = JSON.parse(item.Answers as string) as Record<string, unknown>[];
    expect(item).toMatchObject({ Kind: 'Exit', AllPassed: true, BookingId: 'b1' });
    expect(rows.some(r => r.a === 'Info' && r.v === 'Ana Diaz')).toBe(true);
    expect(rows.find(r => r.n === 'ok')).toMatchObject({ a: 'Yes' });
    expect(rows.find(r => r.v === '38 °F')).toBeTruthy();
    expect(toCheckInItem({ ...input, answers: { ...done.answers, [FALLBACK_EXIT[1].id]: 'No' } }, FALLBACK_EXIT, 'chk-2').AllPassed).toBe(false);
  });
  it('3G (last person on-site) is asked only when ticked; the record says which, and the 3G answers travel only then', () => {
    const g = FALLBACK_EXIT.filter(q => parseQuestion(q).section.indexOf('3G') === 0);
    expect(g.map(q => q.order / 10)).toEqual([100, 101]);
    const others = fill(FALLBACK_EXIT.filter(q => g.indexOf(q) < 0));
    const base: IStructuredState = { ...others, session: { signedName: 'Ana Diaz', attested: 'yes' } };
    expect(validateStructured('Exit', FALLBACK_EXIT, base)).toEqual([]);                                   // not last: 3G not needed
    expect(validateStructured('Exit', FALLBACK_EXIT, { ...base, session: { ...base.session, lastPerson: 'yes' } }).length).toBeGreaterThan(0);
    const rowsOf = (st: IStructuredState): Record<string, unknown>[] => JSON.parse(toCheckInItem({ facilityId: 'f', bookingId: 'b', kind: 'Exit', answers: st.answers, values: st.values, session: st.session }, FALLBACK_EXIT, 'x').Answers as string);
    expect(rowsOf(base).find(r => r.q === 'Last person on-site')).toMatchObject({ a: 'Info', v: 'No' });
    expect(rowsOf(base).some(r => String(r.s || '').indexOf('3G') === 0)).toBe(false);
    const last: IStructuredState = { ...fill(FALLBACK_EXIT), session: { signedName: 'Ana Diaz', attested: 'yes', lastPerson: 'yes' } };
    expect(rowsOf(last).filter(r => String(r.s || '').indexOf('3G') === 0).length).toBe(2);
    expect(rowsOf(last).find(r => r.q === 'Last person on-site')).toMatchObject({ v: 'Yes' });
  });
  it('event checklists: arrival needs attendant, alcohol status and signature; open only for approved requests', () => {
    expect(eventChecklistsOpen('Approved · invoices follow')).toBe(true);
    expect(eventChecklistsOpen('Declined')).toBe(false);
    expect(eventChecklistsOpen(undefined)).toBe(false);
    const st = fill(EVENT_ARRIVAL);
    expect(validateStructured('EventArrival', EVENT_ARRIVAL, st).length).toBeGreaterThan(0);
    const ok: IStructuredState = { ...st, session: { attendant: 'Sam', alcohol: 'No alcohol at this event', signedName: 'Rita' } };
    expect(validateStructured('EventArrival', EVENT_ARRIVAL, ok)).toEqual([]);
    const input: ICheckInInput = { facilityId: 'f', bookingId: 'evt-1', kind: 'EventArrival', answers: ok.answers, values: ok.values, session: ok.session };
    expect(toCheckInItem(input, EVENT_ARRIVAL, 'evc-1')).toMatchObject({ Kind: 'EventArrival', Title: 'Event arrival checklist', BookingId: 'evt-1' });
    expect(validateStructured('EventDeparture', EVENT_DEPARTURE, { ...fill(EVENT_DEPARTURE), session: { signedName: 'Rita' } })).toEqual([]);
  });
});

describe('required documents and HACCP', () => {
  it('lists the client documents: A for all, B for mobile, no CIVICS, FSM and licence as two uploads each', () => {
    expect(docsFor('A').map(d => d.label)).toEqual(['Government-Issued Photo ID — Driver\'s License (Front)', 'Government-Issued Photo ID — Driver\'s License (Back)', 'Worker\'s Compensation — Exclusion Certificate OR Certificate of Compliance', 'Food Service Manager (FSM) Certificate', 'Food Service Manager (FSM) Card', 'Good Standing Screenshot — MD Business Express', 'Business Insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured', 'Completed HACCP Intake Questionnaire', 'Business Logo', 'Copy of Menu']);
    expect(docsFor('B').map(d => d.type)).toEqual(['Vehicle registration', 'Floor plan']);
    expect(JSON.stringify(ONB_DOCS)).not.toMatch(/civics/i);
    expect(onbByType('Menu')?.noExpiry).toBe(true);
  });
  it('mobile members come from the plan; unknown stays undefined', () => {
    expect(isMobileMember(undefined)).toBeUndefined();
    expect(isMobileMember({ status: 'Active' })).toBeUndefined();
    expect(isMobileMember({ planId: 'p1', planName: 'Mobile Kitchen 20' })).toBe(true);
    expect(isMobileMember({ planId: 'p2', planName: 'Emerging 40' })).toBe(false);
  });
  it('HACCP: validates, writes readable text, and allows a text file only for its own type', () => {
    const a = emptyHaccp('es');
    expect(validateHaccp(a).length).toBeGreaterThan(0);
    a.items = [{ name: 'Tamales', ingredients: 'masa, pork', process: '3' }];
    Object.assign(a, { packaging: 'Foil trays', supplier: 'Restaurant Depot', shelfLife: '5 days', storage: ['chilled', 'frozen'] });
    expect(validateHaccp(a)).toEqual([]);
    const t = haccpToText(a, 'Casa Diaz');
    expect(t).toContain('Answered in: Spanish');
    expect(t).toContain('1. Tamales | Process 3 (cook, cool and reheat) | Raw ingredients: masa, pork');
    expect(t).toContain('Storage: Chilled, Frozen');
    const base = { facilityId: 'f', issueDate: '2026-11-01', expiryDate: '2099-12-31', file: { name: 'haccp-questionnaire.txt', size: 100 } };
    expect(validateDocument({ ...base, docType: 'HACCP questionnaire' })).toEqual([]);
    expect(validateDocument({ ...base, docType: 'Menu' })).toContain('Attach a PDF, JPEG or PNG file.');
  });
});
