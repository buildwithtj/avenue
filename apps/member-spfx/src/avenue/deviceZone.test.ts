// Client, 24 Dec 2026: "Should be EST time". Every time shown or entered is the facility's (displayTimeZone), whatever the device; storage
// stays UTC. The test process runs in America/New_York (config/jest.globalSetup.js); a device in India is simulated by mocking the zone
// the browser reports (Intl.DateTimeFormat().resolvedOptions().timeZone).
import type { IFacility, IResource } from './contracts';
import { addDays, displayTimeZone, localDay, localTime, sameClock, zonedToUtc, zoneLabel, zoneOffsetLabel } from './calendar';
import { buildBusyMap, dayTimeline, validateSelection } from './availability';
import { hoursThisMonth } from './booking';

const facility: IFacility = { facilityId: 'f', title: 'Flavors', timeZone: 'America/New_York' };
const asDevice = (zone: string): void => {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) { return { ...real.call(this), timeZone: zone }; });
};
afterEach(() => { jest.restoreAllMocks(); });

const units: IResource[] = [
  { resourceId: 's1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1, bookable: true },
  { resourceId: 'p1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 2, bookable: true },
  { resourceId: 'p2', title: 'Prep table 2', kind: 'Prep table', category: 'Prep table', sortOrder: 3, bookable: true }
];
const pick = (startUtc: string, endUtc: string, nowMs: number): string[] =>
  validateSelection({ mode: 'equipment', unitIds: ['s1'], prepTableCount: 2, startUtc, endUtc, units, busy: buildBusyMap([]), facility, nowMs }).problems;

describe('a device in India still works on the facility clock', () => {
  beforeEach(() => asDevice('Asia/Kolkata'));
  it('uses the facility zone, not the device zone, and names it EST or EDT', () => {
    expect(displayTimeZone(facility)).toBe('America/New_York');
    expect(zoneLabel('2026-12-24T12:00:00Z', displayTimeZone(facility))).toBe('EST');
    expect(zoneLabel('2026-07-01T12:00:00Z', displayTimeZone(facility))).toBe('EDT');
  });
  it('a picked 1:30 PM is 1:30 PM Eastern, stored as 18:30 UTC, and reads back as 1:30 PM', () => {
    const utc: string = zonedToUtc('2026-12-01', '13:30', displayTimeZone(facility));
    expect(utc).toBe('2026-12-01T18:30:00.000Z');
    expect(localTime(utc, displayTimeZone(facility))).toBe('1:30 PM');
  });
  it('refuses a start just before the kitchen clock now, accepts one just after', () => {
    const now: number = Date.parse('2026-12-01T18:32:00Z'); // 1:32 PM Eastern, already Dec 2 in India
    expect(pick('2026-12-01T18:30:00Z', '2026-12-01T20:30:00Z', now)).toContain('The start time is in the past.');
    expect(pick('2026-12-01T19:00:00Z', '2026-12-01T21:00:00Z', now)).not.toContain('The start time is in the past.');
  });
  it('day boundary: 1:00 AM IST on Dec 2 is still Dec 1, the kitchen day, and the day strip follows it', () => {
    const now: Date = new Date('2026-12-01T19:30:00Z');
    expect(localDay(now, displayTimeZone(facility))).toBe('2026-12-01');
    const tl = dayTimeline(units, buildBusyMap([]), '2026-12-01', displayTimeZone(facility));
    expect(tl.dayStartUtc).toBe('2026-12-01T05:00:00.000Z');
    expect(tl.totalMinutes).toBe(24 * 60);
  });
  it('plan hours keep the facility month', () => {
    const r = { requestId: 'a', space: 'Kitchen' as const, startUtc: '2026-11-30T20:00:00Z', endUtc: '2026-11-30T22:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' as const };
    expect(localDay(r.startUtc, displayTimeZone(facility))).toBe('2026-11-30');
    expect(hoursThisMonth([r], facility.timeZone, new Date('2026-11-30T23:00:00Z'))).toBe(2);
  });
});

describe('a device in US Eastern, same as the kitchen', () => {
  beforeEach(() => asDevice('America/New_York'));
  it('a picked 1:30 PM is 18:30 UTC in December and 17:30 UTC in July', () => {
    const tz: string = displayTimeZone(facility);
    expect(zonedToUtc('2026-12-01', '13:30', tz)).toBe('2026-12-01T18:30:00.000Z');
    expect(zonedToUtc('2026-07-01', '13:30', tz)).toBe('2026-07-01T17:30:00.000Z');
    expect(localTime('2026-12-01T18:30:00.000Z', tz)).toBe('1:30 PM');
    expect(zoneOffsetLabel(tz, '2026-12-01T18:30:00Z')).toBe('GMT-5');
    expect(zoneOffsetLabel(tz, '2026-07-01T17:30:00Z')).toBe('GMT-4');
  });
  it('the DST change day (Nov 1 2026) is 25 hours long and its times stay right', () => {
    const tl = dayTimeline(units, buildBusyMap([]), '2026-11-01', displayTimeZone(facility));
    expect(tl.totalMinutes).toBe(25 * 60);
    expect(zonedToUtc(addDays('2026-10-31', 1), '09:00', displayTimeZone(facility))).toBe('2026-11-01T14:00:00.000Z');
  });
  it('refuses a past start on the same clock', () => {
    const now: number = Date.parse('2026-12-01T18:32:00Z'); // 1:32 PM ET
    expect(pick('2026-12-01T18:30:00Z', '2026-12-01T20:30:00Z', now)).toContain('The start time is in the past.');
    expect(pick('2026-12-01T19:00:00Z', '2026-12-01T21:00:00Z', now)).not.toContain('The start time is in the past.');
  });
  it('the display clock is the kitchen clock', () => {
    expect(sameClock(displayTimeZone(facility), facility.timeZone, ['2026-12-01T18:30:00Z'])).toBe(true);
  });
});
