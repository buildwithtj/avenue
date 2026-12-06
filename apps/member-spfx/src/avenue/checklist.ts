// Pure helpers for the member check-in screen. Rules stay as approved: a checklist is recorded only for the member's own
// APPROVED booking (the flow re-checks), the question set and pass criteria are Flavors' (Q-10), and no automatic consequence
// follows a "No" (CHK-05): staff see every answer. The member screen uses todaysReservations (client 5 Dec); eligibleBookings
// keeps the older loose rule for callers that have no facility.

import type { CheckInKind, IChecklistQuestion, IFacility, IMyCheckIn, IMyRequest } from './contracts';
import { bookingWindows } from './windows';
import type { Answer } from './checkin';
import { dateParts } from './home';
import { displayTimeZone } from './calendar';

const HOUR_MS: number = 60 * 60 * 1000;

/**
 * May a checklist of this kind be started now? Entry: from start - earlyEntryMinutes (0 when the setting is undefined) until the
 * cleaning window ends. Exit: from the start until the cleaning window ends (cleanupEndsUtc). Early entry and cleaning are free, not booked time.
 */
export function checklistAllowed(kind: CheckInKind, booking: IMyRequest, facility: IFacility, now: number): boolean {
  if (booking.status !== 'Approved') { return false; }
  const w = bookingWindows(booking, facility);
  const from: number = Date.parse(kind === 'Entry' ? w.entryOpensUtc : w.startUtc);
  return now >= from && now < Date.parse(w.cleanupEndsUtc);
}

/**
 * Approved bookings a checklist can sensibly be for, soonest first. Without `opts` the existing loose window applies
 * (12 h ago to 24 h ahead). With the facility (and optionally the kind) the booking windows decide: see checklistAllowed.
 */
export function eligibleBookings(bookings: IMyRequest[], now: number, opts?: { facility: IFacility; kind?: CheckInKind }): IMyRequest[] {
  const o = opts;
  return bookings
    .filter(b => o
      ? (o.kind ? checklistAllowed(o.kind, b, o.facility, now) : checklistAllowed('Entry', b, o.facility, now) || checklistAllowed('Exit', b, o.facility, now))
      : b.status === 'Approved' && Date.parse(b.endUtc) > now - 12 * HOUR_MS && Date.parse(b.startUtc) < now + 24 * HOUR_MS)
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
}

/**
 * Client 5 Dec 2026 (Part 2 §6.1): Check-In/Check-Out shows only a reservation that day, current or active; a later one is never
 * offered ("too easy to make a mistake"). It opens `earlyEntryMinutes` before the start (30 when the setting is unset) and does not
 * close until it is completed: there is no countdown and no grace limit. Inside the windows (checklistAllowed) it is offered; after
 * them, on the reservation's own day (facility calendar), it stays while its Check-In or Check-Out is still to do. Soonest first.
 */
export function todaysReservations(bookings: IMyRequest[], history: IMyCheckIn[], facility: IFacility, now: number): IMyRequest[] {
  const f: IFacility = { ...facility, earlyEntryMinutes: facility.earlyEntryMinutes ?? 30 };
  const tz: string = displayTimeZone(facility);
  const day = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
  const done = (id: string, k: CheckInKind): boolean => !!sentFor(history, id, k).sent;
  return bookings
    .filter(b => b.status === 'Approved' && !isNaN(Date.parse(b.startUtc)) && (checklistAllowed('Entry', b, f, now) || checklistAllowed('Exit', b, f, now)
      || (now >= Date.parse(b.startUtc) && day(Date.parse(b.startUtc)) === day(now) && !(done(b.requestId, 'Entry') && done(b.requestId, 'Exit')))))
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
}

/** The booking to pre-select: one in progress, else the soonest. */
export function defaultBooking(eligible: IMyRequest[], now: number): IMyRequest | undefined {
  return eligible.filter(b => Date.parse(b.startUtc) <= now && Date.parse(b.endUtc) > now)[0] || eligible[0];
}

/** Suggest the checklist still to do for a booking. Only a suggestion: the member can switch. */
export function suggestKind(bookingId: string, history: IMyCheckIn[]): CheckInKind {
  const mine: IMyCheckIn[] = history.filter(h => h.bookingId === bookingId);
  const did = (k: CheckInKind): boolean => mine.some(h => h.kind === k);
  return did('Entry') && !did('Exit') ? 'Exit' : 'Entry';
}

export interface IProgress {
  answered: number;
  total: number;
  complete: boolean;
  noCount: number;
}

export function progress(questions: IChecklistQuestion[], answers: Record<number, Answer>): IProgress {
  const answered: number = questions.filter(q => answers[q.id] === 'Yes' || answers[q.id] === 'No').length;
  return { answered, total: questions.length, complete: questions.length > 0 && answered === questions.length, noCount: questions.filter(q => answers[q.id] === 'No').length };
}

export type RecordState = 'recording' | 'recorded' | 'not-recorded';

/** What the member sees for a sent checklist, from the flow's own Outcome text. */
export function recordState(item: IMyCheckIn | undefined): { state: RecordState; text: string } {
  const o: string = ((item && item.outcome) || '').trim();
  if (!item || !o) { return { state: 'recording', text: 'Being recorded…' }; }
  // Part 2 §6.3: photos go up after the item is created (marked "Uploading", cleared when done). A mark left behind means the
  // upload failed: the flow ignores the item, so the member must send again.
  if (o === 'Uploading') { return { state: 'not-recorded', text: 'Not recorded: the photos did not finish uploading, so Flavors has not received this checklist.' }; }
  if (o.indexOf('Not recorded') === 0) { return { state: 'not-recorded', text: o }; }
  if (o.indexOf('Recorded') === 0 || o.indexOf('Already recorded') === 0) { return { state: 'recorded', text: o }; }
  return { state: 'recording', text: o };
}

/** The member's Entry or Exit checklist for a booking: `sent` is one recorded or still pending; else `refused` is the latest the flow refused. */
export function sentFor(history: IMyCheckIn[], bookingId: string, kind: CheckInKind): { sent?: IMyCheckIn; refused?: IMyCheckIn } {
  const mine: IMyCheckIn[] = history.filter(h => h.bookingId === bookingId && h.kind === kind);
  const ok: IMyCheckIn[] = mine.filter(h => recordState(h).state !== 'not-recorded');
  return { sent: ok[ok.length - 1], refused: mine[mine.length - 1] };
}

/**
 * A1: what a sent checklist was for, without ids. The booking's date, time and equipment when the member can read it (own
 * request or the booking mirror); otherwise "Booking" and the day the checklist was sent.
 */
export function sentChecklistLabel(h: IMyCheckIn, booking: IMyRequest | undefined, timeZone: string): string {
  if (booking) {
    const p = dateParts(booking.startUtc, booking.endUtc, timeZone);
    const what: string = booking.equipmentIds && booking.equipmentIds.length > 0 ? booking.equipmentIds.join(', ') : booking.space;
    return `${p.weekday} ${p.month} ${p.day}, ${p.time} · ${what}`;
  }
  if (h.createdUtc && !isNaN(Date.parse(h.createdUtc))) {
    return `Reservation · sent ${new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(h.createdUtc))}`;
  }
  return 'Reservation';
}
