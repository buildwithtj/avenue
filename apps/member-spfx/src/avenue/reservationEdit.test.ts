// Client comment, 24 Dec 2026: "They should be able to edit a booking, add hours, storage, etc if they are in their My Reservation tab".
import { addDays, localDay, zonedToUtc } from './calendar';
import type { ICalendarEntry, IFacility, IMyRequest, IMySupportMessage, IResource } from './contracts';
import { changeStatus, editForm, extensionLine, planEdit, type IEditContext, type IEditForm } from './reservationEdit';

const TZ = 'America/New_York';
const facility: IFacility = { facilityId: 'f', title: 'F', timeZone: TZ, minPrepTables: 1 };
const resources: IResource[] = [
  { resourceId: 'stove-1', title: 'Stove #1', kind: 'Equipment', category: 'Stove', sortOrder: 1 },
  { resourceId: 'oven-1', title: 'Oven #1', kind: 'Equipment', category: 'Oven', sortOrder: 2 },
  { resourceId: 'prep-1', title: 'Prep table 1', kind: 'Prep table', category: 'Prep table', sortOrder: 3 },
  { resourceId: 'prep-2', title: 'Prep table 2', kind: 'Prep table', category: 'Prep table', sortOrder: 4 }
];
const now: number = Date.parse('2026-12-24T15:00:00Z');
const day: string = addDays(localDay(new Date(now), TZ), 5);
const at = (hhmm: string, d: string = day): string => zonedToUtc(d, hhmm, TZ);
const r: IMyRequest = { requestId: 'req-1', space: 'Kitchen', equipmentIds: ['stove-1', 'prep-1'], startUtc: at('09:00'), endUtc: at('11:00'), cancelSent: false, cancelRequested: false, status: 'Approved' };
const other = (from: string, to: string, ids: string[]): ICalendarEntry => ({ bookingId: 'x', resourceId: '', equipmentIds: ids, memberName: 'Other Co', space: 'Kitchen', startUtc: at(from), endUtc: at(to) });
const ctx = (p: Partial<IEditContext> = {}): IEditContext => ({ r, all: [r], facility, tz: TZ, resources, nowMs: now, entries: [], changeWaiting: false, ...p });
const form = (p: Partial<IEditForm> = {}): IEditForm => ({ ...editForm(r, resources, TZ), ...p });

describe('Edit Reservation: one route per kind of change', () => {
  it('starts from the reservation as it stands; unchanged is not sent', () => {
    expect(editForm(r, resources, TZ)).toMatchObject({ day, start: '09:00', end: '11:00', picks: ['stove-1'], tables: 1, rateId: '' });
    expect(planEdit(ctx(), form()).problems).toEqual(['Change something to send a request.']);
  });
  it('more time is the extension request only', () => {
    const p = planEdit(ctx(), form({ end: '12:00' }));
    expect(p.problems).toEqual([]);
    expect(p.extendTo).toBe(at('12:00'));
    expect(p.change).toBeUndefined();
  });
  it('more time is blocked by a conflict on the same equipment, and while one is already waiting', () => {
    expect(planEdit(ctx({ entries: [other('11:00', '13:00', ['stove-1'])] }), form({ end: '12:00' })).problems.join(' ')).toContain('Stove #1 is reserved until');
    const waiting = { ...r, extension: { requestId: 'e', bookingId: 'req-1', endUtc: at('12:00') } };
    expect(planEdit(ctx({ r: waiting }), form({ end: '13:00' })).problems.join(' ')).toContain('already waiting');
  });
  it('a move, a shorter time and equipment go to staff with old and new values and the reservation id', () => {
    const p = planEdit(ctx(), form({ start: '10:00', end: '12:00', picks: ['oven-1'], tables: 2 }));
    expect(p.problems).toEqual([]);
    expect(p.extendTo).toBeUndefined();
    expect(p.change!.subject).toMatch(/^Change request: \w{3}, \w{3} \d+, \d{4}, 9:00/);
    expect(p.change!.body).toContain('Reservation ID: req-1\n');
    expect(p.change!.body).toContain('Start: old 9:00 AM EST, new 10:00 AM EST');
    expect(p.change!.body).toContain('End: old 11:00 AM EST, new 12:00 PM EST');
    expect(p.change!.body).toContain('Old equipment: Stove #1, 1 prep table\nNew equipment: Oven #1, 2 prep tables');
    expect(planEdit(ctx(), form({ end: '10:00' })).change!.body).toContain('End: old 11:00 AM EST, new 10:00 AM EST');
  });
  it('more time plus new equipment uses both routes, the end asked for once', () => {
    const p = planEdit(ctx(), form({ end: '12:00', picks: ['stove-1', 'oven-1'] }));
    expect(p.extendTo).toBe(at('12:00'));
    expect(p.change!.body).toContain('Oven #1');
    expect(p.change!.body).not.toContain('End:');
  });
  it('invalid input is blocked: taken equipment, past start, no equipment, own overlap, a waiting change, quantity', () => {
    expect(planEdit(ctx({ entries: [other('09:00', '11:00', ['oven-1'])] }), form({ picks: ['oven-1'] })).problems.join(' ')).toContain('Oven #1 is reserved');
    expect(planEdit(ctx(), form({ day: addDays(day, -10) })).problems).toContain('The start time is in the past.');
    expect(planEdit(ctx(), form({ picks: [], tables: 0 })).problems.join(' ')).toContain('at least 1 prep table');
    const mine: IMyRequest = { ...r, requestId: 'req-2', startUtc: at('13:00'), endUtc: at('15:00') };
    expect(planEdit(ctx({ all: [r, mine] }), form({ start: '14:00', end: '16:00' })).problems.join(' ')).toContain('You already have a reservation');
    expect(planEdit(ctx({ changeWaiting: true }), form({ start: '10:00' })).problems).toContain('A change request is already waiting for approval.');
    expect(planEdit(ctx(), form({ rateId: 'full-refrigerator:1-door', quantity: 0 })).problems.join(' ')).toContain('Quantity');
  });
  it('under 24 hours a move or a shorter time is left to management; more time is not', () => {
    const late = ctx({ nowMs: Date.parse(r.startUtc) - 3600000 });
    expect(planEdit(late, form({ end: '10:00' })).note).toContain('management decides');
    expect(planEdit(late, form({ end: '12:00' })).note).toBeUndefined();
    expect(planEdit(ctx(), form({ end: '10:00' })).note).toBeUndefined();
  });
  it('storage is a storage request linked to the reservation', () => {
    const p = planEdit(ctx(), form({ rateId: 'full-refrigerator:1-door', period: 'Weekly', quantity: 2 }));
    expect(p.problems).toEqual([]);
    expect(p.storage!.input.reservationRequestId).toBe('req-1');
    expect(p.storage!.input.notes).toContain('Paid add-on for reservation req-1: ');
    expect(p.change).toBeUndefined();
  });
});

describe('what the reservation shows afterwards', () => {
  const msg = (p: Partial<IMySupportMessage>): IMySupportMessage => ({ id: 1, messageId: 'm', threadId: 'm', category: 'Reservation', subject: 'Change request: x', body: 'Please change this reservation.\nReservation ID: req-1\n', ...p });
  it('waiting until staff reply, then the reply; other reservations and messages are ignored', () => {
    expect(changeStatus([msg({})], 'req-1')).toEqual({ waiting: true });
    expect(changeStatus([msg({ reply: 'Moved · see you then', outcome: 'Answered' })], 'req-1')).toEqual({ waiting: false, reply: 'Moved, see you then' });
    expect(changeStatus([msg({ outcome: 'Not accepted: no.' })], 'req-1')).toMatchObject({ waiting: false, refused: 'Not accepted: no.' });
    expect(changeStatus([msg({ subject: 'Hello' })], 'req-1')).toBeUndefined();
    expect(changeStatus([msg({})], 'req-10')).toBeUndefined();
  });
  it('the extra-time line: facility clock, one zone, no flow text and no mid-dot', () => {
    const ext = { requestId: 'e', bookingId: 'req-1', endUtc: at('16:30') };
    expect(extensionLine({ ...ext, outcome: 'Extension approved · now ends 4:30 PM' }, TZ)).toMatch(/^Additional hours approved, now ends 4:30\sPM EST$/);
    expect(extensionLine({ ...ext, outcome: 'Extension requested · Flavors will reply' }, TZ)).toMatch(/^Change requested, waiting for approval: additional hours until 4:30\sPM EST$/);
    expect(extensionLine({ ...ext, outcome: 'Extension not approved' }, TZ)).toContain('not approved');
    expect(extensionLine({ ...ext, outcome: 'Not accepted: a · b' }, TZ)).not.toContain('·');
  });
});
