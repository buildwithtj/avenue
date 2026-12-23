import * as checklist from './checklist';
import { FACE_CHOICES, REMINDERS_KEY, SIGN_KEY, WELLNESS_FACES } from './checklistDoc';
import { toCheckInItem, validateCheckIn } from './checkin';
import type { IChecklistQuestion } from './contracts';

const Q: IChecklistQuestion[] = [{ id: 4, kind: 'Wellness', text: 'Feeling well?', order: 1 }, { id: 1, kind: 'Entry', text: 'Clean?', order: 1 }];

describe('wellness check-in', () => {
  it('needs a person name and only the wellness questions', () => {
    const base = { facilityId: 'f', bookingId: 'b1', kind: 'Wellness' as const, answers: { 4: 'Yes' as const } };
    expect(validateCheckIn(base, Q)).toEqual(['Enter the team member\'s name (2 to 80 characters).']);
    expect(validateCheckIn({ ...base, personName: 'Ana' }, Q)).toEqual([]);
  });
  it('records the person on its own item, answers with question text', () => {
    const item = toCheckInItem({ facilityId: 'f', bookingId: 'b1', kind: 'Wellness', answers: { 4: 'No' }, personName: ' Ana ' }, Q, 's1');
    expect(item).toMatchObject({ Kind: 'Wellness', PersonName: 'Ana', Title: 'Wellness check: Ana', AllPassed: false });
    expect(JSON.parse(item.Answers as string)).toEqual([{ q: 'Feeling well?', a: 'No' }]);
    expect(toCheckInItem({ facilityId: 'f', bookingId: 'b1', kind: 'Entry', answers: { 1: 'Yes' } }, Q, 's2').PersonName).toBeUndefined();
  });
  it('client 5 Dec: no Check-In countdown exists any more (Check-In stays open until it is completed)', () => {
    expect((checklist as unknown as Record<string, unknown>).checkInCountdown).toBeUndefined();
  });
  it('Wellness Check-In: 1B questions keep section and critical mark; faces, reminders and signature travel as Info', () => {
    const q1b: IChecklistQuestion = { id: -7, kind: 'Wellness', order: 70, text: 'PART 1|1B DRESS CODE & PERSONAL READINESS|yn|c|Free of illness.' };
    const faces = { 'Mental Wellness': 'Good', 'Emotional Wellness': 'Okay', 'Physical Wellness': 'Not good' };
    const input = { facilityId: 'f', bookingId: 'b1', kind: 'Wellness' as const, answers: { [-7]: 'No' as const }, personName: 'Ana', session: { ...faces, [REMINDERS_KEY]: 'Yes', [SIGN_KEY]: 'Ana Diaz' } };
    expect(validateCheckIn(input, [q1b])).toEqual([]);
    expect(validateCheckIn({ ...input, session: { ...input.session, 'Mental Wellness': 'Great' } }, [q1b])).toEqual(['Choose a face for Mental, Emotional and Physical Wellness.']);
    expect(validateCheckIn({ ...input, answers: {} }, [])).toEqual([]);   // no Yes/No questions at all: the faces are enough
    const rows = JSON.parse(toCheckInItem(input, [q1b], 's1').Answers as string);
    expect(rows[0]).toEqual({ q: 'Free of illness.', a: 'No', c: 1, s: '1B DRESS CODE & PERSONAL READINESS' });
    expect(rows.slice(1)).toEqual(WELLNESS_FACES.map(k => ({ q: k, a: 'Info', v: faces[k as keyof typeof faces] })).concat([{ q: REMINDERS_KEY, a: 'Info', v: 'Yes' }, { q: SIGN_KEY, a: 'Info', v: 'Ana Diaz' }]));
    expect(FACE_CHOICES.map(c => c.value)).toEqual(['Good', 'Okay', 'Not good']);
  });
});
