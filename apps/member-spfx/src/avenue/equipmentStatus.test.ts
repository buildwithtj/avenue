// 1.17.17 Book "Your equipment": availability in words, on the device clock (Asia/Kolkata device, New York facility where it matters).
import { buildBusyMap, unitBusyRanges } from './availability';
import { addDays, zonedToUtc } from './calendar';
import type { ICalendarEntry } from './contracts';
import { busyRangeText, categoryFreeText, unitAtTime, unitDayText } from './ui-view';

const NY = 'America/New_York';
const IN = 'Asia/Kolkata';
const sp = (x: string): string => x.replace(/ /g, ' ');
const e = (id: string, unit: string, ymd: string, from: string, to: string, tz: string = NY, toYmd: string = ymd): ICalendarEntry =>
  ({ bookingId: id, resourceId: '', space: 'Kitchen', equipmentIds: [unit], memberName: 'M', startUtc: zonedToUtc(ymd, from, tz), endUtc: zonedToUtc(toYmd, to, tz) });
const day = (ymd: string, tz: string = NY): [string, string] => [zonedToUtc(ymd, '00:00', tz), zonedToUtc(addDays(ymd, 1), '00:00', tz)];

describe('equipment status in words', () => {
  it('no bookings: free all day, free at any time', () => {
    const busy = buildBusyMap([]);
    const [a, b] = day('2026-12-03');
    expect(unitDayText('s1', busy, a, b, NY)).toBe('Free all day');
    expect(unitAtTime('s1', zonedToUtc('2026-12-03', '10:00', NY), zonedToUtc('2026-12-03', '12:00', NY), busy, NY)).toEqual({ free: true, text: 'Free at your time' });
  });
  it('one busy range, then two, then three ("+1 more"); touching bookings merge', () => {
    const [a, b] = day('2026-12-03');
    expect(sp(unitDayText('s1', buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00')]), a, b, NY))).toBe('Busy 2:00 – 4:00 PM');
    const two = buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00'), e('y', 's1', '2026-12-03', '09:00', '11:00')]);
    expect(sp(unitDayText('s1', two, a, b, NY))).toBe('Busy 9:00 – 11:00 AM, 2:00 – 4:00 PM');
    const three = buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00'), e('y', 's1', '2026-12-03', '09:00', '11:00'), e('z', 's1', '2026-12-03', '19:00', '20:00')]);
    expect(sp(unitDayText('s1', three, a, b, NY))).toBe('Busy 9:00 – 11:00 AM, 2:00 – 4:00 PM +1 more');
    const touching = buildBusyMap([e('x', 's1', '2026-12-03', '10:00', '11:00'), e('y', 's1', '2026-12-03', '11:00', '13:00')]);
    expect(unitBusyRanges('s1', touching, a, b).length).toBe(1);
    expect(sp(unitDayText('s1', touching, a, b, NY))).toBe('Busy 10:00 AM – 1:00 PM');
  });
  it('overlap with the picked time says when it is free next (quiet gap included); no overlap is free', () => {
    const busy = buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00')], undefined, 30);
    const at = unitAtTime('s1', zonedToUtc('2026-12-03', '15:00', NY), zonedToUtc('2026-12-03', '17:00', NY), busy, NY);
    expect(at.free).toBe(false);
    expect(sp(at.text)).toBe('Busy at your time · free from 4:30 PM');
    expect(unitAtTime('s1', zonedToUtc('2026-12-03', '17:00', NY), zonedToUtc('2026-12-03', '18:00', NY), busy, NY).free).toBe(true);
    // back-to-back bookings chain: free only after the last one
    const chain = buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00'), e('y', 's1', '2026-12-03', '16:00', '18:00')]);
    expect(sp(unitAtTime('s1', zonedToUtc('2026-12-03', '15:00', NY), zonedToUtc('2026-12-03', '15:30', NY), chain, NY).text)).toBe('Busy at your time · free from 6:00 PM');
  });
  it('a range crossing midnight keeps its real end and start on each day', () => {
    const busy = buildBusyMap([e('n', 's1', '2026-12-02', '22:00', '02:00', NY, '2026-12-03')]);
    const [a2, b2] = day('2026-12-02');
    const [a3, b3] = day('2026-12-03');
    expect(sp(unitDayText('s1', busy, a2, b2, NY))).toBe('Busy from 10:00 PM');
    expect(sp(unitDayText('s1', busy, a3, b3, NY))).toBe('Busy until 2:00 AM');
    const at = unitAtTime('s1', zonedToUtc('2026-12-02', '23:00', NY), zonedToUtc('2026-12-02', '23:30', NY), busy, NY);
    expect(sp(at.text)).toBe('Busy at your time · free from 2:00 AM Thu');
    expect(busyRangeText({ startMs: Date.parse(a3) - 1, endMs: Date.parse(b3) + 1 }, a3, b3, NY)).toBe('all day');
  });
  it('device zone differs from the facility zone: the same booking reads on the device clock and day', () => {
    const busy = buildBusyMap([e('x', 's1', '2026-12-03', '14:00', '16:00')]); // 2-4 PM New York = 12:30-2:30 AM Dec 4 in India
    const [a, b] = day('2026-12-04', IN);
    expect(sp(unitDayText('s1', busy, a, b, IN))).toBe('Busy 12:30 – 2:30 AM');
    const [a3, b3] = day('2026-12-03', IN);
    expect(unitDayText('s1', busy, a3, b3, IN)).toBe('Free all day');
  });
  it('category count', () => {
    expect(categoryFreeText(2, 2, true)).toBe('2 of 2 free');
    expect(categoryFreeText(1, 3, false)).toBe('1 of 3 free all day');
  });
});
