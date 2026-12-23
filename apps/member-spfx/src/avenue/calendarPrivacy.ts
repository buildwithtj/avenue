// Who the shared Calendar names (client, 5 Dec 2026, Part 2 sec. 5). Q-P10 / Q-19 answered by the client in the 14 Dec 2026 call:
// other members' reservations show their company name, time and equipment (no longer "Reserved"). Display only; the
// AvenueCalendar list itself carries only the shared fields (contracts.ts).
import type { ICalendarEntry } from './contracts';

/** Q-P10 / Q-19 (client, 14 Dec 2026): true. Other members' entries show their company; the member's own always read "Your reservation". */
export const SHOW_OTHER_COMPANIES: boolean = true;

/** The member's own entries are those whose BookingId is one of their own request ids (a booking's id is its request id).
 *  An entry with no company name still reads "Reserved" rather than blank. */
export function calendarWho(e: ICalendarEntry, ownIds: string[], showOthers: boolean = SHOW_OTHER_COMPANIES): string {
  return ownIds.indexOf(e.bookingId) >= 0 ? 'Your reservation' : showOthers && e.memberName ? e.memberName : 'Reserved';
}
