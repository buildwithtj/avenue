// Entry and exit checklists (CHK-01). The questions come from AvenueChecklistQuestions, which Flavors maintains;
// the question set and pass/fail criteria are still open (Q-10). [PROPOSED] A checklist "passes" when every answer is
// Yes; staff see every answer either way, and no automatic consequence follows from a fail (CHK-05).

import type { AnyCheckInKind, IChecklistQuestion } from './contracts';
import { isStructured, structuredKind, toAnswerEntries, validateStructured, plainText } from './checklistModel';

/** N/A only exists on Pass/Fail/N/A items of the structured checklists (checklistModel). */
export type Answer = 'Yes' | 'No' | 'N/A';

export interface ICheckInInput {
  facilityId: string;
  bookingId: string;
  kind: AnyCheckInKind;
  answers: Record<number, Answer>;
  /** Structured checklists: a note per item (required on a critical No), a reading per item, and the header and sign-off fields. */
  notes?: Record<number, string>;
  values?: Record<number, string>;
  session?: Record<string, string>;
  /** Wellness only (Q-M6 default): the team member these answers belong to; the lead's account sends it. */
  personName?: string;
}

export function validateCheckIn(input: ICheckInInput, questions: IChecklistQuestion[]): string[] {
  const relevant: IChecklistQuestion[] = questions.filter(q => q.kind === input.kind);
  if (structuredKind(input.kind) && isStructured(relevant)) {
    const errors: string[] = validateStructured(input.kind, questions, { answers: input.answers, notes: input.notes || {}, values: input.values || {}, session: input.session || {} });
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(input.bookingId)) { errors.unshift('Choose one of your approved reservations.'); }
    return errors;
  }
  const errors: string[] = [];
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(input.bookingId)) {
    errors.push('Choose one of your approved reservations.');
  }
  const name: string = (input.personName || '').trim();
  if (input.kind === 'Wellness' && (name.length < 2 || name.length > 80)) {
    errors.push('Enter the team member\'s name (2 to 80 characters).');
  }
  if (relevant.length === 0) {
    errors.push('Flavors has not set up this checklist yet.');
  } else if (relevant.some(q => input.answers[q.id] !== 'Yes' && input.answers[q.id] !== 'No')) {
    errors.push('Answer every question.');
  }
  return errors;
}

/** The intake item. Answers are stored with the question text so the record stays readable if questions change. */
export function toCheckInItem(input: ICheckInInput, questions: IChecklistQuestion[], submissionId: string): Record<string, unknown> {
  const relevant: IChecklistQuestion[] = questions.filter(q => q.kind === input.kind).sort((a, b) => a.order - b.order);
  if (structuredKind(input.kind) && isStructured(relevant)) {
    const entries: Record<string, unknown>[] = toAnswerEntries(input.kind, questions, { answers: input.answers, notes: input.notes || {}, values: input.values || {}, session: input.session || {} });
    const title: string = input.kind === 'EventArrival' ? 'Event arrival checklist' : input.kind === 'EventDeparture' ? 'Event departure checklist' : `${input.kind} checklist`;
    return { Title: title, FacilityId: input.facilityId, SubmissionId: submissionId, BookingId: input.bookingId, Kind: input.kind, Answers: JSON.stringify(entries), AllPassed: entries.every(x => x.a !== 'No') };
  }
  const answers: { q: string; a: Answer }[] = relevant.map(q => ({ q: plainText(q.text), a: input.answers[q.id] }));
  const person: string | undefined = input.kind === 'Wellness' ? (input.personName || '').trim() : undefined;
  return {
    Title: person ? `Wellness check: ${person}` : `${input.kind} checklist`,
    ...(person ? { PersonName: person } : {}),
    FacilityId: input.facilityId,
    SubmissionId: submissionId,
    BookingId: input.bookingId,
    Kind: input.kind,
    Answers: JSON.stringify(answers),
    AllPassed: answers.every(x => x.a === 'Yes')
  };
}
