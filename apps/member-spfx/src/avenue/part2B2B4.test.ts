// Part 2 B2 (reservation type stored and shown) and B4 (permit / FSM certificate numbers), client feedback 5 Dec 2026.
import { AvenueReadSource, LISTS, addWithNewFields, mergeDocuments, toCalendarEntry } from './readSource';
import { calendarWho, SHOW_OTHER_COMPANIES } from './calendarPrivacy';
import { docNumberLabel, fsmList, pickPermitNumber, type ICalendarEntry, type IIntakeWriter, type IMyDocumentSubmission, type ITeamMember } from './contracts';
import { selectionToRequest } from './bookingFlow';

type Added = Array<[string, Record<string, unknown>]>;
/** A writer that refuses any item carrying one of `missing` columns with a 400, as SharePoint does before the schema run. */
const writer = (added: Added, missing: string[] = []): IIntakeWriter => ({
  add: async (l, i) => {
    if (Object.keys(i).some(k => missing.indexOf(k) >= 0)) { throw new Error('SharePoint returned 400.'); }
    added.push([l, i]); return 7;
  },
  update: async () => undefined, attach: async () => undefined
});
/** A fake SharePoint that answers 400 when $select names a column in `missing`. */
const reader = (rows: Record<string, unknown[]>, missing: string[] = [], urls: string[] = []): ((url: string) => Promise<unknown>) => (url: string): Promise<unknown> => {
  const u: string = decodeURIComponent(url); urls.push(u);
  const select: string[] = ((/\$select=([^&]*)/.exec(u) || [])[1] || '').split(',');
  if (select.some(c => missing.indexOf(c) >= 0)) { return Promise.reject(new Error('SharePoint returned 400.')); }
  return Promise.resolve({ value: rows[(/getbytitle\('([^']+)'\)/.exec(u) || [])[1] || ''] || [] });
};
const entry = (o: Partial<ICalendarEntry>): ICalendarEntry => ({ bookingId: 'b1', resourceId: '', space: 'Kitchen', equipmentIds: [], memberName: 'Sample Bakery', startUtc: '2027-01-05T14:00:00.000Z', endUtc: '2027-01-05T16:00:00.000Z', ...o });

describe('B2: reservation type', () => {
  const start = new Date(Date.now() + 3 * 86400000).toISOString();
  const end = new Date(Date.now() + 3 * 86400000 + 2 * 3600000).toISOString();
  const input = selectionToRequest({ kind: 'client-tasting', facilityId: 'f1', resolvedUnitIds: ['e1'], peopleCount: 10, startUtc: start, endUtc: end });
  const catalog = { equipmentIds: ['e1'], totalSeats: 60 };
  it('the request carries the client\'s type name', () => {
    expect(input.reservationType).toBe('Client Tasting');
    expect(selectionToRequest({ kind: 'inspection', facilityId: 'f1', resolvedUnitIds: ['e1'], startUtc: start, endUtc: end }).reservationType).toBe('Annual Food Safety Inspection');
  });
  it('is sent as ReservationType; before the column exists the request is sent once without it', async () => {
    const added: Added = [];
    await new AvenueReadSource('https://x', 'f1', jest.fn(), writer(added)).submitRequest(input, 'r1', catalog, Date.now());
    expect(added).toEqual([[LISTS.requests, expect.objectContaining({ ReservationType: 'Client Tasting', Title: 'Client Tasting request' })]]);
    const old: Added = [];
    await new AvenueReadSource('https://x', 'f1', jest.fn(), writer(old, ['ReservationType'])).submitRequest(input, 'r2', catalog, Date.now());
    expect(old.length).toBe(1);
    expect(old[0][1].ReservationType).toBeUndefined();
  });
  it('an unknown type is not sent as the choice; other errors are not retried', async () => {
    const added: Added = [];
    await new AvenueReadSource('https://x', 'f1', jest.fn(), writer(added)).submitRequest({ ...input, reservationType: 'Whole kitchen' }, 'r3', catalog, Date.now());
    expect(added[0][1].ReservationType).toBeUndefined();
    const failing: IIntakeWriter = { add: jest.fn().mockRejectedValue(new Error('SharePoint returned 500.')), update: jest.fn(), attach: jest.fn() };
    await expect(addWithNewFields(failing, 'L', { a: 1 }, { B: 'x' })).rejects.toThrow(/500/);
    expect(failing.add).toHaveBeenCalledTimes(1);
  });
  it('reads it back from own requests and the calendar, and tolerates the column missing', async () => {
    const req = { FacilityId: 'f1', RequestId: 'r1', Space: 'Kitchen', StartUtc: '2027-01-05T14:00:00Z', EndUtc: '2027-01-05T16:00:00Z', ReservationType: 'Cook Station' };
    expect((await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.requests]: [req] })).listMyRequests())[0].reservationType).toBe('Cook Station');
    const urls: string[] = [];
    const old = await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.requests]: [req], [LISTS.calendar]: [] }, ['ReservationType'], urls)).listMyRequests();
    expect(old.length).toBe(1);
    expect(urls.filter(u => u.indexOf(LISTS.requests) >= 0).length).toBe(2);
    expect(toCalendarEntry({ FacilityId: 'f1', BookingId: 'b', Space: 'Kitchen', MemberDisplayName: 'M', StartUtc: '2027-01-05T14:00:00Z', EndUtc: '2027-01-05T15:00:00Z', ReservationType: 'Private Event' }, 'f1')!.reservationType).toBe('Private Event');
    expect(toCalendarEntry({ FacilityId: 'f1', BookingId: 'b', Space: 'Kitchen', MemberDisplayName: 'M', StartUtc: '2027-01-05T14:00:00Z', EndUtc: '2027-01-05T15:00:00Z' }, 'f1')).not.toHaveProperty('reservationType');
    const cal = await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.calendar]: [{ FacilityId: 'f1', BookingId: 'b', Space: 'Kitchen', MemberDisplayName: 'M', StartUtc: '2027-01-05T14:00:00Z', EndUtc: '2027-01-05T15:00:00Z' }] }, ['ReservationType'])).listCalendar('2027-01-05T00:00:00Z', '2027-01-06T00:00:00Z');
    expect(cal.length).toBe(1);
  });
});

describe('B2: calendar privacy (Q-P10)', () => {
  it('shows other members\' company names (client, 14 Dec 2026, Q-P10 / Q-19)', () => {
    expect(SHOW_OTHER_COMPANIES).toBe(true);
    expect(calendarWho(entry({ bookingId: 'theirs', memberName: 'Other Co' }), ['mine'])).toBe('Other Co');
    expect(calendarWho(entry({ bookingId: 'mine' }), ['mine'])).toBe('Your reservation');
    expect(calendarWho(entry({ bookingId: 'theirs', memberName: '' }), ['mine'])).toBe('Reserved');
  });
  it('off: the member\'s own entries read "Your reservation", others show "Reserved"', () => {
    expect(calendarWho(entry({ bookingId: 'mine' }), ['mine'], false)).toBe('Your reservation');
    expect(calendarWho(entry({ bookingId: 'theirs', memberName: 'Other Co' }), ['mine'], false)).toBe('Reserved');
  });
  it('on: other entries show their company; the member\'s own still read "Your reservation"', () => {
    expect(calendarWho(entry({ bookingId: 'theirs', memberName: 'Other Co' }), [], true)).toBe('Other Co');
    expect(calendarWho(entry({ bookingId: 'mine' }), ['mine'], true)).toBe('Your reservation');
  });
});

describe('B4: permit and FSM certificate numbers', () => {
  const doc = (o: Partial<IMyDocumentSubmission>): IMyDocumentSubmission => ({ submissionId: 's', docType: 'County food permit', issueDate: '2026-01-01', expiryDate: '2027-01-01', outcome: 'Received.', ...o });
  it('asks for a Permit Number on permits and a Certificate Number on the FSM certificate and card only', () => {
    expect(docNumberLabel('County food permit')).toBe('Permit Number');
    expect(docNumberLabel('Permit')).toBe('Permit Number');
    expect(docNumberLabel('Food safety manager')).toBe('Certificate Number');
    expect(docNumberLabel('Food manager card')).toBe('Certificate Number');
    expect(docNumberLabel('Food handler card')).toBeUndefined();
    expect(docNumberLabel(undefined)).toBeUndefined();
  });
  it('Check-In uses the number of the newest permit that has not expired or been refused', () => {
    const docs = [doc({ submissionId: 'a', docNumber: 'OLD-1', expiryDate: '2026-12-01' }), doc({ submissionId: 'b', docNumber: 'NEW-2', expiryDate: '2027-06-01' }),
      doc({ submissionId: 'c', docNumber: 'BAD-3', expiryDate: '2028-01-01', outcome: 'Not accepted. Please send it again.' }), doc({ submissionId: 'd', docType: 'Food safety manager', docNumber: 'FSM-9', expiryDate: '2029-01-01' }),
      doc({ submissionId: 'e', expiryDate: '2029-01-01' })];
    expect(pickPermitNumber(docs, '2026-12-06')).toBe('NEW-2');
    expect(pickPermitNumber(docs, '2027-07-01')).toBeUndefined();
    expect(pickPermitNumber([], '2026-12-06')).toBeUndefined();
  });
  it('a verified record keeps the number given with the same upload', () => {
    const merged = mergeDocuments([doc({ submissionId: 'record-1', fromRecord: true })], [doc({ submissionId: 's1', docNumber: 'P-77' })]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ submissionId: 'record-1', docNumber: 'P-77' });
  });
  it('sends DocNumber only for those types, and reads it back (old select when the column is missing)', async () => {
    const added: Added = [];
    const s = new AvenueReadSource('https://x', 'f1', jest.fn(), writer(added));
    const file = Object.assign(new Blob(['x']), { name: 'p.pdf' });
    const base = { facilityId: 'f1', issueDate: '2026-01-01', expiryDate: '2027-01-01', file: { name: 'p.pdf', size: 1 } };
    await s.submitDocument({ ...base, docType: 'County food permit' }, file, 'd1', ' PG-123 ');
    await s.submitDocument({ ...base, docType: 'Liability insurance' }, file, 'd2', 'ignored');
    expect(added[0][1].DocNumber).toBe('PG-123');
    expect(added[1][1]).not.toHaveProperty('DocNumber');
    const row = { FacilityId: 'f1', SubmissionId: 'd1', DocType: 'County food permit', IssueDate: '2026-01-01T12:00:00Z', ExpiryDate: '2027-01-01T12:00:00Z', DocNumber: 'PG-123' };
    expect((await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.documentSubmissions]: [row] })).listMyDocuments())[0].docNumber).toBe('PG-123');
    expect(await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.documentSubmissions]: [row] }, ['DocNumber'])).listMyDocuments()).toHaveLength(1);
  });
  it('team: reads IsFSM and CertNumber, saves them, and lists active FSMs with a number for Check-In', async () => {
    const rows = [{ Id: 1, TeamMemberId: 't1', PersonName: 'Ana', Role: 'Lead', IsFSM: true, CertNumber: 'C-1' }, { Id: 2, TeamMemberId: 't2', PersonName: 'Bo', Role: 'Member' }];
    const team: ITeamMember[] = await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.teamMembers]: rows })).listMyTeam();
    expect(team[0]).toMatchObject({ isFSM: true, certNumber: 'C-1' });
    expect(team[1]).not.toHaveProperty('isFSM');
    expect(await new AvenueReadSource('https://x', 'f1', reader({ [LISTS.teamMembers]: rows }, ['IsFSM'])).listMyTeam()).toHaveLength(2);
    expect(fsmList(team)).toEqual([{ name: 'Ana', certNo: 'C-1' }]);
    expect(fsmList([{ ...team[0], active: false }, { ...team[1], isFSM: true }])).toEqual([]);
    const added: Added = [];
    const s = new AvenueReadSource('https://x', 'f1', jest.fn(), writer(added));
    await s.addTeamMember('Cy', 'Member', 'team-1', team, { certNumber: ' C-9 ' });
    expect(added[0][1]).toMatchObject({ PersonName: 'Cy', IsFSM: true, CertNumber: 'C-9' });
    await expect(s.addTeamMember('Di', 'Member', 'team-2', team, { certNumber: ' ' })).rejects.toThrow(/FSM Certificate Number/);
    await expect(s.setTeamMemberFsm(2, true, '')).rejects.toThrow(/FSM Certificate Number/);
  });
});
