// Pure view helpers for the redesigned member console (kits, board geometry, agenda grouping, heat map, calendar file,
// live phase headline). No React, no network. Availability and booking rules stay in availability.ts / windows.ts; every
// member-facing sentence about windows still comes from copy.ts. Anything marked [PROPOSED] is an engineering idea, not a
// client decision.

import { type BookingMode, type BusyMap, type IBusyInterval, type IBusyRange, WHOLE_FACILITY_KEY, unitBusyRanges, unitStatus, type IDayTimeline, type ITimelineSegment, DEFAULT_MIN_PREP_TABLES, assignPrepTables, cookingLoad, cookingUnits, dayTimeline, prepTables } from './availability';
import { addDays, displayTimeZone, localDay, localTime, zonedToUtc } from './calendar';
import { approvalNote, cleaningLine, earlyEntryLine, phaseLine } from './copy';
import { EQUIPMENT_CATEGORIES, type EquipmentCategory, type ICalendarEntry, type IFacility, type IMyRequest, type IResource } from './contracts';
import { type IWindowBooking, bookingPhase, bookingWindows, endsInText, reservationLength, startsInText } from './windows';
import { minuteToUtc } from './ui-helpers';
import { facilityDayLabel } from './home';

const MIN_MS: number = 60000;

/** "AC" for "Ana Cook", "A" for "Ana", "?" for nothing. */
export function initials(name: string): string {
  const parts: string[] = (name || '').replace(/[^A-Za-z0-9À-ɏ\s'-]/g, ' ').split(/\s+/).filter(Boolean);
  if (parts.length === 0) { return '?'; }
  return (parts.length === 1 ? parts[0].slice(0, 1) : parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1)).toUpperCase();
}

// ---- Kits: start from what you are making ----

export type KitKey = 'hot-line' | 'bakery' | 'prep' | 'whole-kitchen' | 'dining' | 'private-event';

export interface IKit {
  key: KitKey;
  title: string;
  sub: string;
  mode: BookingMode;
  /** Categories whose first bookable unit is pre-selected (equipment kits only). */
  categories: EquipmentCategory[];
}

/** [PROPOSED] Kit contents. A category kit picks the first bookable unit of each category; the member toggles the rest on the board. */
export const KITS: IKit[] = [
  { key: 'hot-line', title: 'Hot line', sub: 'Stove and flat-top grill', mode: 'equipment', categories: ['Stove', 'Grill'] },
  { key: 'bakery', title: 'Bakery and ovens', sub: 'Oven, pizza oven and mixer', mode: 'equipment', categories: ['Oven', 'Pizza oven', 'Mixer'] },
  { key: 'prep', title: 'Prep only', sub: 'Prep tables, no cooking', mode: 'equipment', categories: [] },
  { key: 'whole-kitchen', title: 'Whole kitchen', sub: 'All equipment and prep tables', mode: 'whole-kitchen', categories: [] },
  { key: 'dining', title: 'Dining room', sub: 'Tables for a meal or pop-up', mode: 'dining', categories: [] },
  { key: 'private-event', title: 'Private event', sub: 'The whole building', mode: 'private-event', categories: [] }
];

export function kitByKey(key: KitKey): IKit {
  return KITS.filter(k => k.key === key)[0];
}

export interface IKitSelection { mode: BookingMode; unitIds: string[]; prepTableCount: number }

/** What a kit pre-selects: the mode, the cooking units, and the facility's minimum number of prep tables (default 2). */
export function kitSelection(key: KitKey, units: IResource[], facility: IFacility): IKitSelection {
  const kit: IKit = kitByKey(key);
  const minPrep: number = facility.minPrepTables === undefined ? DEFAULT_MIN_PREP_TABLES : facility.minPrepTables;
  const cooking: IResource[] = cookingUnits(units);
  const unitIds: string[] = kit.mode !== 'equipment' ? [] : kit.categories
    .map(c => cooking.filter(u => (u.category || 'Other') === c)[0])
    .filter((u): u is IResource => !!u).map(u => u.resourceId);
  return { mode: kit.mode, unitIds, prepTableCount: Math.min(Math.max(minPrep, 0), Math.max(prepTables(units).length, minPrep)) };
}

/** Equipment grouped by category in display order (prep tables only when `withPrep`). */
export function categoryGroups(units: IResource[], withPrep: boolean = false): { category: EquipmentCategory; title: string; units: IResource[] }[] {
  const titles: Record<EquipmentCategory, string> = {
    'Stove': 'Stoves', 'Grill': 'Grills', 'Oven': 'Ovens', 'Warmer': 'Warmers', 'Pizza oven': 'Pizza Ovens', 'Fridge': 'Refrigerators', 'Mixer': 'Mixers', 'Prep table': 'Prep Tables', 'Other': 'Other Equipment'
  };
  const pool: IResource[] = cookingUnits(units).concat(withPrep ? prepTables(units) : []);
  return EQUIPMENT_CATEGORIES.map(c => ({ category: c, title: titles[c], units: pool.filter(u => (u.category || 'Other') === c) })).filter(g => g.units.length > 0);
}

// ---- Board geometry ----

/** Start minute of the slot under a pointer: floor to the step, kept inside the day. */
export function slotFromX(x: number, left: number, width: number, totalMinutes: number, step: number): number {
  const w: number = width > 0 ? width : 1;
  const raw: number = ((x - left) / w) * totalMinutes;
  const snapped: number = Math.floor(raw / step) * step;
  return Math.min(Math.max(0, snapped), Math.max(0, totalMinutes - step));
}

/** A drawn block from two slot starts (either order). The end slot is included, so tapping one slot twice is one step long. */
export function blockFromSlots(a: number, b: number, step: number, totalMinutes: number): { startMin: number; endMin: number } {
  const startMin: number = Math.min(a, b);
  const endMin: number = Math.min(totalMinutes, Math.max(a, b) + step);
  return { startMin, endMin };
}

/** Union of several lanes' busy segments (an aggregate lane such as "Whole kitchen"). */
export function mergeSegments(lists: ITimelineSegment[][]): ITimelineSegment[] {
  const all: ITimelineSegment[] = ([] as ITimelineSegment[]).concat(...lists).sort((x, y) => x.startMin - y.startMin);
  const out: ITimelineSegment[] = [];
  for (const s of all) {
    const last: ITimelineSegment | undefined = out[out.length - 1];
    if (last && s.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, s.endMin);
      if (last.label !== s.label) { last.label = undefined; }
    } else { out.push({ ...s }); }
  }
  return out;
}

/** Stretches of the day where fewer than `count` prep tables are free (the "Prep tables" lane's muted bars). */
export function prepShortSegments(units: IResource[], busy: BusyMap, tl: IDayTimeline, count: number, step: number): ITimelineSegment[] {
  const segs: ITimelineSegment[] = [];
  for (let m: number = 0; m < tl.totalMinutes; m += step) {
    const a: string = minuteToUtc(tl, m);
    const b: string = minuteToUtc(tl, Math.min(tl.totalMinutes, m + step));
    if (assignPrepTables(units, busy, a, b, count).shortBy > 0) {
      const last: ITimelineSegment | undefined = segs[segs.length - 1];
      if (last && last.endMin === m) { last.endMin = Math.min(tl.totalMinutes, m + step); } else { segs.push({ startMin: m, endMin: Math.min(tl.totalMinutes, m + step), label: 'Not enough free' }); }
    }
  }
  return segs;
}

/** True when a slot start falls inside any busy segment. */
export function slotBusy(segments: ITimelineSegment[], minute: number, step: number): boolean {
  return segments.some(s => s.startMin < minute + step && s.endMin > minute);
}

/** The best `count` start times: the earliest, then each next one at least one block (and at least an hour) after the previous. */
export function pickSlots(starts: string[], lengthMin: number, count: number = 3): string[] {
  const gap: number = Math.max(lengthMin, 60) * MIN_MS;
  const out: string[] = [];
  for (const s of starts) {
    if (out.length >= count) { break; }
    if (out.length === 0 || Date.parse(s) >= Date.parse(out[out.length - 1]) + gap) { out.push(s); }
  }
  return out;
}

// ---- Week heat map ----

export interface IHeatCell { day: string; fraction: number; level: 0 | 1 | 2 | 3 | 4; percent: number }
export interface IHeatRow { unitId: string; title: string; cells: IHeatCell[] }

/** Share of each day each unit is booked (equipment rows x `days` day columns), for the week view. */
export function weekHeat(units: IResource[], busy: BusyMap, startYmd: string, days: number, tz: string): IHeatRow[] {
  const perDay: IDayTimeline[] = [];
  for (let i: number = 0; i < days; i++) { perDay.push(dayTimeline(units, busy, addDays(startYmd, i), tz)); }
  const rows: IHeatRow[] = [];
  perDay[0].rows.forEach((row, ri) => {
    rows.push({
      unitId: row.unitId, title: row.title,
      cells: perDay.map((tl, di) => {
        const booked: number = tl.rows[ri].segments.reduce((sum, s) => sum + (s.endMin - s.startMin), 0);
        const fraction: number = Math.min(1, booked / tl.totalMinutes);
        const level: 0 | 1 | 2 | 3 | 4 = fraction === 0 ? 0 : fraction < 0.25 ? 1 : fraction < 0.5 ? 2 : fraction < 0.75 ? 3 : 4;
        return { day: addDays(startYmd, di), fraction, level, percent: Math.round(fraction * 100) };
      })
    });
  });
  return rows;
}

// ---- My bookings: agenda, month strip ----

export interface IAgendaDay { day: string; requests: IMyRequest[] }

/**
 * Requests grouped by the day they start on the clock `tz` (pass displayTimeZone, so the groups match the times shown; a booking
 * that crosses midnight belongs to its start day). Upcoming: days soonest first; past: days newest first. Within a day, always by
 * start time. Declined and cancelled requests are history only.
 */
export function agendaGroups(requests: IMyRequest[], tz: string, nowMs: number, view: 'upcoming' | 'past'): IAgendaDay[] {
  // 9 Dec 2026: declined and cancelled go to Reservation History only, whatever their date.
  const active = (r: IMyRequest): boolean => Date.parse(r.endUtc) > nowMs && r.status !== 'Cancelled' && r.status !== 'Declined';
  const list: IMyRequest[] = requests.filter(r => active(r) === (view === 'upcoming'))
    .sort((a, b) => (view === 'upcoming' ? 1 : -1) * (Date.parse(a.startUtc) - Date.parse(b.startUtc)));
  const out: IAgendaDay[] = [];
  // 20 Dec 2026 (portal test #13): in Upcoming a reservation still running from an earlier day sits under Today, the day the
  // strip and the "Now" figure show it on, not under a past day's heading.
  const today: string = localDay(new Date(nowMs), tz);
  for (const r of list) {
    const start: string = localDay(r.startUtc, tz);
    const day: string = view === 'upcoming' && start < today ? today : start;
    const last: IAgendaDay | undefined = out[out.length - 1];
    if (last && last.day === day) { last.requests.push(r); } else { out.push({ day, requests: [r] }); }
  }
  if (view === 'past') { out.forEach(g => g.requests.reverse()); }
  return out;
}

/** Date-card header: "Today, Tue, Dec 1", "Tomorrow, Wed, Dec 2", else "Thu, Dec 3"; the year only when it is not today's year. */
export function agendaDayHeader(ymd: string, todayYmd: string): string {
  const opts: Intl.DateTimeFormatOptions = { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' };
  if (ymd.slice(0, 4) !== todayYmd.slice(0, 4)) { opts.year = 'numeric'; }
  const date: string = new Intl.DateTimeFormat('en-US', opts).format(new Date(`${ymd}T12:00:00Z`));
  const diff: number = Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${todayYmd}T00:00:00Z`)) / 86400000);
  return diff === 0 ? `Today, ${date}` : diff === 1 ? `Tomorrow, ${date}` : date;
}

/**
 * A booking block's time header on the clock `tz`: "11:00 AM – 1:00 PM"; when it ends on a later date there, "11:00 AM – 10:30 AM
 * (+1 day)" ("+2 days" ...). An end at exactly midnight does not count as the next day ("10:00 PM – 12:00 AM").
 */
export function blockTimeHeader(startUtc: string, endUtc: string, tz: string): string {
  const days: number = Math.round((Date.parse(`${localDay(new Date(Date.parse(endUtc) - 1), tz)}T00:00:00Z`) - Date.parse(`${localDay(startUtc, tz)}T00:00:00Z`)) / 86400000);
  return `${localTime(startUtc, tz)} – ${localTime(endUtc, tz)}${days > 0 ? ` (+${days} ${days === 1 ? 'day' : 'days'})` : ''}`;
}

export type StripStatus = 'Approved' | 'Pending' | 'Mixed';

export interface IMonthDay {
  ymd: string;
  /** A live booking starts on or runs through this day. */
  booked: boolean;
  today: boolean;
  /** Live bookings touching this day (an overnight booking counts on each day it spans). */
  count: number;
  /** Earliest start of a booking that starts this day; undefined when the day is only crossed by an overnight one. */
  firstStartUtc?: string;
  /** Approved, Pending (incl. not yet processed) or Mixed; undefined when nothing is booked. */
  status?: StripStatus;
  /** Only an overnight booking that started earlier runs through this day. */
  carryOver: boolean;
}

/**
 * `count` days with each day's live bookings (cancelled and declined left out). Upcoming: today and the days after;
 * past: the `count` days ending today. An overnight booking marks every facility-local day it touches.
 */
export function monthStrip(requests: IMyRequest[], todayYmd: string, tz: string, count: number = 31, view: 'upcoming' | 'past' = 'upcoming', nowMs?: number): IMonthDay[] {
  const startYmd: string = view === 'past' ? addDays(todayYmd, 1 - count) : todayYmd;
  const out: IMonthDay[] = [];
  for (let i: number = 0; i < count; i++) {
    const ymd: string = addDays(startYmd, i);
    out.push({ ymd, booked: false, today: ymd === todayYmd, count: 0, carryOver: false });
  }
  const byDay: Map<string, IMonthDay> = new Map(out.map(d => [d.ymd, d] as [string, IMonthDay]));
  for (const r of requests) {
    if (r.status === 'Cancelled' || r.status === 'Declined') { continue; }
    if (view === 'upcoming' && nowMs !== undefined && Date.parse(r.endUtc) <= nowMs) { continue; } // 9 Dec 2026: the tile time is the first active one
    const st: StripStatus = r.status === 'Approved' || r.status === 'No-show credited' ? 'Approved' : 'Pending';
    const first: string = localDay(r.startUtc, tz);
    const last: string = localDay(new Date(Math.max(Date.parse(r.startUtc), Date.parse(r.endUtc) - 1)), tz);
    // ponytail: capped at 7 days per booking; bookings are hours long, the cap only guards bad data.
    for (let ymd: string = first, n: number = 0; ymd <= last && n < 7; ymd = addDays(ymd, 1), n++) {
      const d: IMonthDay | undefined = byDay.get(ymd);
      if (!d) { continue; }
      d.booked = true;
      d.count++;
      d.status = !d.status || d.status === st ? st : 'Mixed';
      if (ymd === first && (!d.firstStartUtc || r.startUtc < d.firstStartUtc)) { d.firstStartUtc = r.startUtc; }
    }
  }
  out.forEach(d => { d.carryOver = d.booked && !d.firstStartUtc; });
  return out;
}

// ---- Home: today in the kitchen ----

export interface ITodayGroup { category: EquipmentCategory; title: string; items: { who: string; startUtc: string; endUtc: string; live: boolean }[] }

/** Who has what for the rest of today, per equipment group (display names only, as the shared calendar already shows). */
export function todayByGroup(entries: ICalendarEntry[], units: IResource[], nowMs: number): ITodayGroup[] {
  const left: ICalendarEntry[] = entries.filter(e => Date.parse(e.endUtc) > nowMs);
  const groups: ITodayGroup[] = [];
  for (const g of categoryGroups(units, true)) {
    const items: ITodayGroup['items'] = left
      .filter(e => e.space === 'Whole facility' || e.equipmentIds.some(id => g.units.some(u => u.resourceId === id)))
      .map(e => ({ who: e.memberName, startUtc: e.startUtc, endUtc: e.endUtc, live: Date.parse(e.startUtc) <= nowMs }))
      .filter((x, i, all) => all.findIndex(y => y.who === x.who && y.startUtc === x.startUtc) === i);
    if (items.length > 0) { groups.push({ category: g.category, title: g.title, items }); }
  }
  return groups;
}

// ---- Live phase headline (Home status module and drawer) ----

export type PhaseTone = 'pending' | 'soon' | 'entry' | 'live' | 'clean' | 'leave' | 'done';

export interface IPhaseView {
  tone: PhaseTone;
  /** Small label above the headline. */
  label: string;
  /** The one line that matters now. */
  headline: string;
  /** Supporting sentence from copy.ts. */
  detail: string;
  /** Show the Extend button (inside the end-of-booking window). */
  extend: boolean;
}

const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The live state of a booking, in the words of copy.ts. A booking that is not Approved is "Waiting for approval". */
export function phaseView(b: IWindowBooking & { status?: string }, f: IFacility, nowMs: number): IPhaseView {
  const t = (iso: string): string => localTime(iso, displayTimeZone(f));
  if (b.status !== 'Approved') {
    return { tone: 'pending', label: 'Waiting for Flavors Culinary Hub | Hyattsville', headline: 'Waiting for approval', detail: approvalNote(), extend: false };
  }
  const w = bookingWindows(b, f);
  switch (bookingPhase(b, f, nowMs)) {
    case 'upcoming':
      return { tone: 'soon', label: cap(startsInText(b, nowMs)), headline: (f.earlyEntryMinutes ? `Entry opens ${t(w.entryOpensUtc)}` : `Starts ${t(w.startUtc)}`), detail: earlyEntryLine(b, f), extend: false };
    case 'entry-open':
      return { tone: 'entry', label: 'Entry is open', headline: `You can come in now`, detail: phaseLine(b, f, nowMs), extend: false };
    case 'in-progress':
      return { tone: 'live', label: 'In Progress', headline: `In Progress, until ${t(w.endUtc)}`, detail: cap(endsInText(b, nowMs)) + '.', extend: false };
    case 'ending-soon':
      return { tone: 'clean', label: 'Time to clean up', headline: `Time to clean up, ${endsInText(b, nowMs)}`, detail: 'Need additional time? Request an extension.', extend: true };
    case 'cleanup':
      return { tone: 'leave', label: 'Cleaning time', headline: `Cleaning time: leave by ${t(w.cleanupEndsUtc)}`, detail: cleaningLine(b, f), extend: false };
    default:
      return { tone: 'done', label: 'Finished', headline: 'This reservation is finished', detail: '', extend: false };
  }
}

// ---- Equipment artwork key ----

export type ArtKey = 'stove' | 'flattop' | 'oven' | 'oven-upper' | 'oven-lower' | 'warmer' | 'pizza' | 'prep' | 'mixer' | 'fryer' | 'rack' | 'fridge' | 'dining' | 'generic';

/** Picks the artwork from any mix of category, id and title text ("Stove", "oven-up", "Convection Oven (Upper)"). */
export function artKeyFor(...hints: (string | undefined)[]): ArtKey {
  const h: string = hints.filter(Boolean).join(' ').toLowerCase();
  if (/fryer/.test(h)) { return 'fryer'; }
  if (/fridge|refrigerat|freezer|reach-in/.test(h)) { return 'fridge'; }
  if (/rack/.test(h)) { return 'rack'; }
  if (/pizza/.test(h)) { return 'pizza'; }
  if (/prep/.test(h)) { return 'prep'; }
  if (/mix/.test(h)) { return 'mixer'; }
  if (/warm|holding|cabinet/.test(h)) { return 'warmer'; }
  if (/grill|flat ?top|griddle/.test(h)) { return 'flattop'; }
  // Stove before oven: "Gas Stove w/Under Oven" is a stove.
  if (/stove|range|burner/.test(h)) { return 'stove'; }
  if (/oven|convection/.test(h)) { return /upper|oven-up\b/.test(h) ? 'oven-upper' : /lower|oven-low\b/.test(h) ? 'oven-lower' : 'oven'; }
  if (/dining|room|table/.test(h)) { return 'dining'; }
  return 'generic';
}

// ---- Calendar file (.ics), generated in the browser ----

const icsText = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsStamp = (iso: string): string => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** RFC 5545 line folding at 75 characters (continuation lines start with one space). */
function fold(line: string): string {
  const parts: string[] = [];
  let rest: string = line;
  while (rest.length > 75) { parts.push(rest.slice(0, 75)); rest = ' ' + rest.slice(75); }
  parts.push(rest);
  return parts.join('\r\n');
}

export interface IIcsInput { id: string; startUtc: string; endUtc: string; summary: string; description: string; location: string }

/** A one-event iCalendar file (UTC times, CRLF line ends). `nowIso` stamps the file. */
export function buildIcs(e: IIcsInput, nowIso: string = new Date().toISOString()): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Avenue//Member console//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${e.id.replace(/[^A-Za-z0-9._-]/g, '')}@avenue`, `DTSTAMP:${icsStamp(nowIso)}`, `DTSTART:${icsStamp(e.startUtc)}`, `DTEND:${icsStamp(e.endUtc)}`,
    `SUMMARY:${icsText(e.summary)}`, `DESCRIPTION:${icsText(e.description)}`, `LOCATION:${icsText(e.location)}`, 'STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR'
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function icsFileName(startUtc: string): string {
  return `flavors-reservation-${new Date(startUtc).toISOString().slice(0, 10)}.ics`;
}

// ---- Book: equipment availability in words (1.17.17) ----
// What the member needs to decide: "can I have this unit at my time, and if not, when is it free?" All times on the facility's clock
// (`tz` = displayTimeZone), from the same busy map the Book page uses.

/** "2:00 – 4:00 PM" (one AM/PM when both ends share it), "11:00 AM – 1:00 PM". */
export function clockRange(startMs: number, endMs: number, tz: string): string {
  const a: string = localTime(new Date(startMs).toISOString(), tz);
  const b: string = localTime(new Date(endMs).toISOString(), tz);
  const tail = (x: string): string => x.slice(-2);
  return tail(a) === tail(b) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`;
}

/** One busy range as seen on the day [dayStartUtc, dayEndUtc): "2:00 – 4:00 PM", "until 2:00 AM", "from 10:00 PM", "all day". */
export function busyRangeText(r: IBusyRange, dayStartUtc: string, dayEndUtc: string, tz: string): string {
  const a: number = Date.parse(dayStartUtc);
  const b: number = Date.parse(dayEndUtc);
  if (r.startMs <= a && r.endMs >= b) { return 'all day'; }
  if (r.startMs <= a) { return `until ${localTime(new Date(r.endMs).toISOString(), tz)}`; }
  if (r.endMs >= b) { return `from ${localTime(new Date(r.startMs).toISOString(), tz)}`; }
  return clockRange(r.startMs, r.endMs, tz);
}

/** A unit's day before a time is picked: "Free all day", "Busy 2:00 – 4:00 PM", "Busy 9:00 – 11:00 AM, 2:00 – 4:00 PM +1 more". */
export function unitDayText(unitId: string, busy: BusyMap, dayStartUtc: string, dayEndUtc: string, tz: string): string {
  const ranges: IBusyRange[] = unitBusyRanges(unitId, busy, dayStartUtc, dayEndUtc);
  if (ranges.length === 0) { return 'Available all day'; }
  const shown: string = ranges.slice(0, 2).map(r => busyRangeText(r, dayStartUtc, dayEndUtc, tz)).join(', ');
  return `Busy ${shown}${ranges.length > 2 ? ` +${ranges.length - 2} more` : ''}`;
}

export interface IUnitAtTime { free: boolean; text: string; freeFromUtc?: string }

/**
 * A unit at the member's picked time: "Available at your time", or "Busy, available from 4:00 PM" (shortened 1.17.26 so it fits one line on a phone; the next moment it is
 * free, quiet gap included; another day is named: "available from 1:00 AM Wed").
 */
export function unitAtTime(unitId: string, startUtc: string, endUtc: string, busy: BusyMap, tz: string): IUnitAtTime {
  const st = unitStatus(unitId, startUtc, endUtc, busy);
  if (st.free) { return { free: true, text: 'Available at your time' }; }
  const until: string | undefined = st.takenUntilUtc;
  if (!until) { return { free: false, text: 'Busy at your time' }; }
  const other: boolean = localDay(until, tz) !== localDay(startUtc, tz);
  const day: string = other ? ` ${new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(until))}` : '';
  return { free: false, text: `Busy, available from ${localTime(until, tz)}${day}`, freeFromUtc: until };
}

/** Category header count: "2 of 3 available" at the picked time, "2 of 3 available all day" before one is picked (client, 8 Dec 2026: "Free" is "Available"). */
export function categoryFreeText(free: number, total: number, timed: boolean): string {
  return `${free} of ${total} available${timed ? '' : ' all day'}`;
}
/** Home "Upcoming Reservations" card (client wording, 3 Dec 2026): "Starts in 2 h 1 min", "Entry opens 2:30 PM", "Today, 3:00 PM – 6:00 PM".
 *  While the reservation runs the first line is "Ends in …". `when` uses the facility's clock (tz); entry is the facility's early-entry time. */
export function nextReservationLines(b: IWindowBooking, f: IFacility, tz: string, nowMs: number): { countdown: string; entry: string; when: string; day: string; time: string; length: string } {
  const st: number = Date.parse(b.startUtc);
  const s: string = startsInText(b, nowMs);
  const e: string = endsInText(b, nowMs);
  const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
  const today: string = localDay(new Date(nowMs), tz);
  const day: string = localDay(b.startUtc, tz);
  const diff: number = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const dayLabel: string = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : facilityDayLabel(day, today); // the year when it is not this year (9 Dec 2026)
  return {
    countdown: s ? cap(s) : e ? cap(e) : 'Finished',
    entry: `Entry opens ${localTime(bookingWindows(b, f).entryOpensUtc, tz)}`,
    when: `${dayLabel}, ${localTime(b.startUtc, tz)} – ${localTime(b.endUtc, tz)}`,
    day: dayLabel, // Home (8 Dec 2026): the time is the key figure, the day and the length under it
    time: `${localTime(b.startUtc, tz)} – ${localTime(b.endUtc, tz)}`,
    length: reservationLength(Date.parse(b.endUtc) - st)
  };
}

export interface IOpenDay { ymd: string; text: string; state: 'free' | 'part' | 'busy'; }
/** The words under a day on Home's This Week: how many reservations it has (client, 24 Dec 2026). */
export function dayWord(count: number): string { return count === 0 ? 'Available' : `${count} Reservation${count === 1 ? '' : 's'}`; }

/** One stretch of a day on the Open calendar. `part` can be reserved (some cooking equipment is still free); `event` is a private event. */
export interface IOpenWindow { startMs: number; endMs: number; state: 'past' | 'free' | 'part' | 'busy' | 'event'; text: string; detail?: string }

/**
 * Open calendar (client, 3 Dec 2026: "see what days/times are available"): the day cut into windows in words, checked in `stepMinutes`
 * slots over the cooking equipment (prep tables come with every reservation). Free when nothing is taken; part when some pieces are
 * taken (still reservable, "Some equipment busy" as a second line); busy when every piece is taken; event when a private event holds
 * the facility. Today starts at the next slot (a start earlier than now cannot be picked); earlier is one `past` window.
 * [PROPOSED] wording and the 30-minute check (Q-P6). No cooking equipment: no windows.
 */
export function openWindows(units: IResource[], busy: BusyMap, ymd: string, tz: string, nowMs: number, stepMinutes: number = 30): IOpenWindow[] {
  const cooking: IResource[] = cookingUnits(units);
  if (cooking.length === 0) { return []; }
  const a: number = Date.parse(zonedToUtc(ymd, '00:00', tz));
  const b: number = Date.parse(zonedToUtc(addDays(ymd, 1), '00:00', tz));
  const step: number = stepMinutes * 60000;
  const from: number = Math.min(b, Math.max(a, Math.ceil(nowMs / step) * step));
  const out: IOpenWindow[] = from > a ? [{ startMs: a, endMs: from, state: 'past', text: 'Past' }] : [];
  const event: IBusyInterval[] = busy.get(WHOLE_FACILITY_KEY) || [];
  for (let t: number = from; t < b; t += step) {
    const e: number = Math.min(t + step, b);
    const x: string = new Date(t).toISOString(); const y: string = new Date(e).toISOString();
    const st: IOpenWindow['state'] = event.some(v => v.startMs < e && v.endMs > t) ? 'event' : cookingLoad(units, busy, x, y).state;
    const last: IOpenWindow | undefined = out[out.length - 1];
    if (last && last.state === st && last.endMs === t) { last.endMs = e; } else { out.push({ startMs: t, endMs: e, state: st, text: '' }); }
  }
  const dayA: string = new Date(a).toISOString(); const dayB: string = new Date(b).toISOString();
  for (const w of out) {
    if (w.state === 'past') { continue; }
    const r: string = busyRangeText(w, dayA, dayB, tz);
    // Words follow `cookingLoad` (one rule): part is "Some equipment busy", never "Free" (4 Dec audit: "Free until 4:30 AM" while every stove was taken).
    w.text = w.state === 'event' ? `Private event, facility closed ${r}` : `${w.state === 'busy' ? 'Busy' : w.state === 'part' ? 'Some equipment busy' : 'Available'} ${r}`;
  }
  return out;
}

/**
 * Home "This week" tile: the day from the same windows as the Open calendar, so the two always agree. Free when every remaining
 * window is free; busy when none is free or part; otherwise part. The text lists the busy and the partly busy stretches.
 */
export function openDayText(units: IResource[], busy: BusyMap, ymd: string, tz: string, nowMs: number, stepMinutes: number = 30): IOpenDay {
  const ws: IOpenWindow[] = openWindows(units, busy, ymd, tz, nowMs, stepMinutes).filter(w => w.state !== 'past');
  const dayA: string = zonedToUtc(ymd, '00:00', tz); const dayB: string = zonedToUtc(addDays(ymd, 1), '00:00', tz);
  const list = (rs: IOpenWindow[]): string => `${rs.slice(0, 2).map(r => busyRangeText(r, dayA, dayB, tz)).join(', ')}${rs.length > 2 ? ` +${rs.length - 2} more` : ''}`;
  const full: IOpenWindow[] = ws.filter(w => w.state === 'busy' || w.state === 'event');
  const part: IOpenWindow[] = ws.filter(w => w.state === 'part');
  if (full.length === 0 && part.length === 0) { return { ymd, text: 'Available all day', state: 'free' }; }
  const text: string = [full.length > 0 ? `Busy ${list(full)}` : '', part.length > 0 ? `Some equipment busy ${list(part)}` : ''].filter(Boolean).join(', ');
  return { ymd, text, state: ws.every(w => w.state === 'busy' || w.state === 'event') ? 'busy' : 'part' };
}
