// Private event request (dining room). Prices and rules are the client sheet's "Dining & Event Pricing" tab (member rates only; non-members are staff-entered).
// Pure: nothing here charges anyone. The $500 deposit is separate from the package price and refundable; the balance is due 30 days before the event,
// or at once when the event is closer (the sheet's rule). Refund rules for 8-14 days and boundaries are open (Q8/Q9), so no refund maths exists here.
import { EVENT_PACKAGES, type EventPackage } from './contracts';
import { formatCents } from './billing';

export const DEPOSIT_CENTS: number = 50000;
export const DINING_SEATS: number = 50;
export const MAX_GUESTS: number = 60;

export const PACKAGES: Record<EventPackage, { hours: number; priceCents: number }> = {
  Simplicity: { hours: 4, priceCents: 95000 }, Opulence: { hours: 6, priceCents: 120000 },
  Elevation: { hours: 8, priceCents: 140000 }, Platinum: { hours: 12, priceCents: 185000 }
};
export const EXTRA_HOUR_CENTS: number = 10000;
/** Every private event carries this fee on its own line (client, 24 Dec 2026). */
export const EVENT_CLEANING_CENTS: number = 25000;
/** Notes is a multi-line column; the whole request (decor, items, equipment, estimate) is written there. */
export const MAX_EVENT_NOTES: number = 4000;

export type EventAddOnGroup = 'Equipment' | 'Services';
export interface IEventAddOn { id: string; group: EventAddOnGroup; title: string; quantity: boolean; feeCents?: number }
/**
 * Paid items for private events (client, 24 Dec 2026), used only while the staff list AvenueEventItems cannot be read.
 * An item without a fee is quoted.
 */
export const EVENT_ADD_ONS: IEventAddOn[] = [
  { id: 'tables', group: 'Equipment', title: 'Tables', quantity: true },
  { id: 'chairs', group: 'Equipment', title: 'Chairs', quantity: true },
  { id: 'table-settings', group: 'Equipment', title: 'Table Settings', quantity: true },
  { id: 'chafing-dishes', group: 'Equipment', title: 'Chafing Dishes', quantity: true },
  { id: 'event-staff', group: 'Services', title: 'Event Staff', quantity: true },
  { id: 'set-up', group: 'Services', title: 'Event Set-up', quantity: false },
  { id: 'breakdown', group: 'Services', title: 'Event Breakdown', quantity: false }
];
export const QUOTED_TEXT: string = 'Quoted by Flavors Culinary Hub | Hyattsville';

export interface IEventPick { id: string; quantity: number }
/** The picked items in catalogue order. */
export function eventPicks(picks: IEventPick[], items: IEventAddOn[] = EVENT_ADD_ONS): { item: IEventAddOn; quantity: number }[] {
  return items.map(item => ({ item, quantity: (picks.filter(p => p.id === item.id)[0] || { quantity: 0 }).quantity })).filter(x => x.quantity > 0);
}
/** Package + additional hours + Event Cleaning + any priced item. The deposit is separate; quoted items are not in it. */
export function eventTotalCents(pkg: EventPackage, extraHours: number, picks: IEventPick[], items: IEventAddOn[] = EVENT_ADD_ONS): number {
  return PACKAGES[pkg].priceCents + extraHours * EXTRA_HOUR_CENTS + EVENT_CLEANING_CENTS +
    eventPicks(picks, items).reduce((a, x) => a + (x.item.feeCents || 0) * x.quantity, 0);
}

export interface IEventDetails {
  pkg: EventPackage; extraHours: number;
  /** "6:00 PM EST" */
  start: string;
  decor: string; picks: IEventPick[]; equipment: string[]; notes: string; accepted: string;
}
/** The request's Notes: short readable lines staff read as they are. */
export function eventNotes(d: IEventDetails, catalogue: IEventAddOn[] = EVENT_ADD_ONS): string {
  const p = PACKAGES[d.pkg];
  const items = (g: EventAddOnGroup): string => eventPicks(d.picks, catalogue).filter(x => x.item.group === g)
    .map(x => `${x.item.title}${x.item.quantity ? ` x ${x.quantity}` : ''}${x.item.feeCents === undefined ? '' : ` (${formatCents(x.item.feeCents * x.quantity)})`}`).join(', ');
  const extra: string = d.extraHours > 0 ? ` + Additional Hours ${d.extraHours} x ${formatCents(EXTRA_HOUR_CENTS)}` : '';
  // The paid items are in the sum, so the line adds up; a quoted item is named as left out.
  const paid: number = eventPicks(d.picks, catalogue).reduce((a, x) => a + (x.item.feeCents || 0) * x.quantity, 0);
  const quoted: boolean = eventPicks(d.picks, catalogue).some(x => x.item.feeCents === undefined);
  return [
    'Reserves the entire facility.',
    `Start: ${d.start}`,
    `Hours: ${p.hours + d.extraHours} (${d.pkg} ${p.hours}${d.extraHours > 0 ? ` + ${d.extraHours} additional` : ''})`,
    d.decor.trim() ? `Decor request: ${d.decor.trim()}` : '',
    items('Equipment') ? `Paid equipment: ${items('Equipment')}` : '',
    items('Services') ? `Paid services: ${items('Services')}` : '',
    d.equipment.length > 0 ? `Kitchen equipment: ${d.equipment.join(', ')}` : '',
    d.notes.trim() ? `Member notes: ${d.notes.trim()}` : '',
    `Total: ${d.pkg} ${formatCents(p.priceCents)}${extra} + Event Cleaning ${formatCents(EVENT_CLEANING_CENTS)}${paid > 0 ? ` + Paid Add-Ons ${formatCents(paid)}` : ''} = ${formatCents(eventTotalCents(d.pkg, d.extraHours, d.picks, catalogue))}${quoted ? ', before quoted items' : ''}. Refundable deposit ${formatCents(DEPOSIT_CENTS)} (separate).`,
    d.accepted
  ].filter(Boolean).join('\n');
}

const DAY_MS: number = 24 * 60 * 60 * 1000;
const pad = (n: number): string => (n < 10 ? '0' : '') + n;
const toMs = (ymd: string): number => Date.parse(`${ymd}T00:00:00Z`);
const toYmd = (ms: number): string => { const d: Date = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

export interface IEventInput { facilityId: string; pkg: EventPackage | ''; eventDate: string; guests: number; notes: string; extraHours?: number }

/** The request flow refuses an event less than 14 days away (flows/expressions.md, Event request `Refusal`, [PROPOSED] there). */
export const EVENT_NOTICE_TEXT: string = 'The event date must be at least 14 days from today.';
/**
 * The earliest event date the flow accepts on any hour of `todayYmd`: it stores the date at 12:00 UTC and needs it more than
 * 14 days after now, so day 14 passes only before about 7 AM in Hyattsville. Day 15 always passes (fail closed, never refused).
 */
export function firstEventDay(todayYmd: string): string { return toYmd(toMs(todayYmd) + 15 * DAY_MS); }

/** `todayYmd` is the facility-local date. The earliest date is `firstEventDay`: the flow's 14-day notice. */
export function validateEvent(i: IEventInput, todayYmd: string): string[] {
  const e: string[] = [];
  if (EVENT_PACKAGES.indexOf(i.pkg as EventPackage) < 0) { e.push('Choose a package.'); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.eventDate) || isNaN(toMs(i.eventDate))) { e.push('Choose the event date.'); }
  else if (i.eventDate < firstEventDay(todayYmd)) { e.push(EVENT_NOTICE_TEXT); }
  if (!Number.isInteger(i.guests) || i.guests < 1 || i.guests > MAX_GUESTS) { e.push(`Guests must be a whole number from 1 to ${MAX_GUESTS}.`); }
  if (i.notes.length > MAX_EVENT_NOTES) { e.push(`Notes can be up to ${MAX_EVENT_NOTES} characters.`); }
  return e;
}

export function toEventItem(i: IEventInput, requestId: string): Record<string, unknown> {
  return { Title: `${i.pkg} ${i.eventDate}`, FacilityId: i.facilityId, RequestId: requestId, Package: i.pkg, EventDate: `${i.eventDate}T12:00:00Z`, Guests: i.guests, Notes: i.notes.trim() };
}

export interface IEventQuote { packageCents: number; depositCents: number; hours: number; balanceDueYmd: string; balanceDueNow: boolean; overSeats: boolean }

/** Balance due date = 30 days before the event; when that is today or earlier the balance is due at once (`balanceDueNow`). */
export function eventQuote(pkg: EventPackage, eventYmd: string, todayYmd: string, guests: number): IEventQuote {
  const p = PACKAGES[pkg];
  const due: string = toYmd(toMs(eventYmd) - 30 * DAY_MS);
  const now: boolean = due <= todayYmd;
  return { packageCents: p.priceCents, depositCents: DEPOSIT_CENTS, hours: p.hours, balanceDueYmd: now ? todayYmd : due, balanceDueNow: now, overSeats: guests > DINING_SEATS };
}
