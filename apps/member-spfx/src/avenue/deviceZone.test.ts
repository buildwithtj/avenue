// 1.17.14: booking times are shown and entered on the member's device clock (displayTimeZone); storage stays UTC.
// The test process runs as a device in America/New_York (config/jest.globalSetup.js); India is simulated by mocking the zone
// the browser reports (Intl.DateTimeFormat().resolvedOptions().timeZone), which is all displayTimeZone reads.
import type { IFacility, IResource } from './contracts';
import { addDays, displayTimeZone, localDay, localTime, sameClock, zonedToUtc, zoneOffsetLabel } from './calendar';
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

describe('device time zone (India)', () => {
  beforeEach(() => asDevice('Asia/Kolkata'));
  it('uses the device zone, not the facility zone', () => {
    expect(displayTimeZone(facility)).toBe('Asia/Kolkata');
    expect(zoneOffsetLabel(displayTimeZone(facility), '2026-12-01T08:00:00Z')).toBe('GMT+5:30');
  });
  it('a picked 1:30 PM is 1:30 PM IST, stored as 08:00 UTC, and reads back as 1:30 PM', () => {
    const utc: string = zonedToUtc('2026-12-01', '13:30', displayTimeZone(facility));
    expect(utc).toBe('2026-12-01T08:00:00.000Z');
    expect(localTime(utc, displayTimeZone(facility))).toBe('1:30 PM');
    expect(localTime(utc, facility.timeZone)).toBe('3:00 AM'); // the kitchen's clock, shown once in Review
  });
  it('refuses a start just before the device clock now, accepts one just after', () => {
    const now: number = Date.parse('2026-12-01T08:02:00Z'); // 1:32 PM IST
    expect(pick('2026-12-01T08:00:00Z', '2026-12-01T10:00:00Z', now)).toContain('The start time is in the past.'); // 1:30 PM IST
    expect(pick('2026-12-01T08:30:00Z', '2026-12-01T10:30:00Z', now)).not.toContain('The start time is in the past.'); // 2:00 PM IST
  });
  it('day boundary: 1:00 AM IST on Dec 2 is still Dec 1 in the kitchen; the day strip follows the device', () => {
    const now: Date = new Date('2026-12-01T19:30:00Z');
    expect(localDay(now, displayTimeZone(facility))).toBe('2026-12-02');
    expect(localDay(now, facility.timeZone)).toBe('2026-12-01');
    const tl = dayTimeline(units, buildBusyMap([]), '2026-12-02', displayTimeZone(facility));
    expect(tl.dayStartUtc).toBe('2026-12-01T18:30:00.000Z');
    expect(tl.totalMinutes).toBe(24 * 60);
  });
  it('plan hours keep the facility month: a booking on Dec 1 IST morning counts in November in the kitchen', () => {
    const r = { requestId: 'a', space: 'Kitchen' as const, startUtc: '2026-11-30T20:00:00Z', endUtc: '2026-11-30T22:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' as const };
    expect(localDay(r.startUtc, displayTimeZone(facility))).toBe('2026-12-01');
    expect(hoursThisMonth([r], facility.timeZone, new Date('2026-11-30T23:00:00Z'))).toBe(2);
  });
  it('the clocks differ, so Review shows the kitchen clock too', () => {
    expect(sameClock(displayTimeZone(facility), facility.timeZone, ['2026-12-01T08:00:00Z'])).toBe(false);
  });
});

describe('device time zone (US Eastern, same as the kitchen)', () => {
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
  it('same clock as the kitchen: no extra kitchen-clock line', () => {
    expect(sameClock(displayTimeZone(facility), facility.timeZone, ['2026-12-01T18:30:00Z'])).toBe(true);
  });
});
