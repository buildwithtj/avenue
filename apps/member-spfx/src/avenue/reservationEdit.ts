// "Edit Reservation" from My Reservations (client, 24 Dec 2026). Pure. Nothing here changes a reservation: each kind of change goes
// to staff through a route that already exists, and management approves it (call 11 Nov 2026).
//   more time (same day and start, approved)  -> the extension request
//   date, start, shorter time, equipment      -> a "Change request" support message (old and new values, the reservation id)
//   storage                                   -> a storage request linked to the reservation
import { cookingUnits, buildBusyMap, prepTables, validateSelection } from './availability';
import { canSelfCancel, LAST_DAY_TEXT, LAST_RESERVABLE_DAY, validateExtension } from './booking';
import { addOnLines, addOnStorageInput, ownOverlap, ownOverlapText, type IAddOnLine, type IAddOnStorageInput } from './bookingFlow';
import { addDays, localDay, localTime, timeRange, zoneLabel, zonedToUtc } from './calendar';
import type { ICalendarEntry, IFacility, IMyExtension, IMyRequest, IMySupportMessage, IResource } from './contracts';
import type { RentalPeriod } from './storageRates';
import { memberText } from './support';

export interface IEditForm {
  day: string; start: string; end: string;
  /** Picked cooking equipment ids. */
  picks: string[];
  tables: number;
  /** Storage to add; '' = none. */
  rateId: string; period: RentalPeriod; quantity: number;
}
export interface IEditContext {
  r: IMyRequest; all: IMyRequest[]; facility: IFacility; tz: string; resources: IResource[]; nowMs: number;
  /** Shared calendar entries around the chosen day. */
  entries: ICalendarEntry[];
  changeWaiting: boolean;
}
export interface IEditPlan {
  problems: string[];
  startUtc: string; endUtc: string;
  extendTo?: string;
  change?: { subject: string; body: string };
  storage?: { line: IAddOnLine; input: IAddOnStorageInput };
  /** Shown beside Send: who decides. */
  note?: string;
}

export const CHANGE_SUBJECT: string = 'Change request';
const hhmm = (iso: string, tz: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)).replace(/^24/, '00');
const dayText = (iso: string, tz: string): string => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));
const timeText = (iso: string, tz: string): string => `${localTime(iso, tz)} ${zoneLabel(iso, tz)}`;

/** Equipment can be changed on a cook-station reservation, and on a tasting that reserved kitchen equipment. */
export const hasEquipment = (r: IMyRequest): boolean => r.space === 'Kitchen' || (r.space === 'Dining' && (r.equipmentIds || []).length > 0);

export function editForm(r: IMyRequest, resources: IResource[], tz: string): IEditForm {
  const ids: string[] = r.equipmentIds || [];
  return {
    day: localDay(r.startUtc, tz), start: hhmm(r.startUtc, tz), end: hhmm(r.endUtc, tz),
    picks: cookingUnits(resources).map(u => u.resourceId).filter(id => ids.indexOf(id) >= 0),
    tables: prepTables(resources).filter(u => ids.indexOf(u.resourceId) >= 0).length,
    rateId: '', period: 'Daily', quantity: 1
  };
}

/** The chosen times as instants; unchanged fields keep the stored instants. An end at or before the start means the next day. */
export function editedTimes(r: IMyRequest, f: IEditForm, tz: string): { startUtc: string; endUtc: string } | undefined {
  try {
    const sameStart: boolean = f.day === localDay(r.startUtc, tz) && f.start === hhmm(r.startUtc, tz);
    const startUtc: string = sameStart ? r.startUtc : zonedToUtc(f.day, f.start, tz);
    if (sameStart && f.end === hhmm(r.endUtc, tz)) { return { startUtc, endUtc: r.endUtc }; }
    let endUtc: string = zonedToUtc(f.day, f.end, tz);
    if (Date.parse(endUtc) <= Date.parse(startUtc)) {
      const next: string = zonedToUtc(addDays(f.day, 1), f.end, tz);
      const longest: number = Math.max(12 * 3600000, Date.parse(r.endUtc) - Date.parse(r.startUtc) + 3600000);
      if (Date.parse(next) - Date.parse(startUtc) <= longest) { endUtc = next; }
    }
    return { startUtc, endUtc };
  } catch { return undefined; }
}

/** Ids that another reservation holds at the chosen time (the member's own booking left out). */
export function editBusy(c: IEditContext, entries: ICalendarEntry[]): ReturnType<typeof buildBusyMap> {
  return buildBusyMap(entries, c.r.requestId, (c.facility.earlyEntryMinutes || 0) + (c.facility.cleanupMinutes || 0));
}

export function planEdit(c: IEditContext, f: IEditForm): IEditPlan {
  const { r, tz, resources, facility, nowMs } = c;
  const times = editedTimes(r, f, tz);
  if (!times) { return { problems: ['Choose a date, a start time and an end time.'], startUtc: r.startUtc, endUtc: r.endUtc }; }
  const { startUtc, endUtc } = times;
  const oldStart: number = Date.parse(r.startUtc), oldEnd: number = Date.parse(r.endUtc);
  const start: number = Date.parse(startUtc), end: number = Date.parse(endUtc);
  const startChanged: boolean = start !== oldStart, endChanged: boolean = end !== oldEnd;
  const before: IEditForm = editForm(r, resources, tz);
  const equipChanged: boolean = hasEquipment(r) && (f.tables !== before.tables || f.picks.slice().sort().join() !== before.picks.slice().sort().join());
  const extend: boolean = r.status === 'Approved' && !startChanged && end > oldEnd;
  const needsChange: boolean = startChanged || equipChanged || (endChanged && !extend);
  const problems: string[] = [];

  if (startChanged || endChanged) {
    if (end <= start) { problems.push('The end time must be after the start time.'); }
    else if (end <= nowMs) { problems.push('The end time is in the past.'); }
    if (startChanged && start < nowMs) { problems.push('The start time is in the past.'); }
    if (startChanged && localDay(startUtc, tz) > LAST_RESERVABLE_DAY) { problems.push(LAST_DAY_TEXT); }
    const own: IMyRequest | undefined = ownOverlap(c.all.filter(x => x.requestId !== r.requestId), startUtc, endUtc);
    if (own) { problems.push(ownOverlapText(own, `${dayText(own.startUtc, tz)}, ${timeRange(own.startUtc, own.endUtc, tz)}`)); }
    if (extend) { validateExtension(r, endUtc, nowMs).forEach(p => problems.push(p)); }
  }

  // Conflicts: only for time or equipment the member does not already hold.
  const shrunk: boolean = !equipChanged && start >= oldStart && end <= oldEnd;
  if ((startChanged || endChanged || equipChanged) && end > start && !shrunk) {
    // More time on the same equipment: what ends before the current end is not a conflict of the extension.
    const entries: ICalendarEntry[] = !startChanged && !equipChanged ? c.entries.filter(e => Date.parse(e.endUtc) > oldEnd) : c.entries;
    if (hasEquipment(r)) {
      validateSelection({ mode: 'equipment', unitIds: f.picks, prepTableCount: f.tables, startUtc, endUtc, units: resources, busy: editBusy(c, entries), facility, nowMs: 0 })
        .problems.forEach(p => problems.push(p));
    } else {
      const gap: number = ((facility.earlyEntryMinutes || 0) + (facility.cleanupMinutes || 0)) * 60000;
      if (entries.some(e => e.bookingId !== r.requestId && (r.space === 'Whole facility' || e.space === 'Whole facility') &&
        Date.parse(e.startUtc) - gap < end && start < Date.parse(e.endUtc) + gap)) {
        problems.push('The facility is already reserved for part of that time. Choose another time.');
      }
    }
  }
  if (needsChange && c.changeWaiting) { problems.push('A change request is already waiting for approval.'); }

  let storage: IEditPlan['storage'];
  if (f.rateId) {
    const line: IAddOnLine | undefined = f.quantity % 1 === 0 && f.quantity >= 1 && f.quantity <= 20 ? addOnLines([{ rateId: f.rateId, period: f.period, quantity: f.quantity }])[0] : undefined;
    if (line) { storage = { line, input: addOnStorageInput(line, facility.facilityId, r.requestId) }; }
    else { problems.push('Quantity must be a whole number from 1 to 20.'); }
  }
  if (!startChanged && !endChanged && !equipChanged && !f.rateId) { problems.push('Change something to send a request.'); }

  const late: boolean = needsChange && (startChanged || end < oldEnd) && !canSelfCancel(r.startUtc, nowMs);
  const note: string | undefined = late ? 'Less than 24 hours before the start, so management decides whether to make this change.' : undefined;

  let change: IEditPlan['change'];
  if (needsChange) {
    const names = (picks: string[], tables: number): string => picks.map(id => (resources.filter(u => u.resourceId === id)[0] || { title: id }).title)
      .concat(tables > 0 ? [`${tables} prep ${tables === 1 ? 'table' : 'tables'}`] : []).join(', ') || 'none';
    const lines: string[] = ['Please change this reservation.', `Reservation ID: ${r.requestId}`,
      `Current: ${dayText(r.startUtc, tz)}, ${timeRange(r.startUtc, r.endUtc, tz)} ${zoneLabel(r.startUtc, tz)}`];
    if (localDay(startUtc, tz) !== localDay(r.startUtc, tz)) { lines.push(`Date: old ${dayText(r.startUtc, tz)}, new ${dayText(startUtc, tz)}`); }
    if (hhmm(startUtc, tz) !== hhmm(r.startUtc, tz)) { lines.push(`Start: old ${timeText(r.startUtc, tz)}, new ${timeText(startUtc, tz)}`); }
    // An end that goes as its own extension request is not asked for twice.
    if (!extend && hhmm(endUtc, tz) !== hhmm(r.endUtc, tz)) { lines.push(`End: old ${timeText(r.endUtc, tz)}, new ${timeText(endUtc, tz)}`); }
    if (equipChanged) { lines.push(`Old equipment: ${names(before.picks, before.tables)}`, `New equipment: ${names(f.picks, f.tables)}`); }
    if (late) { lines.push('Sent less than 24 hours before the start.'); }
    change = { subject: `${CHANGE_SUBJECT}: ${dayText(r.startUtc, tz)}, ${timeRange(r.startUtc, r.endUtc, tz)}`, body: lines.join('\n').slice(0, 2000) };
  }
  return { problems: problems.filter((p, i) => problems.indexOf(p) === i), startUtc, endUtc, ...(extend ? { extendTo: endUtc } : {}), ...(change ? { change } : {}), ...(storage ? { storage } : {}), ...(note ? { note } : {}) };
}

export interface IChangeStatus { waiting: boolean; reply?: string; refused?: string }
/** The latest change request for a reservation and what staff answered, from the member's own messages. */
export function changeStatus(messages: IMySupportMessage[] | undefined, requestId: string): IChangeStatus | undefined {
  const mine: IMySupportMessage[] = (messages || []).filter(m => m.subject.indexOf(CHANGE_SUBJECT) === 0 && m.body.split('\n').indexOf(`Reservation ID: ${requestId}`) >= 0);
  if (mine.length === 0) { return undefined; }
  const latest: IMySupportMessage = mine.reduce((a, b) => (b.id > a.id ? b : a));
  const thread: IMySupportMessage[] = (messages || []).filter(m => m.threadId === latest.threadId && m.id >= latest.id).sort((a, b) => a.id - b.id);
  const reply: string | undefined = thread.map(m => (m.reply || '').trim()).filter(Boolean).pop();
  const outcome: string = (latest.outcome || '').trim();
  const refused: string | undefined = /^not accepted/i.test(outcome) ? outcome : undefined;
  return { waiting: !reply && !refused && !/^(closed|archived)/i.test(outcome), ...(reply ? { reply: memberText(reply) } : {}), ...(refused ? { refused } : {}) };
}

/** One line for the latest extra-time request, on the facility clock. The flow's own text (its zone, its mid-dot) is not repeated. */
export function extensionLine(ext: IMyExtension, tz: string): string {
  const until: string = timeText(ext.endUtc, tz);
  const o: string = (ext.outcome || '').trim();
  if (/^extension approved/i.test(o)) { return `Additional hours approved, now ends ${until}`; }
  if (!o || /^extension requested/i.test(o)) { return `Change requested, waiting for approval: additional hours until ${until}`; }
  if (/^extension not approved/i.test(o)) { return `Additional hours until ${until}, not approved`; }
  return `Additional hours until ${until}: ${memberText(o)}`;
}
