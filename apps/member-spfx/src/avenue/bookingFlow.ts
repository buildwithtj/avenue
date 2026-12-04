// Pure logic for the guided booking form: which equipment is free at the chosen time, step gating, and what the member
// is told after sending. Availability is INFORMATION only: Flavors approves every booking and may allow an overlap
// (client call 11 Nov 2026), so nothing here blocks a request. No duration, lead-time or hour limit is invented.

import type { BookingMode } from './availability';
import type { IBookingRequestInput, ICalendarEntry, IMyRequest, IResource, Space } from './contracts';
import { validateRequest, type IRequestContext } from './booking';

export interface IAvailability {
  resourceId: string;
  /** Approved bookings that touch this equipment (or the whole facility) at the chosen time. */
  busyWith: ICalendarEntry[];
}

/** For each piece of equipment: who has it, or the whole facility, during [startUtc, endUtc). */
export function equipmentAvailability(resources: IResource[], entries: ICalendarEntry[], startUtc: string, endUtc: string): IAvailability[] {
  const start: number = Date.parse(startUtc);
  const end: number = Date.parse(endUtc);
  const valid: boolean = !isNaN(start) && !isNaN(end) && end > start;
  return resources.map(r => ({
    resourceId: r.resourceId,
    busyWith: !valid ? [] : entries.filter(e =>
      Date.parse(e.startUtc) < end && start < Date.parse(e.endUtc) &&
      (e.space === 'Whole facility' || e.equipmentIds.indexOf(r.resourceId) >= 0 || e.resourceId === r.resourceId))
  }));
}

export type Step = 'details' | 'equipment' | 'review';

export interface IDraft {
  space: Space;
  equipmentIds: string[];
  peopleCount?: number;
  startUtc?: string;
  endUtc?: string;
}

/** Problems that stop the member leaving a step. The same rules as validateRequest, split by step. */
export function stepProblems(step: Step, draft: IDraft, ctx: IRequestContext): string[] {
  const full: IBookingRequestInput = {
    facilityId: 'x', space: draft.space, equipmentIds: draft.equipmentIds, peopleCount: draft.peopleCount,
    startUtc: draft.startUtc || '', endUtc: draft.endUtc || ''
  };
  const all: string[] = validateRequest(full, ctx);
  const timeProblem = (p: string): boolean => /start|end time|valid|past/i.test(p);
  const needsEquipment = (p: string): boolean => /equipment/i.test(p);
  const needsPeople = (p: string): boolean => /people|seats/i.test(p);
  if (step === 'details') {
    return all.filter(p => timeProblem(p) || (draft.space === 'Dining' && needsPeople(p)));
  }
  if (step === 'equipment') {
    return all.filter(needsEquipment);
  }
  return all;
}

/** Which steps the member must pass through for this space (dining and private events have no equipment step). */
export function stepsFor(space: Space): Step[] {
  return space === 'Kitchen' ? ['details', 'equipment', 'review'] : ['details', 'review'];
}

export type SentState = 'checking' | 'approved' | 'waiting' | 'declined' | 'cancelled';

export interface ISentOutcome {
  state: SentState;
  title: string;
  detail: string;
  /** True once the flow has answered and there is nothing more to wait for here. */
  final: boolean;
}

/**
 * What to tell the member about the request they just sent, from the flow's own echoed status and note.
 * `Pending` is how an overlap is referred to Flavors; the note carries the reason.
 */
export function sentOutcome(request: IMyRequest | undefined): ISentOutcome {
  if (!request || !request.status) {
    return { state: 'checking', title: 'Request sent. Avenue is checking it.', detail: 'The status updates here.', final: false };
  }
  switch (request.status) {
    case 'Approved':
      return { state: 'approved', title: 'Approved. Your reservation is confirmed.', detail: request.note || 'It is on the facility calendar.', final: true };
    case 'Pending':
      return { state: 'waiting', title: 'Sent to Flavors for a decision.', detail: request.note || 'Flavors reviews every request that needs a decision. The result appears in My reservations.', final: true };
    case 'Declined':
      return { state: 'declined', title: 'This request was not accepted.', detail: request.note || 'No reason was given.', final: true };
    case 'Cancelled':
    case 'No-show credited':
      return { state: 'cancelled', title: 'This reservation was cancelled.', detail: request.note || '', final: true };
    default:
      return { state: 'checking', title: 'Request sent.', detail: '', final: false };
  }
}

/** What a member reserves (client, 3 Dec 2026). "Whole kitchen" is no longer offered to members: it let one member hold the whole space. */
export type ReservationKind = 'cook-station' | 'private-event' | 'client-tasting' | 'inspection';

export interface IReservationType { kind: ReservationKind; title: string; mode: BookingMode; dining: boolean }
/**
 * The four reservation types, in the client's order and words.
 * - Cook Station: the member builds a station from only the equipment they need (Space Kitchen).
 * - Private Event: dining room and kitchen, the whole facility; nothing else can be booked then (BKG-17, Space Whole facility).
 * - Client Tasting: [PROPOSED] the dining room (people count) plus the kitchen equipment picked as for a Cook Station, sent as Space Dining.
 *   It does not block other members (Q-P1).
 * - Annual Food Safety Inspection: [PROPOSED] kitchen equipment picked as for a Cook Station (Space Kitchen) (Q-P2).
 */
export const RESERVATION_TYPES: IReservationType[] = [
  { kind: 'cook-station', title: 'Cook Station', mode: 'equipment', dining: false },
  { kind: 'private-event', title: 'Private Event', mode: 'private-event', dining: false },
  { kind: 'client-tasting', title: 'Client Tasting', mode: 'equipment', dining: true },
  { kind: 'inspection', title: 'Annual Food Safety Inspection', mode: 'equipment', dining: false }
];
export function reservationType(kind: ReservationKind | undefined): IReservationType {
  return RESERVATION_TYPES.filter(t => t.kind === kind)[0] || RESERVATION_TYPES[0];
}

/**
 * Turns a checked selection into the request. EquipmentIds keeps the ';'-joined form the live flows parse (toIntakeItem).
 * Cook Station / Inspection -> Kitchen + chosen ids; Client Tasting -> Dining + people + chosen ids; Private Event -> Whole facility, no ids.
 * `resolvedUnitIds` comes from validateSelection.
 */
export function selectionToRequest(
  sel: { kind: ReservationKind; facilityId: string; resolvedUnitIds: string[]; peopleCount?: number; startUtc: string; endUtc: string }
): IBookingRequestInput {
  const t: IReservationType = reservationType(sel.kind);
  const base = { facilityId: sel.facilityId, startUtc: sel.startUtc, endUtc: sel.endUtc, reservationType: t.title };
  if (t.mode === 'private-event') { return { ...base, space: 'Whole facility', equipmentIds: [] }; }
  if (t.dining) { return { ...base, space: 'Dining', equipmentIds: sel.resolvedUnitIds, peopleCount: sel.peopleCount }; }
  return { ...base, space: 'Kitchen', equipmentIds: sel.resolvedUnitIds };
}

/** Picked equipment that an approved reservation already holds at the chosen time (from validateSelection's `unavailable`). */
export function equipmentClash(unavailable: { unitId: string; title: string }[], pickedIds: string[]): { unitId: string; title: string }[] {
  return unavailable.filter(u => pickedIds.indexOf(u.unitId) >= 0);
}

/**
 * "Request assistance" (client, 3 Dec 2026): the reservation is sent anyway (every member request waits for Flavors) and this message
 * goes to Flavors through Messages, so staff can ask the current holder about sharing. The other member is never named.
 */
export function assistanceMessage(p: { requestId: string; type: string; when: string; equipment: string[] }): { subject: string; body: string } {
  return {
    subject: 'Request assistance: shared equipment',
    body: `I sent a ${p.type} reservation for ${p.when} (request ${p.requestId}). ${p.equipment.join(', ')} ${p.equipment.length === 1 ? 'is' : 'are'} already reserved for part of that time. Please check with the member who has ${p.equipment.length === 1 ? 'it' : 'them'} whether we can share.`
  };
}
