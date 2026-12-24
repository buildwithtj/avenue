// Pure logic for the guided booking form: which equipment is free at the chosen time, step gating, and what the member
// is told after sending. Availability is INFORMATION only: Flavors approves every booking and may allow an overlap
// (client call 11 Nov 2026), so nothing here blocks a request. No duration, lead-time or hour limit is invented.

import type { BookingMode } from './availability';
import { zoneLabel } from './calendar';
import type { IBookingRequestInput, ICalendarEntry, IMyRequest, IResource, Space } from './contracts';
import { LAST_RESERVABLE_DAY, validateRequest, type IRequestContext } from './booking';
import { type IStorageRate, type RentalPeriod, money, rateById, rateLabel, subtotalUsd } from './storageRates';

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
/** [PROPOSED] wording (9 Dec 2026): shown once polling stops without the flow's answer, in place of the endless loader. */
export const NO_ANSWER_YET: string = 'Flavors Culinary Hub | Hyattsville has not answered yet.';
/** Reservation Sent while being checked or Pending (client comment, 24 Dec 2026), each on its own line. */
export const SENT_LINES: string[] = [
  'Submitted to Flavors Culinary Hub | Hyattsville Team',
  'Status: Pending Review',
  'Reservations may take up to 48-hours for approval from your submission date',
  'Status Updates can be found in My Reservations'
];

export function sentOutcome(request: IMyRequest | undefined): ISentOutcome {
  if (!request || !request.status) {
    return { state: 'checking', title: 'Request sent. Avenue is checking it.', detail: '', final: false };
  }
  switch (request.status) {
    case 'Approved':
      return { state: 'approved', title: 'Approved. Your reservation is confirmed.', detail: request.note || '', final: true };
    case 'Pending':
      return { state: 'waiting', title: 'Sent to Flavors Culinary Hub | Hyattsville for a decision.', detail: request.note || '', final: true };
    case 'Declined':
      return { state: 'declined', title: 'This request was not accepted.', detail: request.note || 'No reason was given.', final: true };
    case 'Cancelled':
    case 'No-show credited':
      return { state: 'cancelled', title: 'This reservation was cancelled.', detail: request.note || '', final: true };
    default:
      return { state: 'checking', title: 'Request sent.', detail: '', final: false };
  }
}

/** Kept with the request (and staff's copy of it) when the member presses I Agree. */
export function acceptedLine(nowMs: number, timeZone: string): string {
  const at: string = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(nowMs));
  return `Reservation Guidelines accepted: ${at} ${zoneLabel(new Date(nowMs).toISOString(), timeZone)}`;
}

/** Client Tasting (client, 24 Dec 2026): how many dining room tables and chairs; never the whole room. */
export const MAX_TASTING_TABLES: number = 10;
export const MAX_TASTING_CHAIRS: number = 50;
export const tastingLine = (tables: number, chairs: number): string => `Dining room tables: ${tables}. Chairs: ${chairs}.`;
export function tastingMessage(p: { requestId: string; when: string; tables: number; chairs: number }): { subject: string; body: string } {
  return { subject: 'Client Tasting: tables and chairs', body: `Client Tasting reservation for ${p.when} (request ${p.requestId}). ${tastingLine(p.tables, p.chairs)}` };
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

/**
 * [PROPOSED] One member, one reservation at a time (developer, 8 Dec 2026): the member's own reservation that overlaps
 * [startUtc, endUtc) in any space and is still Pending, Approved, or not yet answered by the flow. Touching times do not overlap.
 * Extension and cancel items are not in `requests` (listMyRequests leaves them out). The request flow refuses the same case.
 */
export function ownOverlap(requests: IMyRequest[], startUtc: string, endUtc: string): IMyRequest | undefined {
  const start: number = Date.parse(startUtc);
  const end: number = Date.parse(endUtc);
  if (isNaN(start) || isNaN(end) || end <= start) { return undefined; }
  return requests.filter(r => (!r.status || r.status === 'Pending' || r.status === 'Approved') &&
    Date.parse(r.startUtc) < end && start < Date.parse(r.endUtc))[0];
}
/** The line shown in place of Continue / Confirm: names the reservation, its time and its status. */
export function ownOverlapText(r: IMyRequest, when: string): string {
  return `You already have a reservation at this time: ${r.reservationType || r.space}, ${when}, ${r.status === 'Approved' ? 'Approved' : 'Waiting'}. Pick another time.`;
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

// ---- Part 2 (client, 5 Dec 2026): date range, steps, storage question, paid add-ons, Reservation Summary arithmetic ----

export { LAST_RESERVABLE_DAY, LAST_DAY_TEXT } from './booking';
/** A day (YYYY-MM-DD) a member may pick: today up to LAST_RESERVABLE_DAY. */
export function reservableDay(d: string, today: string): boolean { return d >= today && d <= LAST_RESERVABLE_DAY; }
/** Month arrows: the first day of the month `k` months from `day`'s month, kept inside today..LAST_RESERVABLE_DAY. */
export function monthStart(day: string, k: number, today: string): string {
  const d: string = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + k, 1)).toISOString().slice(0, 10);
  return d < today ? today : d > LAST_RESERVABLE_DAY ? LAST_RESERVABLE_DAY : d;
}

/** Types whose form has the Add-Ons step (sec. 2.6). The Annual Food Safety Inspection skips it. */
export const ADD_ON_KINDS: ReservationKind[] = ['cook-station', 'private-event', 'client-tasting'];
export const hasAddOns = (kind: ReservationKind): boolean => ADD_ON_KINDS.indexOf(kind) >= 0;

/** "Will you require additional storage?" (sec. 2.5), the client's options verbatim. Any Yes opens Paid Add-Ons. */
export type StorageAnswer = 'none' | 'before' | 'after' | 'both';
export const STORAGE_QUESTION: string = 'Will you require additional storage?';
export const STORAGE_ANSWERS: { value: StorageAnswer; label: string }[] = [
  { value: 'none', label: 'No additional storage required.' },
  { value: 'before', label: 'Yes, before my reservation.' },
  { value: 'after', label: 'Yes, beyond my complimentary overnight period.' },
  { value: 'both', label: 'Yes, before and after my reservation.' }
];
export const wantsStorage = (a: StorageAnswer | undefined): boolean => !!a && a !== 'none';

/** One chosen paid storage add-on. */
export interface IAddOnPick { rateId: string; period: RentalPeriod; quantity: number }
export interface IAddOnLine { rate: IStorageRate; label: string; period: RentalPeriod; quantity: number; unitUsd: number; subtotalUsd: number }
/** The Paid Storage Add-Ons rows; unknown rate ids and zero quantities are left out. */
export function addOnLines(picks: IAddOnPick[]): IAddOnLine[] {
  const out: IAddOnLine[] = [];
  picks.forEach(p => {
    const rate: IStorageRate | undefined = rateById(p.rateId);
    const sub: number = rate ? subtotalUsd(rate, p.period, p.quantity) : 0;
    if (rate && sub > 0) { out.push({ rate, label: rateLabel(rate), period: p.period, quantity: Math.floor(p.quantity), unitUsd: rate.usd[p.period], subtotalUsd: sub }); }
  });
  return out;
}
export const addOnsTotalUsd = (lines: IAddOnLine[]): number => lines.reduce((a, l) => a + l.subtotalUsd, 0);

/** "1 hour", "2.5 hours". */
export function hoursText(n: number): string { const r: number = Math.round(n * 100) / 100; return `${r} ${r === 1 ? 'hour' : 'hours'}`; }

/** Member Hours Allowance (sec. 2.7), all from the plan's monthly hours and the hours already used that month. */
export interface IAllowance {
  allowance: number;
  /** Hours used before this reservation. */
  used: number;
  thisReservation: number;
  /** Used plus this reservation. */
  allocated: number;
  remaining: number;
  /** Hours over the allowance added by THIS reservation only (an earlier overage is not counted again). */
  additional: number;
}
export function memberAllowance(planHours: number, usedHours: number, thisHours: number): IAllowance {
  const r = (n: number): number => Math.round(n * 100) / 100;
  const allocated: number = usedHours + thisHours;
  return {
    allowance: r(planHours), used: r(usedHours), thisReservation: r(thisHours), allocated: r(allocated),
    remaining: r(Math.max(0, planHours - allocated)), additional: r(Math.max(0, allocated - planHours) - Math.max(0, usedHours - planHours))
  };
}
/**
 * The bar's line, the same used figure as Home's Membership Hours (rounded to one decimal): "12 of 20 h used".
 * This reservation is stated separately (`reservationAddsText`), so the two screens never disagree (9 Dec 2026).
 */
export function allowanceBarText(a: IAllowance): string { return `${Math.round(a.used * 10) / 10} of ${a.allowance} h used`; }
/** The four figures that lead the desktop cart (client comment, 24 Dec 2026). */
export const hoursFigures = (a: IAllowance): [string, number][] => [
  ['Monthly Allotment', a.allowance], ['Available for This Reservation', Math.max(0, Math.round((a.allowance - a.used) * 100) / 100)],
  ['This Reservation', a.thisReservation], ['Remaining Hours for the Month', a.remaining]
];
/** Share of the bar filled, 0..1. */
export const allowanceFill = (a: IAllowance): number => (a.allowance > 0 ? Math.min(1, a.allocated / a.allowance) : 1);
/** Kitchen Charge: $0 within the allowance; Additional Hours x the plan rate otherwise; undefined when the rate is unknown. */
export function kitchenChargeUsd(a: IAllowance, extraHourRate: number | undefined): number | undefined {
  if (a.additional <= 0) { return 0; }
  return extraHourRate === undefined ? undefined : Math.round(a.additional * extraHourRate * 100) / 100;
}
/** "1 hour × $25.00 = $25.00 (estimate)" */
export function additionalHoursText(a: IAllowance, extraHourRate: number | undefined): string {
  const usd: number | undefined = kitchenChargeUsd(a, extraHourRate);
  return `${hoursText(a.additional)}${usd !== undefined && extraHourRate !== undefined ? ` × ${money(extraHourRate)} = ${money(usd)}` : ''} (estimate)`;
}
/** Order Summary total: the kitchen charge (when known) plus the paid storage add-ons. */
export const orderTotalUsd = (kitchenUsd: number | undefined, lines: IAddOnLine[]): number => (kitchenUsd || 0) + addOnsTotalUsd(lines);

/**
 * A chosen add-on as a storage request (AvenueStorageRequests through the existing storage flow; staff bill by hand, nothing is
 * charged in Stripe). RentalPeriod, Portion and ReservationRequestId are new optional fields (schema B1); the reservation's
 * RequestId is also in Notes so staff can match them before B1 lands.
 */
export interface IAddOnStorageInput { facilityId: string; item: string; quantity: number; notes: string; rentalPeriod: RentalPeriod; portion: string; reservationRequestId: string }
export function addOnStorageInput(line: IAddOnLine, facilityId: string, reservationRequestId: string): IAddOnStorageInput {
  return {
    facilityId, item: line.rate.unit, quantity: line.quantity, rentalPeriod: line.period, portion: line.rate.portion, reservationRequestId,
    notes: `Paid add-on for reservation ${reservationRequestId}: ${line.label}, ${line.period}, ${line.quantity} × ${money(line.unitUsd)} = ${money(line.subtotalUsd)}.`
  };
}
/** If the storage requests cannot be sent, the add-ons go to Flavors as one message so the order is not lost. */
export function addOnsMessage(reservationRequestId: string, lines: IAddOnLine[]): { subject: string; body: string } {
  return {
    subject: 'Paid Storage Add-Ons',
    body: `Paid storage add-ons for reservation ${reservationRequestId}:\n${lines.map(l => `- ${l.label}, ${l.period}, ${l.quantity} × ${money(l.unitUsd)} = ${money(l.subtotalUsd)}`).join('\n')}\nTotal: ${money(addOnsTotalUsd(lines))}`
  };
}
