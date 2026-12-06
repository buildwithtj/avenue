// Who the shared Calendar names (client, 5 Dec 2026, Part 2 sec. 5). Showing OTHER members' company names is the client's open
// question Q-P10: until they answer, other members' reservations show "Reserved" and the type only. Display only; the
// AvenueCalendar list itself carries only the shared fields (contracts.ts).
import type { ICalendarEntry } from './contracts';

/** Q-P10. False: other members' entries show "Reserved" + type; the member's own show company + type. True: all show company. */
export const SHOW_OTHER_COMPANIES: boolean = false;

/** The member's own entries are those whose BookingId is one of their own request ids (a booking's id is its request id). */
export function calendarWho(e: ICalendarEntry, ownIds: string[], showOthers: boolean = SHOW_OTHER_COMPANIES): string {
  return showOthers || ownIds.indexOf(e.bookingId) >= 0 ? e.memberName : 'Reserved';
}
