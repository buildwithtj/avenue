// P2-172 (client, 5 Dec): the reservation alerts are "e-mail and notification texts". The e-mails are sent by flows (FLOWS_PART2_SPEC F5);
// this module shows the same alerts in the portal from the member's OWN reservations (already loaded). Pure: no I/O, no flow, no list.
// Wording is the client's, copied from the e-mails. The trash-room keypad code is never shown (Q-P14). Never the word "booking".

import type { IFacility, IMyCheckIn, IMyRequest } from './contracts';
import { addDays, localDay } from './calendar';
import { checkAction, sentFor } from './checklist';

const MIN: number = 60000;
/** Check-in reminders stop 50 minutes after the start (the flow sends at most 6, every 10 minutes: F5 N2). */
const CHECKIN_WINDOW_MIN: number = 50;

export type AlertKind = 'reminder24h' | 'endingSoon' | 'cleanup' | 'accessEnding' | 'checkIn';
export type AlertAction = 'view' | 'extend' | 'checkin' | 'checkout' | 'storage';

export interface IReservationAlert {
  /** Stable per alert and reservation, e.g. "cleanup|r1". */
  key: string;
  kind: AlertKind;
  requestId: string;
  /** The e-mail subject. */
  title: string;
  /** Paragraphs, as in the e-mail. */
  paragraphs: string[];
  /** The e-mail's buttons, in order; the portal shows only those whose screen it has. */
  actions: { action: AlertAction; label: string }[];
}

const mins = (n: number | undefined): number => (n !== undefined && n > 0 ? n : 0);
const word = (n: number): string => `${n} minute${n === 1 ? '' : 's'}`;

function clock(iso: string, tz: string, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(new Date(iso));
}

/**
 * The alerts that apply at `nowMs`, for the member's own Approved reservations (never others': the list is the member's own items).
 * Windows (the e-mail fires once in a 5-minute poll; the portal shows from the same moment until the moment passes):
 *  - reminder24h: start is on tomorrow's facility date and within 24 h.
 *  - endingSoon: from `checkoutAlertMinutes` before the end until the end (needs > 5, as the flow).
 *  - cleanup: from the end until the exit (end + `cleanupMinutes`, needs > 5).
 *  - accessEnding: the 5 minutes before the exit.
 *  - checkIn: from the start to 50 min after, while no Entry check-in exists. `checkIns` undefined (read failed) = none (fail closed).
 */
export function reservationAlerts(requests: IMyRequest[], checkIns: IMyCheckIn[] | undefined, facility: IFacility, tz: string, nowMs: number): IReservationAlert[] {
  const out: IReservationAlert[] = [];
  const alertMin: number = mins(facility.checkoutAlertMinutes);
  const cleanup: number = mins(facility.cleanupMinutes);
  const tomorrow: string = addDays(localDay(new Date(nowMs), facility.timeZone), 1);
  const rows: IMyRequest[] = requests.filter(r => r.status === 'Approved').sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
  for (const r of rows) {
    const start: number = Date.parse(r.startUtc);
    const end: number = Date.parse(r.endUtc);
    if (!(start < end)) { continue; }
    const exit: number = end + cleanup * MIN;
    const add = (kind: AlertKind, title: string, paragraphs: string[], actions: IReservationAlert['actions']): void => {
      out.push({ key: `${kind}|${r.requestId}`, kind, requestId: r.requestId, title, paragraphs, actions });
    };
    if (start > nowMs && start - nowMs <= 24 * 60 * MIN && localDay(r.startUtc, facility.timeZone) === tomorrow) {
      add('reminder24h', 'Upcoming Reservation Reminder', [
        'Your upcoming reservation is scheduled for tomorrow.',
        `${clock(r.startUtc, tz, { weekday: 'long', month: 'long', day: 'numeric' })}, ${clock(r.startUtc, tz, { hour: 'numeric', minute: '2-digit' })} – ${clock(r.endUtc, tz, { hour: 'numeric', minute: '2-digit' })}`,
        'Reservation Management: Please review your reservation details and ensure you have reserved sufficient time to complete your production activities. Arrive on time and adhere to your scheduled reservation period to avoid interfering with another member\'s reservation.',
        'Storage Requirements: If you plan to deliver or bring food, ingredients, products or supplies to the facility before your scheduled reservation date, you must have an active paid storage allocation.',
        'Complimentary overnight storage is limited to a single overnight period immediately following your reservation, subject to availability. It does not cover advance deliveries or extended storage.',
        'Daily, weekly and monthly cold, freezer and dry storage options are available through Avenue.',
        'Thank you for helping us maintain an organized, equitable and professionally managed facility.'
      ], [{ action: 'view', label: 'View My Reservation' }, { action: 'storage', label: 'Purchase Additional Storage' }]);
    }
    if (alertMin > 5 && nowMs >= end - alertMin * MIN && nowMs < end) {
      // The e-mail says the configured number; here it counts down so the sentence stays true.
      const left: number = Math.max(1, Math.ceil((end - nowMs) / MIN));
      add('endingSoon', 'Reservation Ending Soon', [
        `Your reserved production time ends in ${word(Math.min(left, alertMin))}. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue.`
      ], [{ action: 'extend', label: 'Request an Extension' }]);
    }
    // The same rule as every Check-In / Check-Out action (checkAction): no checkout prompt once the Exit is sent.
    const exitSent: boolean = !!checkIns && !!sentFor(checkIns, r.requestId, 'Exit').sent;   // a refused Exit is not sent (audit 8 Dec 2026)
    if (cleanup > 5 && nowMs >= end && nowMs < exit && !exitSent) {
      add('cleanup', 'Cleanup & Required Checkout', [
        `Your reserved production time has ended. Your complimentary ${cleanup}-minute cleanup period has begun.`,
        'Before your authorized access period expires, please:',
        '• Clean and sanitize all equipment and work surfaces used.',
        '• Restore your assigned workspace for the next member.',
        '• Remove all trash and dispose of it in the designated Trash Room next to Carolina Kitchen.',
        '• Complete your required checkout through Avenue.',
        'Trash Disposal Requirements: NO DUMPING is permitted inside the loading dock trash room at Flavors Culinary Hub | Hyattsville. Violations will result in a $250 fine assessed by the University Town Center Condominium Association. These fees will be passed to the Member for any infraction.',
        'All trash must be disposed of in the designated Trash Room next to Carolina Kitchen. Please ask a Flavors Culinary Hub | Hyattsville Team Member for assistance if needed.'
      ], [{ action: 'checkout', label: 'Complete My Checkout' }]);
    }
    if (cleanup > 5 && nowMs >= exit - 5 * MIN && nowMs < exit) {
      add('accessEnding', 'Access Period Ending', ['Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member.'], []);
    }
    if (checkIns && nowMs >= start && nowMs < end && nowMs <= start + CHECKIN_WINDOW_MIN * MIN && checkAction(r, checkIns, facility, nowMs, requests) === 'checkin') {
      add('checkIn', 'Check-In Reminder', [`Your reservation started at ${clock(r.startUtc, tz, { hour: 'numeric', minute: '2-digit' })}. Please complete your Check-In through Avenue.`], [{ action: 'checkin', label: 'Complete My Check-In' }]);
    }
  }
  return out;
}
