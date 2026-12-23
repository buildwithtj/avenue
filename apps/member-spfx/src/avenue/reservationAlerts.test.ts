import type { IFacility, IMyCheckIn, IMyRequest } from './contracts';
import { reservationAlerts, type AlertKind } from './reservationAlerts';

const TZ = 'America/New_York';
const F: IFacility = { facilityId: 'f', title: 'F', timeZone: TZ, cleanupMinutes: 30, checkoutAlertMinutes: 30 };
// Reservation 3:00 to 5:00 PM Eastern (EDT, UTC-4) on Wed 14 Oct 2026.
const START = Date.parse('2026-10-14T19:00:00Z');
const END = Date.parse('2026-10-14T21:00:00Z');
const res = (over: Partial<IMyRequest> = {}): IMyRequest => ({ requestId: 'r1', space: 'Kitchen', startUtc: new Date(START).toISOString(), endUtc: new Date(END).toISOString(), cancelSent: false, cancelRequested: false, status: 'Approved', ...over } as IMyRequest);
const m = (n: number): number => n * 60000;
const kinds = (now: number, r: IMyRequest[] = [res()], ci: IMyCheckIn[] | 'unread' = []): AlertKind[] => reservationAlerts(r, ci === 'unread' ? undefined : ci, F, TZ, now).map(a => a.kind);
const entry: IMyCheckIn = { submissionId: 's', bookingId: 'r1', kind: 'Entry' };

describe('reminder24h', () => {
  it('shows from 24 h before when the start is tomorrow, not before', () => {
    expect(kinds(START - m(24 * 60 + 1))).toEqual([]);
    expect(kinds(START - m(24 * 60) + m(1))).toEqual(['reminder24h']); // Tue 3:01 PM
    expect(kinds(START - m(23 * 60))).toEqual(['reminder24h']);
  });
  it('is gone once the start is no longer tomorrow (today)', () => {
    expect(kinds(Date.parse('2026-10-14T04:30:00Z'))).toEqual([]); // 12:30 AM Wed, start is today
  });
  it('wording and buttons are the client e-mail', () => {
    const a = reservationAlerts([res()], [], F, TZ, START - m(24 * 60) + m(5))[0];
    expect(a.title).toBe('Upcoming Reservation Reminder');
    expect(a.paragraphs[0]).toBe('Your upcoming reservation is scheduled for tomorrow.');
    expect(a.paragraphs[1]).toBe('Wednesday, October 14, 3:00 PM – 5:00 PM');
    expect(a.actions.map(x => x.label)).toEqual(['View My Reservation', 'Purchase Additional Storage']);
  });
});

describe('endingSoon', () => {
  it('shows from 30 minutes before the end until the end', () => {
    expect(kinds(END - m(31))).toEqual([]);
    expect(kinds(END - m(30))).toEqual(['endingSoon']);
    expect(kinds(END - m(1))).toEqual(['endingSoon']);
    expect(kinds(END)).toEqual(['cleanup']);
  });
  it('counts down so the sentence stays true; button is Request an Extension', () => {
    const a30 = reservationAlerts([res()], [], F, TZ, END - m(30))[0];
    expect(a30.paragraphs[0]).toBe('Your reserved production time ends in 30 minutes. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue.');
    expect(reservationAlerts([res()], [], F, TZ, END - m(1))[0].paragraphs[0]).toContain('ends in 1 minute.');
    expect(a30.actions).toEqual([{ action: 'extend', label: 'Request an Extension' }]);
  });
  it('needs a lead time above 5 minutes (as the flow)', () => {
    expect(reservationAlerts([res()], [], { ...F, checkoutAlertMinutes: 5 }, TZ, END - m(3))).toEqual([]);
  });
});

describe('cleanup and access ending', () => {
  it('cleanup runs from the end to the exit; access ending is the last 5 minutes', () => {
    expect(kinds(END + m(10))).toEqual(['cleanup']);
    expect(kinds(END + m(25))).toEqual(['cleanup', 'accessEnding']);
    expect(kinds(END + m(30))).toEqual([]);
  });
  it('audit 8 Dec 2026: a refused or failed Check-Out keeps the cleanup alert; a recorded one stops it', () => {
    expect(kinds(END + m(10), [res()], [{ ...entry, outcome: 'Recorded' }, { ...entry, submissionId: 'x', kind: 'Exit', outcome: 'Not recorded: no approved reservation' }])).toEqual(['cleanup']);
    expect(kinds(END + m(10), [res()], [{ ...entry, outcome: 'Recorded' }, { ...entry, submissionId: 'x', kind: 'Exit', outcome: 'Uploading' }])).toEqual(['cleanup']);
    expect(kinds(END + m(10), [res()], [{ ...entry, outcome: 'Recorded' }, { ...entry, submissionId: 'x', kind: 'Exit', outcome: 'Recorded' }])).toEqual([]);
  });
  it('cleanup wording keeps the fine and the Trash Room, no keypad code, button Complete My Checkout', () => {
    const a = reservationAlerts([res()], [], F, TZ, END + m(5))[0];
    const text: string = a.paragraphs.join(' ');
    expect(a.title).toBe('Cleanup & Required Checkout');
    expect(text).toContain('Your complimentary 30-minute cleanup period has begun.');
    expect(text).toContain('$250 fine');
    expect(text).not.toMatch(/access code|keypad|\d{4,}/i);
    expect(a.actions).toEqual([{ action: 'checkout', label: 'Complete My Checkout' }]);
    const d = reservationAlerts([res()], [], F, TZ, END + m(26)).filter(x => x.kind === 'accessEnding')[0];
    expect(d.paragraphs).toEqual(['Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member.']);
    expect(d.actions).toEqual([]);
  });
  it('no cleanup setting: no cleanup or access alerts', () => {
    expect(reservationAlerts([res()], [], { ...F, cleanupMinutes: undefined }, TZ, END + m(5))).toEqual([]);
  });
});

describe('checkIn', () => {
  it('shows from the start for 50 minutes while no Entry check-in exists', () => {
    expect(kinds(START - m(1), [res()], [])).toEqual([]);
    expect(kinds(START + m(1))).toEqual(['checkIn']);
    expect(kinds(START + m(50))).toEqual(['checkIn']);
    expect(kinds(START + m(51))).toEqual([]);
  });
  it('stops once an Entry check-in exists; a Wellness or Exit one does not stop it; an unread list shows nothing', () => {
    expect(kinds(START + m(5), [res()], [entry])).toEqual([]);
    expect(kinds(START + m(5), [res()], [{ ...entry, kind: 'Wellness' }, { ...entry, kind: 'Exit' }])).toEqual(['checkIn']);
    expect(kinds(START + m(5), [res()], 'unread')).toEqual([]);
  });
  it('wording and button', () => {
    const a = reservationAlerts([res()], [], F, TZ, START + m(5))[0];
    expect(a.paragraphs[0]).toBe('Your reservation started at 3:00 PM. Please complete your Check-In through Avenue.');
    expect(a.actions).toEqual([{ action: 'checkin', label: 'Complete My Check-In' }]);
  });
});

describe('who and what', () => {
  it('only Approved reservations alert', () => {
    for (const status of ['Pending', 'Declined', 'Cancelled', 'No-show credited', undefined] as IMyRequest['status'][]) {
      expect(kinds(END - m(10), [res({ status })])).toEqual([]);
    }
  });
  it('each alert is keyed by reservation, so two reservations never share one', () => {
    const r2 = res({ requestId: 'r2' });
    const keys = reservationAlerts([res(), r2], [], F, TZ, END - m(10)).map(a => a.key);
    expect(keys).toEqual(['endingSoon|r1', 'endingSoon|r2']);
  });
  it('never says booking', () => {
    const all = [START - m(24 * 60) + m(5), START + m(5), END - m(10), END + m(5), END + m(26)]
      .map(now => reservationAlerts([res()], [], F, TZ, now)).reduce((a, b) => a.concat(b), []);
    expect(all.length).toBeGreaterThan(4);
    for (const a of all) { expect(`${a.title} ${a.paragraphs.join(' ')} ${a.actions.map(x => x.label).join(' ')}`).not.toMatch(/book/i); }
  });
});
