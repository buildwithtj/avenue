import { checkAction, checkedState, checkWaitText, currentReservation } from './checklist';
import type { IFacility, IMyCheckIn, IMyRequest } from './contracts';

const fac: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York', earlyEntryMinutes: 30, cleanupMinutes: 30 } as IFacility;
const H = 3600e3;
const NOW = Date.parse('2026-11-14T15:00:00Z');   // 10:00 in New York
const bk = (id: string, startH: number, endH: number, status: IMyRequest['status'] = 'Approved'): IMyRequest =>
  ({ requestId: id, space: 'Kitchen', startUtc: new Date(NOW + startH * H).toISOString(), endUtc: new Date(NOW + endH * H).toISOString(), cancelSent: false, cancelRequested: false, status });
const ci = (bookingId: string, kind: 'Entry' | 'Exit', outcome: string = 'Recorded.'): IMyCheckIn => ({ submissionId: bookingId + kind, bookingId, kind, outcome });

describe('checkAction: the one rule for every Check-In / Check-Out action', () => {
  it('checkin: today (any time before or after its start), approved, no Entry yet', () => {
    expect(checkAction(bk('a', 0.25, 3), [], fac, NOW)).toBe('checkin');     // starts in 15 minutes
    expect(checkAction(bk('a', 2.5, 5), [], fac, NOW)).toBe('checkin');      // starts in 2.5 hours (developer, 9 Dec 2026)
    expect(checkAction(bk('a', -1, 2), [], fac, NOW)).toBe('checkin');       // running
  });
  it('checkout: the Entry is sent, the Exit is not', () => {
    expect(checkAction(bk('a', -1, 2), [ci('a', 'Entry')], fac, NOW)).toBe('checkout');
  });
  it('done: both are sent', () => {
    expect(checkAction(bk('a', -1, 2), [ci('a', 'Entry'), ci('a', 'Exit')], fac, NOW)).toBe('done');
  });
  it('none: not approved, a future day, or the check-ins could not be read', () => {
    expect(checkAction(bk('a', -1, 2, 'Pending'), [], fac, NOW)).toBe('none');
    expect(checkAction(bk('a', 2, 4, 'Pending'), [], fac, NOW)).toBe('none');
    expect(checkAction(bk('a', 2, 4, 'Declined'), [], fac, NOW)).toBe('none');
    expect(checkAction(bk('a', 25, 27), [], fac, NOW)).toBe('none');
    expect(checkAction(bk('a', 14.5, 15), [], fac, NOW)).toBe('none');       // 12:30 AM tomorrow
    expect(checkAction(bk('a', -1, 2), undefined, fac, NOW)).toBe('none');   // fail closed
    expect(checkAction(bk('a', -4, -2), [], fac, NOW)).toBe('none');         // ended with no Check-In (developer, 9 Dec 2026)
    expect(checkAction(bk('a', -4, -2), [ci('a', 'Entry')], fac, NOW)).toBe('checkout');   // ended, Check-Out still to do
  });
  it('a refused (not recorded) Entry does not count as sent: Check-In is offered again', () => {
    expect(checkAction(bk('a', -1, 2), [ci('a', 'Entry', 'Not recorded: booking not approved.')], fac, NOW)).toBe('checkin');
  });
  it('matches by reservation id: another reservation\'s check-ins change nothing', () => {
    expect(checkAction(bk('a', -1, 2), [ci('b', 'Entry'), ci('b', 'Exit')], fac, NOW)).toBe('checkin');
    expect(checkedState([ci('b', 'Entry')], 'a')).toEqual({ entry: false, exit: false });
    expect(checkedState([ci('a', 'Entry')], 'a')).toEqual({ entry: true, exit: false });
    expect(checkedState(undefined, 'a')).toEqual({ entry: false, exit: false });
  });
  it('an overnight reservation (11 PM to 1 AM) keeps its state past midnight', () => {
    const night: IMyRequest = { requestId: 'n', space: 'Kitchen', startUtc: '2026-11-15T04:00:00Z', endUtc: '2026-11-15T06:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' };
    const at = (iso: string): number => Date.parse(iso);
    expect(checkAction(night, [], fac, at('2026-11-15T04:10:00Z'))).toBe('checkin');                  // 11:10 PM
    expect(checkAction(night, [ci('n', 'Entry')], fac, at('2026-11-15T05:30:00Z'))).toBe('checkout');   // 12:30 AM, the next calendar day
    expect(checkAction(night, [ci('n', 'Entry')], fac, at('2026-11-15T06:10:00Z'))).toBe('checkout');   // in the clean-up window
    expect(checkAction(night, [ci('n', 'Entry'), ci('n', 'Exit')], fac, at('2026-11-15T05:30:00Z'))).toBe('done');
  });
  it('only the earliest of today not yet checked out has an action; the next one follows its Check-Out (developer, 9 Dec 2026)', () => {
    const all: IMyRequest[] = [bk('later', 5, 7), bk('first', 2.5, 4), bk('tomorrow', 26, 28), bk('pending', 1, 2, 'Pending')];
    expect(currentReservation(all, [], fac, NOW)!.requestId).toBe('first');
    expect(checkAction(all[1], [], fac, NOW, all)).toBe('checkin');
    expect(checkAction(all[0], [], fac, NOW, all)).toBe('none');
    expect(checkAction(all[3], [], fac, NOW, all)).toBe('none');
    const inFirst = [ci('first', 'Entry')];
    expect(checkAction(all[1], inFirst, fac, NOW, all)).toBe('checkout');   // Check-In sent before the start: Check-Out next
    expect(checkAction(all[0], inFirst, fac, NOW, all)).toBe('none');
    const outFirst = [ci('first', 'Entry'), ci('first', 'Exit')];
    expect(checkAction(all[1], outFirst, fac, NOW, all)).toBe('done');
    expect(checkAction(all[0], outFirst, fac, NOW, all)).toBe('checkin');
    expect(currentReservation(all, outFirst, fac, NOW)!.requestId).toBe('later');
    expect(checkAction(all[2], outFirst, fac, NOW, all)).toBe('none');      // tomorrow never
    const allDone = outFirst.concat([ci('later', 'Entry'), ci('later', 'Exit')]);
    expect(currentReservation(all, allDone, fac, NOW)).toBeUndefined();
  });
  it('an ended one with no Check-In does not hold up the next one', () => {
    const all: IMyRequest[] = [bk('missed', -4, -2), bk('next', 2, 4)];
    expect(checkAction(all[1], [], fac, NOW, all)).toBe('checkin');
  });
});

describe('checkWaitText: the Check-In page lines come from the same rule (developer, 10 Dec 2026)', () => {
  const all: IMyRequest[] = [bk('later', 5, 7), bk('first', 2.5, 4)];
  it('a later reservation while an earlier one is not finished names the earlier one\'s time', () => {
    expect(checkWaitText(all[0], 'Entry', [], fac, NOW, all)).toMatch(/^Finish your 12:30\sPM – 2:00\sPM reservation first: Check-In opens here once its Check-Out is sent\.$/);
    expect(checkWaitText(all[0], 'Entry', [ci('first', 'Entry')], fac, NOW, all)).toMatch(/^Finish your 12:30/);
    expect(checkWaitText(all[0], 'Entry', [ci('first', 'Entry'), ci('first', 'Exit')], fac, NOW, all)).toBeUndefined();
  });
  it('Check-Out before this reservation\'s Check-In is sent', () => {
    expect(checkWaitText(all[1], 'Exit', [], fac, NOW, all)).toBe('Check-Out opens once this reservation\'s Check-In is sent.');
    expect(checkWaitText(all[1], 'Exit', [ci('first', 'Entry')], fac, NOW, all)).toBeUndefined();
  });
  it('no reservation to check in to: none today, a future day only, or nothing picked', () => {
    const text = 'You have no reservation to check in to right now. Check-In opens on the day of your reservation.';
    const tomorrow: IMyRequest[] = [bk('t', 26, 28)];
    expect(checkWaitText(tomorrow[0], 'Entry', [], fac, NOW, tomorrow)).toBe(text);
    expect(checkWaitText(undefined, 'Entry', [], fac, NOW, all)).toBe(text);
    expect(checkWaitText(bk('p', 1, 2, 'Pending'), 'Entry', [], fac, NOW, [bk('p', 1, 2, 'Pending')])).toBe(text);
  });
  it('open forms and sent checklists have no line', () => {
    expect(checkWaitText(all[1], 'Entry', [], fac, NOW, all)).toBeUndefined();
    expect(checkWaitText(all[1], 'Entry', [ci('first', 'Entry')], fac, NOW, all)).toBeUndefined();
  });
});
