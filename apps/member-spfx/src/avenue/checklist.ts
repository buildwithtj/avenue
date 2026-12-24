// Pure helpers for the member check-in screen. Rules stay as approved: a checklist is recorded only for the member's own
// APPROVED booking (the flow re-checks), the question set and pass criteria are Flavors' (Q-10), and no automatic consequence
// follows a "No" (CHK-05): staff see every answer. The member screen uses todaysReservations (client 5 Dec); eligibleBookings
// keeps the older loose rule for callers that have no facility.

import type { CheckInKind, IChecklistQuestion, IFacility, IMyCheckIn, IMyRequest, IResource } from './contracts';
import { equipmentChips } from './ui-helpers';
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

const withEarly = (facility: IFacility): IFacility => ({ ...facility, earlyEntryMinutes: facility.earlyEntryMinutes ?? 30 });

/**
 * The reservations the Check-In page offers (client 5 Dec 2026, Part 2 §6.1; developer 9 Dec 2026): Approved, and
 * - running (started, not ended), or later today on the facility calendar (never a future day);
 * - an ended one only while its Check-In was sent and its Check-Out was not, so the member can still check out (inside the
 *   clean-up window, or on the day it started or ended). An ended one with no Check-In is never offered. Soonest first.
 */
export function todaysReservations(bookings: IMyRequest[], history: IMyCheckIn[], facility: IFacility, now: number): IMyRequest[] {
  const f: IFacility = withEarly(facility);
  const tz: string = displayTimeZone(facility);
  const day = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
  const done = (id: string, k: CheckInKind): boolean => !!sentFor(history, id, k).sent;
  const today: string = day(now);
  return bookings
    .filter(b => {
      const st: number = Date.parse(b.startUtc);
      const en: number = Date.parse(b.endUtc);
      if (b.status !== 'Approved' || isNaN(st) || isNaN(en)) { return false; }
      if (now < en) { return now >= st || day(st) === today; }
      return done(b.requestId, 'Entry') && !done(b.requestId, 'Exit') && (checklistAllowed('Exit', b, f, now) || day(st) === today || day(en) === today);
    })
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
}

/** The reservation to pre-select (developer, 9 Dec 2026): the running one, else the next one today, else the soonest offered. */
export function defaultBooking(eligible: IMyRequest[], now: number): IMyRequest | undefined {
  return eligible.filter(b => Date.parse(b.startUtc) <= now && Date.parse(b.endUtc) > now)[0]
    || eligible.filter(b => Date.parse(b.startUtc) > now)[0] || eligible[0];
}

/** "Today", "Yesterday", "Tomorrow", else "Tue, Dec 8": the facility-calendar day a reservation starts, relative to now. */
export function reservationDayLabel(startUtc: string, timeZone: string, now: number): string {
  const ymd = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(ms));
  const diff: number = Math.round((Date.parse(`${ymd(Date.parse(startUtc))}T00:00:00Z`) - Date.parse(`${ymd(now)}T00:00:00Z`)) / (24 * HOUR_MS));
  if (diff === 0) { return 'Today'; }
  if (diff === -1) { return 'Yesterday'; }
  if (diff === 1) { return 'Tomorrow'; }
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(startUtc));
}

/**
 * Which tab the Check-In page opens on (developer, 9 Dec 2026). Check-In until it is sent. Once it is sent and Check-Out is not:
 * while the reservation is running, the Check-In tab (its sent state is the countdown, whose Check-Out button switches tabs);
 * before the start or after the end, Check-Out. Both sent: Check-In (the sent line).
 */
export function openingKind(r: IMyRequest, history: IMyCheckIn[], now: number): CheckInKind {
  const kind: CheckInKind = suggestKind(r.requestId, history);
  return kind === 'Exit' && now >= Date.parse(r.startUtc) && now < Date.parse(r.endUtc) ? 'Entry' : kind;
}

/** Suggest the checklist still to do for a booking. Only a suggestion: the member can switch. A refused (not recorded) one is still to do. */
export function suggestKind(bookingId: string, history: IMyCheckIn[]): CheckInKind {
  const did = (k: CheckInKind): boolean => !!sentFor(history, bookingId, k).sent;
  return did('Entry') && !did('Exit') ? 'Exit' : 'Entry';
}

export type CheckAction = 'checkin' | 'checkout' | 'done' | 'none';

/**
 * The one reservation Check-In / Check-Out is for now (developer, 9 Dec 2026, supersedes "Check-In opens 30 minutes before the start"):
 * the member's earliest Approved reservation of today (todaysReservations) that is not fully checked out, at any time that day,
 * before or after its start. Once its Check-Out is sent, the next one of today takes its place. Never a future day.
 */
export function currentReservation(bookings: IMyRequest[], history: IMyCheckIn[], facility: IFacility, now: number): IMyRequest | undefined {
  return todaysReservations(bookings, history, facility, now)
    .filter(b => !(sentFor(history, b.requestId, 'Entry').sent && sentFor(history, b.requestId, 'Exit').sent))[0];
}

/**
 * THE rule for every Check-In / Check-Out action in the portal (Reservation Details, My Reservations head, Home, alerts, the page's
 * forms, deep links), by reservation id, as the alert code matches. Only the current reservation (currentReservation, judged against
 * all of the member's `bookings`) has an action: 'checkin' while no Entry is sent, 'checkout' once it is and no Exit is. 'done': both
 * sent (no action, the status is a word). 'none': otherwise, including when the check-ins could not be read (undefined: fail closed).
 * A refused (not recorded) check-in does not count as sent.
 */
export function checkAction(r: IMyRequest, history: IMyCheckIn[] | undefined, facility: IFacility, now: number, bookings: IMyRequest[] = [r]): CheckAction {
  if (!history || r.status !== 'Approved') { return 'none'; }
  const entry: boolean = !!sentFor(history, r.requestId, 'Entry').sent;
  const exit: boolean = !!sentFor(history, r.requestId, 'Exit').sent;
  if (entry && exit) { return 'done'; }
  const all: IMyRequest[] = bookings.some(b => b.requestId === r.requestId) ? bookings : bookings.concat(r);
  const current: IMyRequest | undefined = currentReservation(all, history, facility, now);
  if (!current || current.requestId !== r.requestId) { return 'none'; }
  return entry ? 'checkout' : 'checkin';
}

/** Check-In page lines (developer, 10 Dec 2026: the wording proposed on 9 Dec, approved to complete). */
export const NO_CHECKIN_TEXT: string = 'You have no reservation to check in to right now. Check-In opens on the day of your reservation.';
export const CHECKOUT_WAITS_TEXT: string = 'Check-Out opens once this reservation\'s Check-In is sent.';
export const finishFirstText = (time: string): string => `Finish your ${time} reservation first: Check-In opens here once its Check-Out is sent.`;

/**
 * Why the Check-In page shows no form for reservation `r` and tab `kind`, by THE rule (checkAction / currentReservation); undefined
 * when the form is open or this checklist is already sent (the sent line shows). No reservation of today: NO_CHECKIN_TEXT. Check-Out
 * before this reservation's Check-In: CHECKOUT_WAITS_TEXT. A later reservation while an earlier one is not checked out: finishFirstText
 * with the earlier one's time.
 */
export function checkWaitText(r: IMyRequest | undefined, kind: CheckInKind, history: IMyCheckIn[], facility: IFacility, now: number, bookings: IMyRequest[]): string | undefined {
  if (!r || todaysReservations(bookings, history, facility, now).length === 0) { return NO_CHECKIN_TEXT; }
  if (sentFor(history, r.requestId, kind).sent) { return undefined; }
  const act: CheckAction = checkAction(r, history, facility, now, bookings);
  if (act === (kind === 'Entry' ? 'checkin' : 'checkout')) { return undefined; }
  if (kind === 'Exit' && act === 'checkin') { return CHECKOUT_WAITS_TEXT; }
  const current: IMyRequest | undefined = currentReservation(bookings, history, facility, now);
  return current && current.requestId !== r.requestId ? finishFirstText(dateParts(current.startUtc, current.endUtc, displayTimeZone(facility)).time) : NO_CHECKIN_TEXT;
}

/** For the progress steps: In use once the Entry is sent, Done once the Exit is sent. */
export const checkedState = (history: IMyCheckIn[] | undefined, id: string): { entry: boolean; exit: boolean } =>
  ({ entry: !!history && !!sentFor(history, id, 'Entry').sent, exit: !!history && !!sentFor(history, id, 'Exit').sent });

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
  if (o === 'Uploading') { return { state: 'not-recorded', text: 'Not recorded: the photos did not finish uploading, so Flavors Culinary Hub | Hyattsville has not received this checklist.' }; }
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
export function sentChecklistLabel(h: IMyCheckIn, booking: IMyRequest | undefined, timeZone: string, resources: IResource[]): string {
  if (booking) {
    const p = dateParts(booking.startUtc, booking.endUtc, timeZone);
    const what: string = equipmentChips(booking.space, booking.equipmentIds, resources).join(', '); // names, as My Reservations shows them (7 Dec 2026)
    return `${p.weekday}, ${p.month} ${p.day}, ${p.time}, ${what}`;
  }
  if (h.createdUtc && !isNaN(Date.parse(h.createdUtc))) {
    return `Reservation, sent ${new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(h.createdUtc))}`;
  }
  return 'Reservation';
}
