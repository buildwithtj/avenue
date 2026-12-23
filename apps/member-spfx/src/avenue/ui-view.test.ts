import { buildIcs, KITS, agendaDayHeader, dayWord, agendaGroups, blockTimeHeader, artKeyFor, blockFromSlots, initials, kitSelection, mergeSegments, monthStrip, phaseView, pickSlots, slotFromX, weekHeat, nextReservationLines, openDayText, openWindows } from './ui-view';
import { buildBusyMap } from './availability';
import type { ICalendarEntry, IFacility, IMyRequest, IResource } from './contracts';
import { zonedToUtc } from './calendar';

const f: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York', earlyEntryMinutes: 30, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
const U = (id: string, title: string, category: IResource['category'], sortOrder: number): IResource =>
  ({ resourceId: id, title, kind: category === 'Prep table' ? 'Prep table' : 'Equipment', category, sortOrder, bookable: true });
const units: IResource[] = [U('s1', 'Stove #1', 'Stove', 1), U('s2', 'Stove #2', 'Stove', 2), U('g1', 'Grill #1', 'Grill', 3), U('o1', 'Oven', 'Oven', 4), U('p1', 'Prep 1', 'Prep table', 5), U('p2', 'Prep 2', 'Prep table', 6), U('p3', 'Prep 3', 'Prep table', 7)];

describe('kits', () => {
  it('hot line pre-selects the first stove and grill plus the minimum prep tables', () => {
    expect(kitSelection('hot-line', units, f)).toEqual({ mode: 'equipment', unitIds: ['s1', 'g1'], prepTableCount: 2 });
    expect(kitSelection('prep', units, { ...f, minPrepTables: 3 })).toEqual({ mode: 'equipment', unitIds: [], prepTableCount: 3 });
    expect(kitSelection('private-event', units, f).mode).toBe('private-event');
    expect(KITS.map(k => k.title)).toEqual(['Hot line', 'Bakery and ovens', 'Prep only', 'Whole kitchen', 'Dining room', 'Private event']);
  });
});

describe('board geometry', () => {
  it('snaps to the step and includes the end slot', () => {
    expect(slotFromX(250, 0, 1000, 1440, 30)).toBe(360);
    expect(slotFromX(5000, 0, 1000, 1440, 30)).toBe(1410);
    expect(blockFromSlots(600, 540, 30, 1440)).toEqual({ startMin: 540, endMin: 630 });
    expect(blockFromSlots(600, 600, 30, 1440)).toEqual({ startMin: 600, endMin: 630 });
    expect(mergeSegments([[{ startMin: 0, endMin: 60, label: 'A' }], [{ startMin: 30, endMin: 90, label: 'B' }]])).toEqual([{ startMin: 0, endMin: 90, label: undefined }]);
  });
  it('picks well-spaced slots', () => {
    const base = Date.parse('2026-11-20T14:00:00Z');
    const s = [0, 30, 60, 120, 180, 240].map(m => new Date(base + m * 60000).toISOString());
    expect(pickSlots(s, 120, 3).map(x => (Date.parse(x) - base) / 60000)).toEqual([0, 120, 240]);
  });
});

describe('agenda, strip, heat', () => {
  const r = (id: string, s: string, e: string, status: IMyRequest['status'] = 'Approved'): IMyRequest => ({ requestId: id, space: 'Kitchen', startUtc: s, endUtc: e, cancelSent: false, cancelRequested: false, status });
  const now = Date.parse('2026-11-18T12:00:00Z');
  const reqs = [r('a', '2026-11-19T15:00:00Z', '2026-11-19T17:00:00Z'), r('b', '2026-11-19T19:00:00Z', '2026-11-19T20:00:00Z'), r('c', '2026-11-10T15:00:00Z', '2026-11-10T17:00:00Z'), r('d', '2026-11-21T15:00:00Z', '2026-11-21T17:00:00Z', 'Declined')];
  it('groups by day; declined and cancelled go to Reservation History only (9 Dec 2026)', () => {
    const up = agendaGroups(reqs, f.timeZone, now, 'upcoming');
    expect(up.map(g => [g.day, g.requests.length])).toEqual([['2026-11-19', 2]]);
    expect(agendaGroups(reqs, f.timeZone, now, 'past').map(g => g.requests.map(x => x.requestId))).toEqual([['d'], ['c']]);
    const cancelled = r('x', '2026-11-19T13:00:00Z', '2026-11-19T14:00:00Z', 'Cancelled');
    expect(agendaGroups([...reqs, cancelled], f.timeZone, now, 'upcoming')[0].requests.map(x => x.requestId)).toEqual(['a', 'b']);
  });
  it('the strip tile time is the first active reservation: declined and ones already over are left out (9 Dec 2026)', () => {
    const at = Date.parse('2026-11-18T17:00:00Z'); // 12:00 PM in New York
    const today = [r('gone', '2026-11-18T05:00:00Z', '2026-11-18T07:00:00Z'), r('no', '2026-11-18T05:00:00Z', '2026-11-18T17:30:00Z', 'Declined'), r('next', '2026-11-18T17:30:00Z', '2026-11-18T19:00:00Z')];
    const m = monthStrip(today, '2026-11-18', f.timeZone, 3, 'upcoming', at);
    expect([m[0].count, m[0].firstStartUtc]).toEqual([1, '2026-11-18T17:30:00Z']);
    expect(monthStrip(today, '2026-11-18', f.timeZone, 3, 'upcoming')[0].count).toBe(2); // without a clock: every live one, as before
  });
  it('marks booked days but not declined ones', () => {
    const m = monthStrip(reqs, '2026-11-18', f.timeZone, 5);
    expect(m.map(d => d.booked)).toEqual([false, true, false, false, false]);
    expect(m[0].today).toBe(true);
  });
  it('shades the week by share of the day booked', () => {
    const busy = buildBusyMap([{ bookingId: 'x', resourceId: '', space: 'Kitchen', equipmentIds: ['s1'], memberName: 'A', startUtc: '2026-11-19T05:00:00Z', endUtc: '2026-11-19T17:00:00Z' }]);
    const rows = weekHeat(units, busy, '2026-11-18', 3, f.timeZone);
    const s1 = rows.filter(x => x.unitId === 's1')[0];
    expect(s1.cells.map(c => c.level)).toEqual([0, 3, 0]);
    expect(s1.cells[1].percent).toBe(50);
  });
});

describe('live phase', () => {
  const b = { startUtc: '2026-11-18T19:00:00Z', endUtc: '2026-11-18T22:00:00Z', status: 'Approved' };
  const at = (iso: string): number => Date.parse(iso);
  it('words each phase from the facility settings', () => {
    expect(phaseView(b, f, at('2026-11-18T17:00:00Z')).headline).toBe('Entry opens 1:30 PM');
    expect(phaseView(b, f, at('2026-11-18T20:00:00Z')).headline).toBe('In the kitchen until 5:00 PM');
    const clean = phaseView(b, f, at('2026-11-18T21:32:00Z'));
    expect(clean.headline).toBe('Time to clean up, ends in 28 min');
    expect(clean.extend).toBe(true);
    expect(phaseView(b, f, at('2026-11-18T22:10:00Z')).headline).toBe('Cleaning time: leave by 5:30 PM');
    expect(phaseView({ ...b, status: 'Pending' }, f, 0).headline).toBe('Waiting for approval');
  });
});

describe('art key and calendar file', () => {
  it('maps categories, ids and titles to artwork', () => {
    expect(artKeyFor('Stove')).toBe('stove');
    expect(artKeyFor('oven-up', 'Convection Oven (Upper)', 'Oven')).toBe('oven-upper');
    expect(artKeyFor('Pizza oven')).toBe('pizza');
    expect(artKeyFor('x', 'Flat Top Gas Grill #2', 'Grill')).toBe('flattop');
    expect(artKeyFor('Prep table')).toBe('prep');
    expect(artKeyFor('???')).toBe('generic');
    expect(initials('Ana Cook')).toBe('AC');
  });
  it('writes a valid one-event ics with CRLF and escapes', () => {
    const ics = buildIcs({ id: 'req-1', startUtc: '2026-11-18T19:00:00Z', endUtc: '2026-11-18T22:00:00Z', summary: 'Kitchen, Stove #1', description: 'Line one\nLine two; ok', location: 'Flavors' }, '2026-11-17T00:00:00Z');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261118T190000Z');
    expect(ics).toContain('DTEND:20261118T220000Z');
    expect(ics).toContain('SUMMARY:Kitchen\\, Stove #1');
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two\\; ok');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});

import { bookingAlerts, unseenAlerts } from './ui-helpers';
describe('alerts', () => {
  const mem = (): { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } => { const m: Record<string, string> = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; };
  const req = (id: string, status: string): never => ({ requestId: id, space: 'Kitchen', startUtc: 'x', endUtc: 'y', cancelSent: false, cancelRequested: false, status } as never);
  it('starts empty (baseline), then alerts only on a new decision', () => {
    const st = mem();
    const a1 = bookingAlerts([req('r1', 'Approved')], () => 'when');
    expect(unseenAlerts(a1, st)).toHaveLength(0);
    const a2 = bookingAlerts([req('r1', 'Approved'), req('r2', 'Approved'), req('r3', 'Declined')], () => 'when');
    expect(unseenAlerts(a2, st).map(a => a.title)).toEqual(['Reservation Confirmed', 'Request Declined']);
  });
  it('an approved extension gives the new time in the member\'s zone, not the flow\'s kitchen clock', () => {
    const r = { ...(req('r1', 'Approved') as object), extension: { endUtc: 'z', outcome: 'Extension approved \u00b7 now ends 4:30 PM' } } as never;
    expect(bookingAlerts([r], () => 'Mon, 12:00 AM \u2013 3:00 AM').map(a => a.text)).toContain('Extension approved, Mon, 12:00 AM \u2013 3:00 AM');
  });
  it('ignores pending requests', () => { expect(bookingAlerts([req('r1', 'Pending')], () => 'w')).toHaveLength(0); });
  it('reminds 24 hours and 1 hour before an approved booking, once each', () => {
    const now = Date.parse('2026-06-02T12:00:00Z');
    const at = (iso: string): never => ({ requestId: 'r9', space: 'Kitchen', startUtc: iso, endUtc: '2026-06-03T20:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' } as never);
    expect(bookingAlerts([at('2026-06-03T09:00:00Z')], () => 'w', now).map(a => a.key)).toEqual(expect.arrayContaining(['r9|remind24', 'r9|Approved']));
    expect(bookingAlerts([at('2026-06-02T12:30:00Z')], () => 'w', now).map(a => a.key)).toContain('r9|remind1');
    expect(bookingAlerts([at('2026-06-09T12:30:00Z')], () => 'w', now).map(a => a.key)).toEqual(['r9|Approved']);
  });
});

describe('My bookings date cards (1.17.15)', () => {
  const r = (id: string, s: string, e: string): IMyRequest => ({ requestId: id, space: 'Kitchen', startUtc: s, endUtc: e, cancelSent: false, cancelRequested: false, status: 'Approved' });
  const sp = (x: string): string => x.replace(/\u202f/g, ' ');
  it('headers: Today and Tomorrow with the date, other days the date alone, the year only when it is not this year', () => {
    expect(agendaDayHeader('2026-12-01', '2026-12-01')).toBe('Today, Tue, Dec 1');
    expect(agendaDayHeader('2026-12-02', '2026-12-01')).toBe('Tomorrow, Wed, Dec 2');
    expect(agendaDayHeader('2026-12-03', '2026-12-01')).toBe('Thu, Dec 3');
    expect(agendaDayHeader('2026-11-30', '2026-12-01')).toBe('Mon, Nov 30');
    expect(agendaDayHeader('2027-01-01', '2026-12-31')).toBe('Tomorrow, Fri, Jan 1, 2027');
    expect(agendaDayHeader('2027-01-04', '2026-12-31')).toBe('Mon, Jan 4, 2027');
  });
  it('two bookings on one day and one on another make two date cards; days and times in order; a past day still lists by start', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const list = [r('late', '2026-12-03T19:00:00Z', '2026-12-03T21:00:00Z'), r('other', '2026-12-05T15:00:00Z', '2026-12-05T16:00:00Z'), r('early', '2026-12-03T14:00:00Z', '2026-12-03T16:00:00Z')];
    const up = agendaGroups(list, 'America/New_York', now, 'upcoming');
    expect(up.map(g => [g.day, g.requests.map(x => x.requestId)])).toEqual([['2026-12-03', ['early', 'late']], ['2026-12-05', ['other']]]);
    const past = agendaGroups(list, 'America/New_York', Date.parse('2026-12-10T00:00:00Z'), 'past');
    expect(past.map(g => [g.day, g.requests.map(x => x.requestId)])).toEqual([['2026-12-05', ['other']], ['2026-12-03', ['early', 'late']]]);
  });
  it('a booking ending on a later date says so in its time header; an end at midnight does not', () => {
    expect(sp(blockTimeHeader('2026-12-04T16:00:00Z', '2026-12-05T15:30:00Z', f.timeZone))).toBe('11:00 AM – 10:30 AM (+1 day)');
    expect(sp(blockTimeHeader('2026-12-02T03:00:00Z', '2026-12-02T05:00:00Z', f.timeZone))).toBe('10:00 PM – 12:00 AM');
    expect(sp(blockTimeHeader('2026-12-04T16:00:00Z', '2026-12-06T16:00:00Z', f.timeZone))).toBe('11:00 AM – 11:00 AM (+2 days)');
  });
  it('a booking that crosses midnight belongs to the day it starts', () => {
    const g = agendaGroups([r('night', '2026-12-04T03:00:00Z', '2026-12-04T07:00:00Z')], 'America/New_York', Date.parse('2026-12-01T12:00:00Z'), 'upcoming');
    expect(g.map(x => x.day)).toEqual(['2026-12-03']);
  });
  it('20 Dec 2026: in Upcoming a reservation still running from yesterday is listed under Today, as the strip shows it', () => {
    const g = agendaGroups([r('night', '2026-12-04T03:00:00Z', '2026-12-04T07:00:00Z'), r('later', '2026-12-04T15:00:00Z', '2026-12-04T16:00:00Z')], 'America/New_York', Date.parse('2026-12-04T06:00:00Z'), 'upcoming');
    expect(g.map(x => [x.day, x.requests.map(q => q.requestId)])).toEqual([['2026-12-04', ['night', 'later']]]);
  });
  it('a device in Asia/Kolkata groups and times by its own clock, not the facility date', () => {
    const b = r('ist', '2026-12-01T20:00:00Z', '2026-12-01T22:00:00Z'); // 3:00 PM Dec 1 in New York, 1:30 AM Dec 2 in India
    const now = Date.parse('2026-12-01T08:00:00Z');
    expect(agendaGroups([b], f.timeZone, now, 'upcoming')[0].day).toBe('2026-12-01');
    const ist = agendaGroups([b], 'Asia/Kolkata', now, 'upcoming');
    expect(ist[0].day).toBe('2026-12-02');
    expect(agendaDayHeader(ist[0].day, '2026-12-01')).toBe('Tomorrow, Wed, Dec 2');
    expect(sp(blockTimeHeader(b.startUtc, b.endUtc, 'Asia/Kolkata'))).toBe('1:30 AM – 3:30 AM');
    expect(sp(blockTimeHeader(b.startUtc, b.endUtc, f.timeZone))).toBe('3:00 PM – 5:00 PM');
  });
});

describe('Home helpers (client feedback, 3 Dec 2026)', () => {
  const TZ = 'America/New_York';
  const fac = { facilityId: 'f', title: 'F', timeZone: TZ, earlyEntryMinutes: 30 } as IFacility;
  const units = [{ resourceId: 's1', title: 'Stove 1', kind: 'Equipment', category: 'Stove', sortOrder: 1 }, { resourceId: 's2', title: 'Stove 2', kind: 'Equipment', category: 'Stove', sortOrder: 2 }, { resourceId: 'p1', title: 'Prep 1', kind: 'Prep table', category: 'Prep table', sortOrder: 3 }] as IResource[];
  const day = '2026-12-10';
  const at = (hm: string): string => zonedToUtc(day, hm, TZ);
  const e = (ids: string[], a: string, b: string, space: string = 'Kitchen'): ICalendarEntry => ({ bookingId: `${a}${ids.join()}`, resourceId: '', space, equipmentIds: ids, memberName: 'X', startUtc: at(a), endUtc: at(b) } as ICalendarEntry);
  const before = Date.parse('2026-12-01T12:00:00Z');
  it('openDayText: free, partly booked (prep tables ignored), busy when every piece is taken or a private event holds the facility', () => {
    expect(openDayText(units, buildBusyMap([]), day, TZ, before)).toEqual({ ymd: day, text: 'Available all day', state: 'free' });
    expect(openDayText(units, buildBusyMap([e(['p1'], '09:00', '11:00')]), day, TZ, before).state).toBe('free');
    expect(openDayText(units, buildBusyMap([e(['s1'], '09:00', '11:00')]), day, TZ, before)).toMatchObject({ text: 'Some equipment busy 9:00 – 11:00 AM', state: 'part' });
    expect(openDayText(units, buildBusyMap([e(['s1', 's2'], '14:00', '16:00')]), day, TZ, before)).toMatchObject({ text: 'Busy 2:00 – 4:00 PM', state: 'part' });
    expect(openDayText(units, buildBusyMap([e([], '18:00', '23:00', 'Whole facility')]), day, TZ, before)).toMatchObject({ text: 'Busy 6:00 – 11:00 PM', state: 'part' });
  });
  it('openDayText: a day busy from end to end is busy; busy and partly busy stretches are both named; the tile agrees with the calendar', () => {
    expect(openDayText(units, buildBusyMap([e(['s1', 's2'], '00:00', '23:59')]), day, TZ, before)).toMatchObject({ state: 'busy' });
    const d = openDayText(units, buildBusyMap([e(['s1'], '09:00', '11:00'), e(['s1', 's2'], '14:00', '16:00')]), day, TZ, before);
    expect(d).toMatchObject({ text: 'Busy 2:00 – 4:00 PM, Some equipment busy 9:00 – 11:00 AM', state: 'part' });
  });
  it('openDayText on the day itself starts at the current slot, so a morning booking already over is not reported', () => {
    expect(openDayText(units, buildBusyMap([e(['s1'], '09:00', '11:00')]), day, TZ, Date.parse(at('13:10'))).state).toBe('free');
  });
  it('openWindows: the day as free, part, busy and private-event windows in words; today starts at the next slot', () => {
    const txt = (ws: { state: string; text: string; detail?: string }[]): string[] => ws.map(w => `${w.state}|${w.text}${w.detail ? `|${w.detail}` : ''}`);
    expect(txt(openWindows(units, buildBusyMap([]), day, TZ, before))).toEqual(['free|Available all day']);
    expect(txt(openWindows(units, buildBusyMap([e(['s1'], '09:00', '11:00'), e(['s1', 's2'], '14:00', '16:00'), e([], '20:00', '22:00', 'Whole facility')]), day, TZ, before))).toEqual([
      'free|Available until 9:00 AM', 'part|Some equipment busy 9:00 – 11:00 AM', 'free|Available 11:00 AM – 2:00 PM', 'busy|Busy 2:00 – 4:00 PM',
      'free|Available 4:00 – 8:00 PM', 'event|Private event, facility closed 8:00 – 10:00 PM', 'free|Available from 10:00 PM'
    ]);
    // 13:10 on the day: everything before 13:30 is one past window, so no start earlier than now can be picked.
    const now = openWindows(units, buildBusyMap([]), day, TZ, Date.parse(at('13:10')));
    expect(txt(now)).toEqual(['past|Past', 'free|Available from 1:30 PM']);
    expect(now[1].startMs).toBe(Date.parse(at('13:30')));
    // A day already over is all past; no cooking equipment means no windows.
    expect(txt(openWindows(units, buildBusyMap([]), day, TZ, Date.parse(at('23:50')) + 3600000))).toEqual(['past|Past']);
    expect(openWindows(units.filter(u => u.resourceId === 'p1'), buildBusyMap([]), day, TZ, before)).toEqual([]);
  });
  it('nextReservationLines: "Starts in", "Entry opens" (early entry) and the day with the times; "Ends in" while it runs', () => {
    const b = { startUtc: at('15:00'), endUtc: at('18:00') };
    expect(nextReservationLines(b, fac, TZ, Date.parse(at('12:59')))).toEqual({ countdown: 'Starts in 2 h 1 min', entry: 'Entry opens 2:30 PM', when: 'Today, 3:00 PM – 6:00 PM', day: 'Today', time: '3:00 PM – 6:00 PM', length: '3 hours' });
    expect(nextReservationLines(b, fac, TZ, Date.parse(at('16:00'))).countdown).toBe('Ends in 2 h');
    // 9 Dec 2026: another year carries the year ("Kitchen, Thu, Mar 9" read as this March)
    const later = { startUtc: '2028-03-09T15:00:00Z', endUtc: '2028-03-09T17:00:00Z' };
    expect(nextReservationLines(later, fac, TZ, Date.parse(at('12:59'))).day).toBe('Thu, Mar 9, 2028');
    expect(nextReservationLines({ startUtc: '2026-12-24T15:00:00Z', endUtc: '2026-12-24T17:00:00Z' }, fac, TZ, Date.parse('2026-12-09T15:00:00Z')).day).toBe('Thu, Dec 24');
  });
  it('dayWord: one word per day state, the same on Home and the Calendar', () => {
    expect([dayWord({ ymd: 'x', text: '', state: 'free' }), dayWord({ ymd: 'x', text: '', state: 'part' }), dayWord({ ymd: 'x', text: '', state: 'busy' })]).toEqual(['Available', 'Some busy', 'Busy']);
  });
});
