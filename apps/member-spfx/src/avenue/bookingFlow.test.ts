import {
  LAST_RESERVABLE_DAY, STORAGE_ANSWERS, addOnLines, addOnStorageInput, addOnsMessage, addOnsTotalUsd, additionalHoursText, allowanceBarText, allowanceFill, hoursFigures, NO_ANSWER_YET, SENT_LINES,
  equipmentAvailability, hasAddOns, hoursText, kitchenChargeUsd, memberAllowance, monthStart, orderTotalUsd, reservableDay,
  ownOverlap, ownOverlapText, sentOutcome, stepProblems, stepsFor, wantsStorage
} from './bookingFlow';
import { STORAGE_NOTICE, ADD_ONS_STORAGE_NOTICE } from './copy';
import type { ICalendarEntry, IMyRequest, IResource } from './contracts';

const RES: IResource[] = [{ resourceId: 'oven', title: 'Oven', kind: 'Equipment' }, { resourceId: 'mixer', title: 'Mixer', kind: 'Equipment' }];
const NOW = Date.parse('2026-11-14T15:00:00Z');
const CTX = { equipmentIds: ['oven', 'mixer'], totalSeats: 20, nowMs: NOW };
const entry = (id: string, s: string, e: string, eq: string[], space: ICalendarEntry['space'] = 'Kitchen'): ICalendarEntry =>
  ({ bookingId: id, resourceId: '', space, equipmentIds: eq, memberName: 'M ' + id, startUtc: s, endUtc: e });

describe('equipmentAvailability', () => {
  const entries = [entry('a', '2026-11-15T14:00:00Z', '2026-11-15T16:00:00Z', ['oven']), entry('w', '2026-11-16T14:00:00Z', '2026-11-16T16:00:00Z', [], 'Whole facility')];
  it('marks only the equipment that is booked at that time', () => {
    const r = equipmentAvailability(RES, entries, '2026-11-15T15:00:00Z', '2026-11-15T17:00:00Z');
    expect(r.find(x => x.resourceId === 'oven')!.busyWith.map(e => e.bookingId)).toEqual(['a']);
    expect(r.find(x => x.resourceId === 'mixer')!.busyWith).toEqual([]);
  });
  it('a whole-facility booking makes everything busy', () => {
    const r = equipmentAvailability(RES, entries, '2026-11-16T15:00:00Z', '2026-11-16T15:30:00Z');
    expect(r.every(x => x.busyWith.length === 1)).toBe(true);
  });
  it('touching ends do not overlap', () => {
    const r = equipmentAvailability(RES, entries, '2026-11-15T16:00:00Z', '2026-11-15T17:00:00Z');
    expect(r.every(x => x.busyWith.length === 0)).toBe(true);
  });
  it('an invalid or empty range reports nothing busy', () => {
    expect(equipmentAvailability(RES, entries, 'nope', '2026-11-15T17:00:00Z').every(x => x.busyWith.length === 0)).toBe(true);
    expect(equipmentAvailability(RES, entries, '2026-11-15T17:00:00Z', '2026-11-15T16:00:00Z').every(x => x.busyWith.length === 0)).toBe(true);
    expect(equipmentAvailability(RES, [], '2026-11-15T15:00:00Z', '2026-11-15T17:00:00Z').every(x => x.busyWith.length === 0)).toBe(true);
  });
});

describe('steps', () => {
  const ok = { startUtc: '2026-11-15T14:00:00Z', endUtc: '2026-11-15T16:00:00Z' };
  it('kitchen has an equipment step; dining and private events do not', () => {
    expect(stepsFor('Kitchen')).toEqual(['details', 'equipment', 'review']);
    expect(stepsFor('Dining')).toEqual(['details', 'review']);
    expect(stepsFor('Whole facility')).toEqual(['details', 'review']);
  });
  it('details step checks time only (and people for dining)', () => {
    expect(stepProblems('details', { space: 'Kitchen', equipmentIds: [], ...ok }, CTX)).toEqual([]);
    expect(stepProblems('details', { space: 'Kitchen', equipmentIds: [], startUtc: '2026-11-14T10:00:00Z', endUtc: '2026-11-14T12:00:00Z' }, CTX).join(' ')).toMatch(/past/);
    expect(stepProblems('details', { space: 'Kitchen', equipmentIds: [], startUtc: ok.endUtc, endUtc: ok.startUtc }, CTX).join(' ')).toMatch(/after the start/);
    expect(stepProblems('details', { space: 'Dining', equipmentIds: [], ...ok }, CTX).join(' ')).toMatch(/people/);
    expect(stepProblems('details', { space: 'Dining', equipmentIds: [], peopleCount: 21, ...ok }, CTX).join(' ')).toMatch(/seats 20/);
    expect(stepProblems('details', { space: 'Dining', equipmentIds: [], peopleCount: 12, ...ok }, CTX)).toEqual([]);
  });
  it('equipment step requires at least one valid item for the kitchen', () => {
    expect(stepProblems('equipment', { space: 'Kitchen', equipmentIds: [], ...ok }, CTX).join(' ')).toMatch(/equipment/);
    expect(stepProblems('equipment', { space: 'Kitchen', equipmentIds: ['ghost'], ...ok }, CTX).join(' ')).toMatch(/not available/);
    expect(stepProblems('equipment', { space: 'Kitchen', equipmentIds: ['oven'], ...ok }, CTX)).toEqual([]);
  });
  it('review step runs every rule', () => {
    expect(stepProblems('review', { space: 'Kitchen', equipmentIds: ['oven'], ...ok }, CTX)).toEqual([]);
    expect(stepProblems('review', { space: 'Whole facility', equipmentIds: ['oven'], ...ok }, CTX).join(' ')).toMatch(/no equipment/);
    expect(stepProblems('review', { space: 'Kitchen', equipmentIds: ['oven'] }, CTX).length).toBeGreaterThan(0);
  });
});

describe('sentOutcome', () => {
  const req = (status: IMyRequest['status'], note?: string): IMyRequest => ({ requestId: 'r', space: 'Kitchen', startUtc: 's', endUtc: 'e', cancelSent: false, cancelRequested: false, status, note });
  it('says "checking" until the flow answers', () => {
    expect(sentOutcome(undefined).state).toBe('checking');
    expect(sentOutcome(req(undefined)).final).toBe(false);
  });
  it('reports the flow\'s real result and note', () => {
    expect(sentOutcome(req('Approved'))).toMatchObject({ state: 'approved', final: true });
    const w = sentOutcome(req('Pending', 'Sample conflict'));
    expect(w).toMatchObject({ state: 'waiting', final: true });
    expect(w.detail).toBe('Sample conflict');
    const d = sentOutcome(req('Declined', 'Refused automatically: a required document has expired. The Flavors owner can override.'));
    expect(d.state).toBe('declined');
    expect(d.detail).toMatch(/document has expired/);
    expect(sentOutcome(req('Declined')).detail).toBe('No reason was given.');
  });
});

describe('Part 2 (5 Dec 2026): date range', () => {
  it('members can reserve from today through 12/31/2027', () => {
    expect(LAST_RESERVABLE_DAY).toBe('2027-12-31');
    expect(reservableDay('2026-12-06', '2026-12-06')).toBe(true);
    expect(reservableDay('2026-12-05', '2026-12-06')).toBe(false);
    expect(reservableDay('2027-12-31', '2026-12-06')).toBe(true);
    expect(reservableDay('2028-01-01', '2026-12-06')).toBe(false);
  });
  it('month arrows go to the first of the month, never before today or after the last day', () => {
    expect(monthStart('2026-12-20', 1, '2026-12-06')).toBe('2027-01-01');
    expect(monthStart('2027-01-15', -1, '2026-12-06')).toBe('2026-12-06');
    expect(monthStart('2027-12-10', 1, '2026-12-06')).toBe('2027-12-31');
    expect(monthStart('2027-02-28', 12, '2026-12-06')).toBe('2027-12-31');
  });
});

describe('Part 2: steps and the storage question', () => {
  it('Add-Ons for Cook Station, Private Event and Client Tasting; the inspection skips it (no step indicator: developer, 8 Dec 2026)', () => {
    expect(['cook-station', 'private-event', 'client-tasting'].every(k => hasAddOns(k as never))).toBe(true);
    expect(hasAddOns('inspection')).toBe(false);
  });
  it('the four options verbatim; any Yes wants storage', () => {
    expect(STORAGE_ANSWERS.map(a => a.label)).toEqual(['No additional storage required.', 'Yes, before my reservation.', 'Yes, beyond my complimentary overnight period.', 'Yes, before and after my reservation.']);
    expect(STORAGE_ANSWERS.map(a => wantsStorage(a.value))).toEqual([false, true, true, true]);
    expect(wantsStorage(undefined)).toBe(false);
  });
  it('the Storage Notice keeps the client\'s three headings and wording', () => {
    expect(STORAGE_NOTICE.map(b => b.heading)).toEqual(['Complimentary Storage', 'Advance & Extended Storage', 'Unauthorized Storage']);
    expect(STORAGE_NOTICE[0].bullets).toEqual(['One (1) full Member Refrigerator during its scheduled reservation.', 'One (1) full Member Refrigerator for a single overnight storage period immediately following its reservation.']);
    expect(STORAGE_NOTICE[2].lines[0]).toBe('Unoccupied storage space does not authorize complimentary use outside your designated reservation and overnight storage periods.');
    expect(ADD_ONS_STORAGE_NOTICE.lines[0]).toBe('Items may not be delivered, dropped off or stored outside authorized reservation or storage periods without an active paid storage allocation.');
  });
});

describe('Part 2: paid add-ons', () => {
  const picks = [
    { rateId: 'full-refrigerator:1-shelf', period: 'Monthly' as const, quantity: 1 },
    { rateId: 'single-dry-storage-cage:1-shelf', period: 'Monthly' as const, quantity: 1 }
  ];
  it('lines, subtotals and total match the mock-up ($200 + $135 = $335)', () => {
    const l = addOnLines(picks);
    expect(l.map(x => [x.label, x.period, x.quantity, x.unitUsd, x.subtotalUsd])).toEqual([
      ['Full Refrigerator: 1 Shelf', 'Monthly', 1, 200, 200], ['Single Dry Storage Cage: 1 Shelf', 'Monthly', 1, 135, 135]]);
    expect(addOnsTotalUsd(l)).toBe(335);
  });
  it('quantity multiplies; unknown ids and zero quantities are left out', () => {
    const l = addOnLines([{ rateId: 'full-freezer:full-unit', period: 'Weekly', quantity: 2 }, { rateId: 'nope', period: 'Daily', quantity: 1 }, { rateId: 'full-freezer:1-door', period: 'Daily', quantity: 0 }]);
    expect(l.map(x => x.subtotalUsd)).toEqual([350]);
  });
  it('each add-on becomes a storage request carrying the reservation id, period and portion', () => {
    const [l] = addOnLines(picks);
    expect(addOnStorageInput(l, 'fac1', 'req-abc')).toEqual({
      facilityId: 'fac1', item: 'Full Refrigerator', quantity: 1, rentalPeriod: 'Monthly', portion: '1 Shelf', reservationRequestId: 'req-abc',
      notes: 'Paid add-on for reservation req-abc: Full Refrigerator: 1 Shelf, Monthly, 1 × $200.00 = $200.00.'
    });
    expect(addOnsMessage('req-abc', addOnLines(picks)).body).toContain('Total: $335.00');
  });
});

describe('Part 2: Member Hours Allowance', () => {
  it('the mock-up figures: 20 allowance, 12 used, 3 this reservation, 5 remaining, $0 kitchen charge', () => {
    const a = memberAllowance(20, 12, 3);
    expect(a).toEqual({ allowance: 20, used: 12, thisReservation: 3, allocated: 15, remaining: 5, additional: 0 });
    expect(allowanceBarText(a)).toBe('12 of 20 h used');
    expect(allowanceFill(a)).toBe(0.75);
    expect(kitchenChargeUsd(a, 25)).toBe(0);
    expect(orderTotalUsd(kitchenChargeUsd(a, 25), addOnLines([{ rateId: 'full-refrigerator:1-shelf', period: 'Monthly', quantity: 1 }]))).toBe(200);
  });
  it('over the allowance: only this reservation\'s Additional Hours, on the monthly invoice', () => {
    const a = memberAllowance(10, 9, 2);
    expect([a.remaining, a.additional]).toEqual([0, 1]);
    expect(allowanceBarText(a)).toBe('9 of 10 h used');
    expect(allowanceFill(a)).toBe(1);
    expect(kitchenChargeUsd(a, 25)).toBe(25);
    expect(additionalHoursText(a, 25)).toBe('1 hour × $25.00 = $25.00 (estimate)');
    expect(kitchenChargeUsd(a, undefined)).toBeUndefined();
    expect(additionalHoursText(a, undefined)).toBe('1 hour (estimate)');
    // Already over before: the earlier overage is not charged again.
    expect(memberAllowance(10, 12, 2).additional).toBe(2);
  });
  it('hours read as words', () => {
    expect([hoursText(1), hoursText(2.5), hoursText(0)]).toEqual(['1 hour', '2.5 hours', '0 hours']);
  });
});

describe('ownOverlap ([PROPOSED], developer 8 Dec 2026)', () => {
  const r = (startUtc: string, endUtc: string, status?: string): IMyRequest => ({ requestId: 'x', space: 'Kitchen', startUtc, endUtc, cancelSent: false, cancelRequested: false, status: status as never });
  it('finds an own Pending, Approved or unanswered reservation that overlaps, in any space', () => {
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', 'Pending')], '2026-12-10T15:00:00Z', '2026-12-10T17:00:00Z')).toBeDefined();
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', 'Approved')], '2026-12-10T13:00:00Z', '2026-12-10T18:00:00Z')).toBeDefined();
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z')], '2026-12-10T15:00:00Z', '2026-12-10T15:30:00Z')).toBeDefined();
  });
  it('ignores touching times, Declined, Cancelled and No-show credited, and an invalid range', () => {
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', 'Approved')], '2026-12-10T16:00:00Z', '2026-12-10T17:00:00Z')).toBeUndefined();
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', 'Approved')], '2026-12-10T12:00:00Z', '2026-12-10T14:00:00Z')).toBeUndefined();
    ['Declined', 'Cancelled', 'No-show credited'].forEach(st => expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', st)], '2026-12-10T15:00:00Z', '2026-12-10T17:00:00Z')).toBeUndefined());
    expect(ownOverlap([r('2026-12-10T14:00:00Z', '2026-12-10T16:00:00Z', 'Approved')], '2026-12-10T17:00:00Z', '2026-12-10T15:00:00Z')).toBeUndefined();
  });
  it('the line names the reservation, its time and status, and says "reservation"', () => {
    const t: string = ownOverlapText({ ...r('a', 'b', 'Pending'), reservationType: 'Cook Station' }, 'Wed, Dec 10, 9:00 AM - 11:00 AM');
    expect(t).toBe('You already have a reservation at this time: Cook Station, Wed, Dec 10, 9:00 AM - 11:00 AM, Waiting. Pick another time.');
    expect(t).not.toMatch(/booking/i);
  });
});

describe('9 Dec 2026 fixes', () => {
  it('the used figure is Home\'s (one decimal, "19.5 of 10 h used"); over the allowance nothing reads below 0', () => {
    const a = memberAllowance(10, 19.5, 2);
    expect(allowanceBarText(a)).toBe('19.5 of 10 h used');
    expect(hoursFigures(a).map(f => f[1])).toEqual([10, 0, 2, 0]);
    expect(allowanceBarText(a)).not.toMatch(/allocated|21\.5/);
  });
  it('24 Dec 2026: Pending carries no filler detail; the client\'s four lines; the give-up line does not repeat them', () => {
    expect(sentOutcome({ requestId: 'r', space: 'Kitchen', startUtc: '', endUtc: '', status: 'Pending' } as never).detail).toBe('');
    expect(SENT_LINES).toContain('Status Updates can be found in My Reservations');
    expect(NO_ANSWER_YET).toBe('Flavors Culinary Hub | Hyattsville has not answered yet.');
  });
});
