// The staff app's decision rules, ported one for one from apps/staff-powerapps/gen.py (the Power Apps formulas). Pure, tested.
import type { IAvenueBookings, IAvenueCheckIns, IAvenueEquipment } from './schema.generated';

export type Booking = IAvenueBookings;
const ms = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : NaN);
const low = (s: string | null | undefined): string => (s || '').toLowerCase();
export const ids = (b: { EquipmentIds?: string | null }): string[] => (b.EquipmentIds || '').split(';').map(x => x.trim()).filter(x => x);
/** Touching times do not overlap. */
export const overlaps = (aS: string, aE: string, b: Booking): boolean => ms(b.StartUtc) < ms(aE) && ms(b.EndUtc) > ms(aS);
export const isWhole = (s: string | null | undefined): boolean => s === 'Whole facility';

/** Approved reservations that overlap the time and hold any of the equipment (conflicts() in gen.py). */
export function conflicts(all: Booking[], start: string, end: string, equip: string[], exceptId?: string | null): Booking[] {
  return all.filter(b => b.Status === 'Approved' && (!exceptId || b.BookingId !== exceptId) && overlaps(start, end, b) && ids(b).some(i => equip.indexOf(i) >= 0));
}

const SWAP: string[] = ['Prep table', 'Fridge'];
const catOf = (eq: IAvenueEquipment[], id: string): string => (eq.filter(e => e.EquipmentId === id)[0] || ({} as IAvenueEquipment)).Category || '';
export const fixedIds = (b: Booking, eq: IAvenueEquipment[]): string[] => ids(b).filter(i => SWAP.indexOf(catOf(eq, i)) < 0);

export interface IApproval { ok: boolean; why: string; conflicts: Booking[]; equipmentIds: string }
/**
 * Can this waiting request be approved now, and with which units? Prep tables and the fridge are interchangeable, so free ones are
 * assigned here; everything else must be free itself (RQ_ALLOC, RQ_SPACE in gen.py).
 */
export function approval(b: Booking, all: Booking[], eq: IAvenueEquipment[], nowMs: number): IApproval {
  const s: string = b.StartUtc || ''; const e: string = b.EndUtc || '';
  const others: Booking[] = all.filter(o => o.Status === 'Approved' && o.BookingId !== b.BookingId && overlaps(s, e, o));
  const held: string[] = others.reduce<string[]>((a, o) => a.concat(ids(o)), []);
  const free = (c: string): string[] => eq.filter(x => x.Category === c && x.Active && held.indexOf(x.EquipmentId || '') < 0).sort((x, y) => (x.SortOrder || 0) - (y.SortOrder || 0)).map(x => x.EquipmentId || '');
  const nPrep: number = ids(b).filter(i => catOf(eq, i) === 'Prep table').length;
  const wantFridge: boolean = ids(b).some(i => catOf(eq, i) === 'Fridge');
  const prep: string[] = free('Prep table'); const fridge: string[] = free('Fridge');
  const fixed: string[] = fixedIds(b, eq);
  const conf: Booking[] = conflicts(all, s, e, fixed, b.BookingId);
  const clash: boolean = others.some(o => isWhole(o.Space) || isWhole(b.Space) || (o.Space === 'Dining' && b.Space === 'Dining'));
  const why: string = ms(s) < nowMs ? 'The start time has passed. Decline it.'
    : clash ? 'The dining room or the entire facility is reserved then.'
      : conf.length ? 'The equipment is already reserved then.'
        : prep.length < nPrep ? `Only ${prep.length} prep ${prep.length === 1 ? 'table is' : 'tables are'} free then.`
          : wantFridge && !fridge.length ? 'Both refrigerators are in use then.' : '';
  return { ok: !why, why, conflicts: conf, equipmentIds: fixed.concat(prep.slice(0, nPrep), wantFridge ? fridge.slice(0, 1) : []).join(';') };
}

/** First come, first served: a waiting request for the same thing made earlier, 'first' when this one was first, undefined when nobody else asked. */
export function requestedAfter(b: Booking, all: Booking[], eq: IAvenueEquipment[]): Booking | 'first' | undefined {
  const mine: string[] = fixedIds(b, eq);
  const at = (o: Booking): number => ms(o.RequestedAt || o.Created);
  const rivals: Booking[] = all.filter(o => o.Status === 'Pending' && o.Id !== b.Id && low(o.MemberId) !== low(b.MemberId) && overlaps(b.StartUtc || '', b.EndUtc || '', o)
    && (isWhole(o.Space) || isWhole(b.Space) || (o.Space === 'Dining' && b.Space === 'Dining') || ids(o).some(i => mine.indexOf(i) >= 0)));
  if (!rivals.length) { return undefined; }
  return rivals.filter(o => at(o) < at(b) || (at(o) === at(b) && o.Id < b.Id)).sort((x, y) => at(x) - at(y))[0] || 'first';
}

const H: number = 3600000;
const sent = (b: Booking, ci: IAvenueCheckIns[], kind: 'Entry' | 'Exit'): boolean => ci.some(c => c.BookingId === b.BookingId && c.Kind === kind);
/** Flagged by the flow, nobody has followed up, and the checklist still has not come (MISSED_ITEMS, EXITS_ITEMS). */
export const missedEntries = (all: Booking[], ci: IAvenueCheckIns[], now: number): Booking[] => all.filter(b => b.Status === 'Approved' && ms(b.StartUtc) <= now && ms(b.EndUtc) >= now - 12 * H && !!b.MissedCheckInAt && !b.OutreachAt && !sent(b, ci, 'Entry'));
export const overdueExits = (all: Booking[], ci: IAvenueCheckIns[], now: number): Booking[] => all.filter(b => b.Status === 'Approved' && ms(b.EndUtc) <= now && ms(b.EndUtc) >= now - 24 * H && !!b.ExitFlaggedAt && !b.ExitOutreachAt && !sent(b, ci, 'Exit'));
export const failedToReview = (ci: IAvenueCheckIns[], now: number): IAvenueCheckIns[] => ci.filter(c => c.AllPassed === false && !c.ResolvedAt && ms(c.SubmittedAt) >= now - 7 * 24 * H);

/** One plain word for where a reservation stands today. */
export function phase(b: Booking, ci: IAvenueCheckIns[], now: number): { word: string; tone: Tone } {
  if (b.Status === 'Pending') { return { word: 'Pending', tone: 'warn' }; }
  if (b.Status !== 'Approved') { return { word: b.Status || '', tone: 'mute' }; }
  if (sent(b, ci, 'Exit')) { return { word: 'Checked out', tone: 'mute' }; }
  if (now > ms(b.ActualEndUtc || b.EndUtc)) { return sent(b, ci, 'Entry') ? { word: 'Check-Out not sent', tone: 'bad' } : { word: 'Ended', tone: 'mute' }; }
  if (sent(b, ci, 'Entry')) { return { word: 'In the kitchen', tone: 'ok' }; }
  return now >= ms(b.StartUtc) ? { word: 'Check-In not sent', tone: 'warn' } : { word: 'Approved', tone: 'mute' };
}
export type Tone = 'ok' | 'warn' | 'bad' | 'mute';
