import { defaultBooking, eligibleBookings, openingKind, progress, recordState, reservationDayLabel, suggestKind, todaysReservations } from './checklist';
import type { IChecklistQuestion, IFacility, IIntakeWriter, IMyCheckIn, IMyRequest } from './contracts';
import { ISSUE_SLOT, missingPhotos, photoSummary, photoTotal, requiredPhotoSlots, toCheckInItem, validateCheckIn, validatePhotos, type ICheckInInput } from './checkin';
import { FALLBACK_ENTRY, FALLBACK_EXIT } from './checklistFallback';
import { NO_STORAGE, emptyState, parseQuestion, storageError, storageFridges, storageValue, validateStructured, type IStructuredState } from './checklistModel';
import { AvenueReadSource } from './readSource';

const NOW = Date.parse('2026-11-14T15:00:00Z');
const H = 3600e3;
const bk = (id: string, startH: number, endH: number, status: IMyRequest['status'] = 'Approved'): IMyRequest =>
  ({ requestId: id, space: 'Kitchen', startUtc: new Date(NOW + startH * H).toISOString(), endUtc: new Date(NOW + endH * H).toISOString(), cancelSent: false, cancelRequested: false, status });
const ci = (bookingId: string, kind: 'Entry' | 'Exit', outcome?: string): IMyCheckIn => ({ submissionId: bookingId + kind, bookingId, kind, outcome });
const Q = (id: number): IChecklistQuestion => ({ id, kind: 'Entry', text: 'q' + id, order: id });

describe('eligibleBookings and defaultBooking', () => {
  it('keeps approved bookings from 12 h ago to 24 h ahead, soonest first', () => {
    const all = [bk('far', 30, 34), bk('later', 5, 8), bk('now', -1, 2), bk('old', -20, -13), bk('justEnded', -14, -11.9), bk('pending', 2, 4, 'Pending')];
    expect(eligibleBookings(all, NOW).map(b => b.requestId)).toEqual(['justEnded', 'now', 'later']);
  });
  it('the boundary 12 h after the end and 24 h before the start are handled exactly', () => {
    expect(eligibleBookings([bk('a', -20, -12)], NOW)).toEqual([]);
    expect(eligibleBookings([bk('b', 24, 26)], NOW)).toEqual([]);
    expect(eligibleBookings([bk('c', 23.9, 26)], NOW).length).toBe(1);
  });
  it('pre-selects the booking in progress, else the soonest, else nothing', () => {
    const e = eligibleBookings([bk('later', 5, 8), bk('now', -1, 2)], NOW);
    expect(defaultBooking(e, NOW)!.requestId).toBe('now');
    expect(defaultBooking(eligibleBookings([bk('later', 5, 8)], NOW), NOW)!.requestId).toBe('later');
    expect(defaultBooking([], NOW)).toBeUndefined();
  });
});

describe('suggestKind', () => {
  it('Entry first, Exit once an entry exists, Entry again if both are done', () => {
    expect(suggestKind('b', [])).toBe('Entry');
    expect(suggestKind('b', [ci('b', 'Entry')])).toBe('Exit');
    expect(suggestKind('b', [ci('b', 'Entry'), ci('b', 'Exit')])).toBe('Entry');
    expect(suggestKind('b', [ci('other', 'Entry')])).toBe('Entry');
  });
});

describe('progress', () => {
  it('counts answers and Nos; incomplete until every question is answered', () => {
    expect(progress([Q(1), Q(2), Q(3)], { 1: 'Yes', 2: 'No' })).toEqual({ answered: 2, total: 3, complete: false, noCount: 1 });
    expect(progress([Q(1), Q(2)], { 1: 'Yes', 2: 'Yes' })).toMatchObject({ complete: true, noCount: 0 });
  });
  it('no questions is never complete', () => {
    expect(progress([], {}).complete).toBe(false);
  });
  it('ignores answers for questions that are not shown', () => {
    expect(progress([Q(1)], { 1: 'Yes', 99: 'No' })).toMatchObject({ answered: 1, noCount: 0 });
  });
});

describe('recordState', () => {
  it('maps the flow outcomes', () => {
    expect(recordState(undefined).state).toBe('recording');
    expect(recordState(ci('b', 'Entry')).state).toBe('recording');
    expect(recordState(ci('b', 'Entry', 'Recorded')).state).toBe('recorded');
    expect(recordState(ci('b', 'Entry', 'Already recorded')).state).toBe('recorded');
    const n = recordState(ci('b', 'Entry', 'Not recorded: this is not one of your approved bookings'));
    expect(n.state).toBe('not-recorded');
    expect(n.text).toMatch(/approved bookings/);
  });
});

describe('todaysReservations (client 5 Dec, Part 2 §6.1)', () => {
  // NOW = 10:00 in New York (15:00 UTC).
  const F: IFacility = { facilityId: 'f', title: 'F', timeZone: 'America/New_York', cleanupMinutes: 30 };
  it('running and later today are offered, tomorrow and not-approved never (developer, 9 Dec 2026)', () => {
    const all = [bk('tomorrow', 24, 26), bk('later', 2, 4), bk('soon', 0.4, 2), bk('now', -1, 2), bk('pending', -1, 2, 'Pending')];
    expect(todaysReservations(all, [], F, NOW).map(b => b.requestId)).toEqual(['now', 'soon', 'later']);
  });
  it('never a future day: a reservation starting just after midnight is not offered before it (developer, 9 Dec 2026)', () => {
    const late: number = Date.parse('2026-11-15T04:40:00Z');                // 11:40 PM in New York; the reservation starts at 12:05 AM
    const r: IMyRequest = { ...bk('n', 0, 1), startUtc: '2026-11-15T05:05:00Z', endUtc: '2026-11-15T07:00:00Z' };
    expect(todaysReservations([r], [], F, late)).toEqual([]);
    expect(todaysReservations([r], [], F, Date.parse('2026-11-15T05:01:00Z'))).toHaveLength(1);   // 12:01 AM: its own day
  });
  it('the 9 Dec staging case: the 3:00 to 5:00 AM one ended with no Check-In is not offered; the 12:30 PM one is, and is pre-picked', () => {
    const at: number = Date.parse('2026-12-09T15:00:00Z');                  // 10:00 AM in New York
    const early: IMyRequest = { ...bk('early', 0, 1), startUtc: '2026-12-09T08:00:00Z', endUtc: '2026-12-09T10:00:00Z' };
    const noon: IMyRequest = { ...bk('noon', 0, 1), startUtc: '2026-12-09T17:30:00Z', endUtc: '2026-12-09T19:30:00Z' };
    const offered: IMyRequest[] = todaysReservations([early, noon], [], F, at);
    expect(offered.map(b => b.requestId)).toEqual(['noon']);
    expect(defaultBooking(offered, at)!.requestId).toBe('noon');
  });
  it('an ended one stays only while its Check-In was sent and its Check-Out was not', () => {
    const ended = bk('ended', -4, -2);
    expect(todaysReservations([ended], [], F, NOW)).toEqual([]);
    expect(todaysReservations([ended], [ci('ended', 'Entry')], F, NOW)).toHaveLength(1);
    expect(todaysReservations([ended], [ci('ended', 'Entry', 'Not recorded: x')], F, NOW)).toEqual([]);
    expect(todaysReservations([ended], [ci('ended', 'Entry'), ci('ended', 'Exit')], F, NOW)).toEqual([]);
    expect(todaysReservations([bk('yesterday', -20, -18)], [ci('yesterday', 'Entry')], F, NOW)).toEqual([]);
  });
  it('pre-picks the running one, else the next one today, else the ended one waiting for Check-Out', () => {
    const ended = bk('ended', -4, -2);
    const h = [ci('ended', 'Entry')];
    expect(defaultBooking(todaysReservations([ended, bk('later', 2, 4), bk('now', -1, 2)], h, F, NOW), NOW)!.requestId).toBe('now');
    expect(defaultBooking(todaysReservations([ended, bk('later', 2, 4)], h, F, NOW), NOW)!.requestId).toBe('later');
    expect(defaultBooking(todaysReservations([ended], h, F, NOW), NOW)!.requestId).toBe('ended');
  });
});

describe('openingKind and reservationDayLabel (developer, 9 Dec 2026)', () => {
  it('Check-In sent while running opens on the Check-In tab (the countdown); after the end on Check-Out', () => {
    expect(openingKind(bk('a', -1, 2), [], NOW)).toBe('Entry');
    expect(openingKind(bk('a', -1, 2), [ci('a', 'Entry')], NOW)).toBe('Entry');
    expect(openingKind(bk('a', 2, 4), [ci('a', 'Entry')], NOW)).toBe('Exit');   // Check-In sent before the start: no countdown yet
    expect(openingKind(bk('a', -3, -1), [ci('a', 'Entry')], NOW)).toBe('Exit');
    expect(openingKind(bk('a', -3, -1), [ci('a', 'Entry'), ci('a', 'Exit')], NOW)).toBe('Entry');
  });
  it('the day is Today, Yesterday (overnight), Tomorrow or "Tue, Dec 8", on the facility calendar', () => {
    const tz = 'America/New_York';
    const at: number = Date.parse('2026-12-09T05:30:00Z');                  // 12:30 AM Wed, Dec 9 in New York
    expect(reservationDayLabel('2026-12-09T06:00:00Z', tz, at)).toBe('Today');
    expect(reservationDayLabel('2026-12-09T04:00:00Z', tz, at)).toBe('Yesterday');   // 11:00 PM Tue: the overnight reservation
    expect(reservationDayLabel('2026-12-10T15:00:00Z', tz, at)).toBe('Tomorrow');
    expect(reservationDayLabel('2026-12-07T15:00:00Z', tz, at)).toBe('Mon, Dec 7');
  });
});

// Client 5 Dec 2026, Part 2 §6.3 (photos) and §2.5 (overnight storage declaration at Check-Out).
describe('Check-In / Check-Out photos and the overnight storage declaration', () => {
  const fill = (qs: IChecklistQuestion[]): IStructuredState => {
    const st: IStructuredState = emptyState();
    qs.map(parseQuestion).forEach(p => { st.answers[p.id] = 'Yes'; if (p.unit) { st.values[p.id] = '38'; } });
    return st;
  };
  const six: Record<string, number> = { 74: 1, 75: 1, 76: 1, 77: 1, 78: 1, 79: 1 };
  const exitInput = (session: Record<string, string>, photos?: Record<string, number>): ICheckInInput => {
    const st = fill(FALLBACK_EXIT);
    return { facilityId: 'f1', bookingId: 'b1', kind: 'Exit', answers: st.answers, values: st.values, session: { signedName: 'Ana Diaz', attested: 'yes', ...session }, photos };
  };

  it('finds the required photo items by the client\'s item number (74 to 79), on the Check-Out only', () => {
    expect(requiredPhotoSlots(FALLBACK_EXIT)).toEqual(['74', '75', '76', '77', '78', '79']);
    expect(requiredPhotoSlots(FALLBACK_ENTRY)).toEqual([]);
    expect(missingPhotos(FALLBACK_EXIT, { 74: 2, 76: 1, [ISSUE_SLOT]: 3 })).toEqual(['75', '77', '78', '79']);
    expect(missingPhotos(FALLBACK_EXIT, six)).toEqual([]);
  });
  it('the Check-Out cannot be sent without the six photos or the declaration; the message names the missing items', () => {
    expect(validateCheckIn(exitInput({ overnightStorage: NO_STORAGE }), FALLBACK_EXIT)).toEqual(['Add a photo for items 74, 75, 76, 77, 78, 79.']);
    expect(validateCheckIn(exitInput({ overnightStorage: NO_STORAGE }, { ...six, 78: 0 }), FALLBACK_EXIT)).toEqual(['Add a photo for item 78.']);
    expect(validateCheckIn(exitInput({}, six), FALLBACK_EXIT)).toEqual(['Answer the Overnight Storage Declaration.']);
    expect(validateCheckIn(exitInput({ overnightStorage: 'Yes' }, six), FALLBACK_EXIT)).toEqual(['Choose the Member Refrigerator(s) used for overnight storage.']);
    expect(validateCheckIn(exitInput({ overnightStorage: NO_STORAGE }, six), FALLBACK_EXIT)).toEqual([]);
    const st = fill(FALLBACK_ENTRY);   // the Check-In needs neither (its issue photos are optional)
    expect(validateStructured('Entry', FALLBACK_ENTRY, st)).toEqual([]);
  });
  it('declaration values: No, or Yes with either or both Member Refrigerators', () => {
    expect(storageValue(false, ['Member Refrigerator 1'])).toBe('No Overnight Storage');
    expect(storageValue(true, ['Member Refrigerator 2', 'Member Refrigerator 1'])).toBe('Yes: Member Refrigerator 1 and Member Refrigerator 2');
    expect(storageValue(true, [])).toBe('Yes');
    expect(storageFridges('Yes: Member Refrigerator 2')).toEqual(['Member Refrigerator 2']);
    ['No Overnight Storage', 'Yes: Member Refrigerator 1', 'Yes: Member Refrigerator 2', 'Yes: Member Refrigerator 1 and Member Refrigerator 2'].forEach(v => expect(storageError(v)).toBeUndefined());
    ['', 'Yes', 'Yes: Member Refrigerator 3', 'maybe'].forEach(v => expect(storageError(v)).toBeTruthy());
  });
  it('the answers record the declaration and the photos per item number; PhotoCount is the total (absent without photos)', () => {
    const item = toCheckInItem(exitInput({ overnightStorage: 'Yes: Member Refrigerator 2', issueNote: 'Grill knob loose' }, { ...six, 75: 2, [ISSUE_SLOT]: 1 }), FALLBACK_EXIT, 's1');
    const rows = JSON.parse(item.Answers as string) as Record<string, unknown>[];
    expect(rows).toContainEqual({ q: 'Overnight Storage Declaration', a: 'Info', v: 'Yes: Member Refrigerator 2' });
    expect(rows).toContainEqual({ q: 'Issue or concern reported', a: 'Info', v: 'Grill knob loose' });
    expect(rows).toContainEqual({ q: 'Photos', a: 'Info', v: '74: 1, 75: 2, 76: 1, 77: 1, 78: 1, 79: 1, Issue: 1' });
    expect(item.PhotoCount).toBe(8);
    expect(item.AllPassed).toBe(true);
    expect(photoTotal({})).toBe(0);
    expect(photoSummary({ [ISSUE_SLOT]: 2 })).toBe('Issue: 2');
    const st = fill(FALLBACK_ENTRY);
    expect('PhotoCount' in toCheckInItem({ facilityId: 'f1', bookingId: 'b1', kind: 'Entry', answers: st.answers, values: st.values }, FALLBACK_ENTRY, 's2')).toBe(false);
  });
  it('photos only (no PDF), each under the Messages limit of 10 MB', () => {
    expect(validatePhotos([{ name: 'a.JPG', size: 10 }, { name: 'b.heic', size: 10 }, { name: 'c.png', size: 10 }])).toEqual([]);
    expect(validatePhotos([{ name: 'a.pdf', size: 10 }]).length).toBe(1);
    expect(validatePhotos([{ name: 'a.jpg', size: 11 * 1024 * 1024 }]).length).toBe(1);
  });
  it('a check-in item left "Uploading" (photos did not finish) is not recorded, so the member can send again', () => {
    expect(recordState(ci('b', 'Exit', 'Uploading')).state).toBe('not-recorded');
  });
  it('submitCheckIn with photos: creates the item marked Uploading, attaches each photo named by its item, then clears the mark', async () => {
    const calls: string[] = [];
    const w: IIntakeWriter = {
      add: (list: string, item: Record<string, unknown>) => { calls.push(`add ${item.Outcome} ${item.PhotoCount}`); return Promise.resolve(9); },
      update: (list: string, id: number, f: Record<string, unknown>) => { calls.push(`update ${id} ${JSON.stringify(f)}`); return Promise.resolve(); },
      attach: (list: string, id: number, name: string) => { calls.push(`attach ${id} ${name}`); return Promise.resolve(); }
    };
    const source = new AvenueReadSource('https://x', 'f1', jest.fn(), w);
    const pic = (name: string): Blob & { name: string } => Object.assign(new Blob(['x']), { name });
    const files: Record<string, Array<Blob & { name: string }>> = {};
    ['74', '75', '76', '77', '78'].forEach(n => { files[n] = [pic(`IMG ${n}.jpg`)]; });
    const input = exitInput({ overnightStorage: NO_STORAGE });
    await expect(source.submitCheckIn(input, FALLBACK_EXIT, 's1', files)).rejects.toThrow('Add a photo for item 79.');
    expect(calls).toEqual([]);
    await expect(source.submitCheckIn(input, FALLBACK_EXIT, 's1', { ...files, 79: [pic('doc.pdf')] })).rejects.toThrow();
    expect(calls).toEqual([]);
    await source.submitCheckIn({ ...input, photos: { 74: 99 } }, FALLBACK_EXIT, 's1', { ...files, 79: [pic('a.png'), pic('b.HEIC')] });
    expect(calls).toEqual(['add Uploading 7', 'attach 9 item-74-1.jpg', 'attach 9 item-75-1.jpg', 'attach 9 item-76-1.jpg', 'attach 9 item-77-1.jpg', 'attach 9 item-78-1.jpg',
      'attach 9 item-79-1.png', 'attach 9 item-79-2.heic', 'update 9 {"Outcome":null}']);
  });
});
