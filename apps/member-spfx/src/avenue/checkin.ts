// Entry and exit checklists (CHK-01). The questions come from AvenueChecklistQuestions, which Flavors maintains;
// the question set and pass/fail criteria are still open (Q-10). [PROPOSED] A checklist "passes" when every answer is
// Yes; staff see every answer either way, and no automatic consequence follows from a fail (CHK-05).

import type { AnyCheckInKind, IChecklistQuestion, IMyCheckIn } from './contracts';
import { isStructured, parseQuestion, structuredKind, toAnswerEntries, validateStructured } from './checklistModel';
import { REMINDERS_KEY, SIGN_KEY, itemNumber } from './checklistDoc';
import { checklistText } from './checklistText';
import { ATTACH_EXTENSIONS, MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES } from './support';

// ---- Check-In / Check-Out photos (client 5 Dec 2026, Part 2 §6.3) ------------------------------------------------------------
// Photos are attached to the member's own AvenueCheckInSubmissions item (the Messages mechanism: readSource.submitCheckIn).
// Slots: a document item number ("74") or ISSUE_SLOT (the optional issue / concern / repair photos).
/** Check-Out items (client's document numbers) that need at least one photo before the member can send. */
export const REQUIRED_PHOTO_ITEMS: string[] = ['74', '75', '76', '77', '78', '79'];
export const ISSUE_SLOT: string = 'issue';
/** Photos only (the Messages formats without PDF), each up to the Messages size limit, up to MAX_ATTACHMENTS per slot. */
export const PHOTO_EXTENSIONS: string[] = ATTACH_EXTENSIONS.filter(e => e !== 'pdf');
export const PHOTO_ACCEPT: string = 'image/jpeg,image/png,image/heic,image/heif,image/webp,.jpg,.jpeg,.png,.heic,.heif,.webp';
export const MAX_PHOTOS_PER_SLOT: number = MAX_ATTACHMENTS;

export function validatePhotos(files: { name: string; size: number }[]): string[] {
  const e: string[] = [];
  files.forEach(f => {
    const ext: string = (/\.([^.]+)$/.exec(f.name) || ['', ''])[1].toLowerCase();
    if (PHOTO_EXTENSIONS.indexOf(ext) < 0) { e.push(`${f.name}: add a photo (JPEG, PNG, HEIC or WebP).`); }
    else if (f.size <= 0 || f.size > MAX_ATTACHMENT_BYTES) { e.push(`${f.name}: each photo must be smaller than 10 MB.`); }
  });
  return e;
}

/** The required-photo items present in these Check-Out questions, by the client's item number (order = number x 10). */
export function requiredPhotoSlots(questions: IChecklistQuestion[]): string[] {
  const have: string[] = questions.filter(q => q.kind === 'Exit').map(q => itemNumber(q.order));
  return REQUIRED_PHOTO_ITEMS.filter(n => have.indexOf(n) >= 0);
}

export const missingPhotos = (questions: IChecklistQuestion[], counts: Record<string, number>): string[] => requiredPhotoSlots(questions).filter(n => !((counts[n] || 0) > 0));
export const photoError = (missing: string[]): string => `Add a photo for item${missing.length === 1 ? '' : 's'} ${missing.join(', ')}.`;
export const photoTotal = (counts: Record<string, number>): number => Object.keys(counts).reduce((n, k) => n + Math.max(0, counts[k] || 0), 0);
/** "74: 1, 75: 2, Issue: 1": what the answers record, per item number. */
export const photoSummary = (counts: Record<string, number>): string => REQUIRED_PHOTO_ITEMS.concat(Object.keys(counts).filter(k => k !== ISSUE_SLOT && REQUIRED_PHOTO_ITEMS.indexOf(k) < 0).sort(), [ISSUE_SLOT])
  .filter(k => (counts[k] || 0) > 0).map(k => `${k === ISSUE_SLOT ? 'Issue' : k}: ${counts[k]}`).join(', ');
export const PHOTOS_LABEL: string = 'Photos';

// ---- Employee Check-In and management review (client 24 Dec 2026) ------------------------------------------------------------
// All carried as Info entries in Answers (no new column). PERSON_KEY: the flow may not copy PersonName to the staff record.
export const PERSON_KEY: string = 'Team Member';
/** On the lead's Wellness item: the working team, "; " separated, so other devices list who still has to check in. */
export const TEAM_KEY: string = 'Working Team';
/** On a team member's own Employee Check-In: it never stands in for the lead's Check-In. */
export const EMPLOYEE_KEY: string = 'Employee Check-In';
export const NONE_ON_DUTY: string = 'None on duty';

/** Wellness Check-In values that travel as Info entries (client 5 Dec, Part 2 §6.1), in this order. */
const wellnessInfo = (): string[] => checklistText().faceNames.concat(REMINDERS_KEY, SIGN_KEY, PERSON_KEY, TEAM_KEY, EMPLOYEE_KEY);

const live = (h: IMyCheckIn): boolean => !/^(Not recorded|Uploading)/.test((h.outcome || '').trim());
export const infoValue = (h: IMyCheckIn, key: string): string | undefined => (h.answers || []).filter(a => a.q === key)[0]?.v;
export const isEmployeeCheckIn = (h: IMyCheckIn): boolean => infoValue(h, EMPLOYEE_KEY) !== undefined;

/** The lead's own Wellness item for a reservation: the one naming the working team, else the last that is not an Employee Check-In. */
export function leadCheckIn(history: IMyCheckIn[], bookingId: string): IMyCheckIn | undefined {
  const own: IMyCheckIn[] = history.filter(h => h.bookingId === bookingId && h.kind === 'Wellness' && live(h) && !isEmployeeCheckIn(h));
  return own.filter(h => infoValue(h, TEAM_KEY) !== undefined).pop() || own.pop();
}

export interface IReviewAlert { messageId: string; subject: string; body: string }

const hash = (s: string): string => { let n: number = 5381; for (let i = 0; i < s.length; i++) { n = (n * 33 + s.charCodeAt(i)) % 4294967291; } return n.toString(36); };

/**
 * What management has to review for one reservation, from the member's own sent items: per person a No, the unwell face, or an
 * answer that differs from the lead's; and no FSM on duty. One stable message id per person and reservation (no duplicates on retry).
 */
export function reviewAlerts(history: IMyCheckIn[], bookingId: string, when: string): IReviewAlert[] {
  const tx = checklistText();
  const unwell: string = tx.faces[tx.faces.length - 1].value;
  const lead: IMyCheckIn | undefined = leadCheckIn(history, bookingId);
  const found: Record<string, string[]> = {};
  history.filter(h => h.bookingId === bookingId && h.kind === 'Wellness' && live(h)).forEach(h => {
    const who: string = h.personName || infoValue(h, PERSON_KEY) || 'Team member';
    (h.answers || []).forEach(a => {
      const theirs: string | undefined = lead && lead !== h ? (lead.answers || []).filter(x => x.q === a.q)[0]?.a : undefined;
      const differs: boolean = (a.a === 'Yes' || a.a === 'No') && (theirs === 'Yes' || theirs === 'No') && a.a !== theirs;
      const line: string | undefined = differs ? `${a.q}: ${a.a} (the lead answered ${theirs})` : a.a === 'No' ? `${a.q}: No`
        : tx.faceNames.indexOf(a.q) >= 0 && a.v === unwell ? `${a.q}: ${a.v}` : undefined;
      if (line) {
        found[who] = found[who] || [];
        if (found[who].indexOf(line) < 0) { found[who].push(line); }
      }
    });
  });
  const message = (key: string, subject: string, lines: string[]): IReviewAlert => ({
    messageId: `msg-ci-${hash(bookingId)}-${hash(key)}`,
    subject: `${subject}, ${when}`.slice(0, 120),
    body: [`Reservation: ${when}`].concat(lines, 'Please review.').join('\n').slice(0, 2000)
  });
  const out: IReviewAlert[] = Object.keys(found).map(n => message(n, `Check-In review: ${n}`, [`Team member: ${n}`].concat(found[n])));
  if (history.some(h => h.bookingId === bookingId && h.kind === 'Entry' && live(h) && infoValue(h, 'Food Service Manager on duty') === NONE_ON_DUTY)) {
    out.push(message('fsm|none', 'No FSM on duty', ['Food Service Manager on duty: None on duty']));
  }
  return out;
}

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
  /** Wellness only (Q-M6 default): the team member these answers belong to; the lead's account sends it. Wellness `session` holds
   *  the faces (WELLNESS_FACES), the reminders acknowledgement and the signature (checklistDoc.ts). */
  personName?: string;
  /** Entry / Exit: photos attached per slot (item number or ISSUE_SLOT). readSource sets it from the files it attaches. */
  photos?: Record<string, number>;
}

export function validateCheckIn(input: ICheckInInput, questions: IChecklistQuestion[]): string[] {
  const relevant: IChecklistQuestion[] = questions.filter(q => q.kind === input.kind);
  if (structuredKind(input.kind) && isStructured(relevant)) {
    const errors: string[] = validateStructured(input.kind, questions, { answers: input.answers, notes: input.notes || {}, values: input.values || {}, session: input.session || {} });
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(input.bookingId)) { errors.unshift('Choose one of your approved reservations.'); }
    const missing: string[] = input.kind === 'Exit' ? missingPhotos(relevant, input.photos || {}) : [];
    if (missing.length > 0) { errors.push(photoError(missing)); }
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
  const session: Record<string, string> = input.session || {};
  const tx = checklistText();
  const faces: boolean = input.kind === 'Wellness' && tx.faceNames.some(k => session[k] !== undefined);
  if (faces && tx.faceNames.some(k => !tx.faces.some(c => c.value === session[k]))) {
    errors.push('Choose a face for Mental, Emotional and Physical Wellness.');
  }
  if (relevant.length === 0 && !faces) {
    errors.push('Flavors Culinary Hub | Hyattsville has not set up this checklist yet.');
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
    // PhotoCount only when there are photos, so a check-in without photos writes exactly the fields it always did.
    const total: number = photoTotal(input.photos || {});
    const withPhotos: Record<string, unknown>[] = total > 0 ? entries.concat({ q: PHOTOS_LABEL, a: 'Info', v: photoSummary(input.photos || {}) }) : entries;
    return { Title: title, FacilityId: input.facilityId, SubmissionId: submissionId, BookingId: input.bookingId, Kind: input.kind, Answers: JSON.stringify(withPhotos), AllPassed: entries.every(x => x.a !== 'No'), ...(total > 0 ? { PhotoCount: total } : {}) };
  }
  // Check-In Questions (1B) asked in the Wellness Check-In keep their section and critical mark, so staff and the flow read them as on the Entry.
  const answers: Record<string, unknown>[] = relevant.map(q => {
    const p = parseQuestion(q);
    return { q: p.text, a: input.answers[q.id], ...(p.critical ? { c: 1 } : {}), ...(p.structured ? { s: p.section } : {}) };
  });
  const person: string | undefined = input.kind === 'Wellness' ? (input.personName || '').trim() : undefined;
  const info: Record<string, unknown>[] = input.kind === 'Wellness'
    ? wellnessInfo().filter(k => ((input.session || {})[k] || '').trim()).map(k => ({ q: k, a: 'Info', v: ((input.session || {})[k] || '').trim() }))
    : [];
  return {
    Title: person ? `Wellness check: ${person}` : `${input.kind} checklist`,
    ...(person ? { PersonName: person } : {}),
    FacilityId: input.facilityId,
    SubmissionId: submissionId,
    BookingId: input.bookingId,
    Kind: input.kind,
    Answers: JSON.stringify(answers.concat(info)),
    AllPassed: answers.every(x => x.a === 'Yes')
  };
}
