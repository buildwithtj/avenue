// The rules behind the staff portal's buttons, against the Power Apps formulas they replace.
import * as A from './actions';
import { SCHEMA } from './schema.generated';
import { EDITABLE, canDelete, formOf, problemsOf, valuesOf, type AnyRow } from './records';
import { docState, have, needs, requiredFor } from './required';
import { type ISample, SAMPLE_FACILITY, sampleData, sampleSite } from './sample';
import { StaffStore } from './store';

let site: ISample; let w: A.IWho;
beforeEach(() => { site = sampleSite(sampleData()); w = { store: new StaffStore(site, SAMPLE_FACILITY), me: { email: 'owner@example.com' } }; });
const row = (l: string, id: number): Record<string, unknown> => site.data[l].filter(r => r.Id === id)[0];
const last = (l: string): Record<string, unknown> => site.data[l][site.data[l].length - 1];

describe('reservations', () => {
  it('reads the reservations again before it approves, so two people cannot approve a clash', async () => {
    const b = (await w.store.fresh('AvenueBookings')).filter(x => x.Id === 1)[0]; site.data.AvenueBookings.filter(x => x.Id === 2)[0].Status = 'Approved';
    await expect(A.approveBooking(w, b as never, '')).rejects.toThrow(); expect(row('AvenueBookings', 1).Status).toBe('Pending');
  });
});
describe('members', () => {
  const m = async (id: number): Promise<never> => (await w.store.fresh('AvenueMembers')).filter(x => x.Id === id)[0] as never;
  it('deactivates, cancels only what is still to come, and deletes nobody', async () => {
    await A.deactivateMember(w, await m(1), 'Left'); expect(row('AvenueMembers', 1).Status).toBe('Inactive'); expect(site.data.AvenueMembers).toHaveLength(6);
    expect(row('AvenueBookings', 1).Status).toBe('Cancelled'); expect(row('AvenueBookings', 6).Status).toBe('Approved'); expect(site.log.some(x => x.method === 'recycle')).toBe(false);
  });
  it('writes hours as new entries and never edits the ledger', async () => { await w.store.fresh('AvenueHoursLedger'); await A.adjustHours(w, 'BRIGHT@example.com', -2, 'Goodwill'); expect(last('AvenueHoursLedger')).toMatchObject({ Hours: -2, Reason: 'Adjustment', MemberId: 'bright@example.com' }); expect(site.log.every(x => x.method === 'add')).toBe(true); });
  it('needs a whole collection day from 1 to 15', () => { expect([A.whole('15', 1, 15), A.whole('16', 1, 15), A.whole('2.5', 1, 15), A.whole('0', 1, 15)]).toEqual([true, false, false, false]); });
});
describe('documents a member has to send', () => {
  const plans = sampleData().AvenuePlans as never; const types = sampleData().AvenueRequiredDocTypes as never;
  it('asks for the vehicle papers only of mobile kitchens', () => { expect(requiredFor('cook-30', plans, types)).toHaveLength(3); expect(requiredFor('mobile-food', plans, types)).toHaveLength(4); });
  it('words each state', () => { expect([docState(undefined), docState({ DocStatus: 'Expired', Verified: true } as never), docState({ DocStatus: 'Current', Verified: true } as never), docState({ RejectedAt: 'x' } as never), docState({} as never)].map(x => x.word)).toEqual(['Missing', 'Expired', 'Verified', 'Rejected', 'To verify']); });
  it('leaves out replaced documents', () => { expect(needs('a@b.c', 'cook-30', plans, types, [{ Id: 1, MemberId: 'A@b.c', DocType: 'Liability insurance', SupersededBy: '9' }] as never)[1].word).toBe('Missing'); });
});
describe('notices', () => {
  it('starts a draft\'s hide-after time again', () => { expect(A.draftHours({ Id: 1, ExpiresAt: '2026-12-02T00:00:00Z', Modified: '2026-12-01T00:00:00Z' })).toBe('24'); expect(A.draftHours({ Id: 1, ExpiresAt: '2026-12-01T00:00:00Z', Modified: '2026-12-02T00:00:00Z' })).toBe('24'); expect(A.draftHours({ Id: 1 })).toBe(''); });
  it('keeps a record when it withdraws one', async () => { const n = (await w.store.fresh('AvenueNotices'))[0]; await A.withdrawNotice(w, n as never); expect(last('AvenueNoticeDrafts')).toMatchObject({ State: 'Withdrawn', Title: 'Hood cleaning on Monday', WithdrawnBy: 'owner@example.com' }); });
});
describe('checklist questions', () => {
  it('reads and writes the member portal\'s encoding', async () => {
    const q = (await w.store.fresh('AvenueChecklistQuestions')).filter(x => x.Id === 1)[0]; const p = A.parseQuestion(q as never); expect(p).toMatchObject({ part: 'Part 1', section: 'Hygiene', type: 'yn', critical: true, text: 'Hands are washed' });
    await A.saveQuestion(w, { ...p, type: 'ack', covers: '32, 36a' }, q as never); expect(row('AvenueChecklistQuestions', 1).Question).toBe('Part 1|Hygiene|ack@32,36A|c|Hands are washed');
  });
  it('refuses a separator in a name', () => { expect(A.questionProblem({ kind: 'Entry', order: '10', part: 'a|b', section: 's', type: 'yn', unit: '', covers: '', critical: false, text: 't' })).toContain('Part'); });
});
describe('the record editor', () => {
  it('knows every list the Power Apps editor had, and the area it belongs to', () => { expect(EDITABLE).toHaveLength(43); EDITABLE.forEach(l => { expect(SCHEMA[l].group).toBeTruthy(); expect(SCHEMA[l].cap).toBeTruthy(); }); });
  it('writes only what changed, clears with null and keeps Eastern time', () => {
    const r = { Id: 1, Title: 'A', Body: 'x', Active: true, PublishedAt: '2026-12-24T15:00:00Z', Category: 'General' } as AnyRow; const f = formOf('AvenueNotices', r); expect(f.PublishedAt).toBe('2026-12-24T10:00');
    expect(valuesOf('AvenueNotices', f, r)).toEqual({}); expect(valuesOf('AvenueNotices', { ...f, Category: '', PublishedAt: '2026-12-24T11:30' }, r)).toEqual({ Category: null, PublishedAt: '2026-12-24T16:30:00.000Z' });
  });
  it('stores a date at noon, so it is the same day everywhere', () => { expect(valuesOf('AvenueMemberDocuments', { ...formOf('AvenueMemberDocuments'), ExpiryDate: '2027-01-05' }).ExpiryDate).toBe('2027-01-05T12:00:00Z'); });
  it('refuses a second row with the same ID', () => { expect(problemsOf('AvenuePlans', { ...formOf('AvenuePlans'), Title: 'x', PlanId: 'COOK-30' }, [{ Id: 1, PlanId: 'cook-30' } as AnyRow])).toHaveProperty('PlanId'); });
  it('deletes only test rows from critical lists', () => { expect(canDelete('AvenueMembers', { Id: 1, MemberId: 'real@example.com' })).toBe(false); expect(canDelete('AvenueMembers', { Id: 1, MemberId: 'demo-a@example.com' })).toBe(true); });
  it('rejects a list it does not know', () => { expect(() => w.store.refresh("X') or ('" as never)).toThrow('unknown list'); });
});
describe('nothing is done twice, and one failure never hides the rest', () => {
  const one = async (l: string, id: number): Promise<never> => (await w.store.fresh(l as never)).filter((x: { Id: number }) => x.Id === id)[0] as never;
  const breakOn = (test: (path: string, method?: string) => boolean): void => { const post = site.post; site.post = async (p, b, h) => { if (test(p, h && h['X-HTTP-Method'])) { throw new Error('SharePoint returned 503.'); } return post(p, b, h); }; };
  const asks = (): Record<string, unknown>[] => site.data.AvenueHostRequests || [];

  it('a read that a write overtook never puts the old value back', async () => {
    const get = site.get; let release: () => void = () => undefined; let first: boolean = true; await w.store.fresh('AvenueMembers');
    site.get = async p => { const r = await get(p); if (first) { first = false; await new Promise<void>(resolve => { release = resolve; }); } return r; };
    const slow = w.store.refresh('AvenueMembers'); await Promise.resolve(); await Promise.resolve(); await w.store.update('AvenueMembers', 1, { BusinessName: 'New Name' }); release(); await slow;
    expect(w.store.peek('AvenueMembers').rows!.filter(r => r.Id === 1)[0].BusinessName).toBe('New Name');
  });
  it('still reads a list too long for the facility filter, and only this facility', async () => {
    const get = site.get; site.data.AvenueMembers[0].FacilityId = 'another'; site.get = async p => { if (p.indexOf('$filter') >= 0) { throw new Error('SharePoint returned 500.'); } return get(p); };
    expect(await w.store.fresh('AvenueMembers')).toHaveLength(5); expect(w.store.stale()).toBe(false);
  });
  it('puts the narrow filter before the facility', async () => { const paths: string[] = []; const get = site.get; site.get = p => { paths.push(decodeURIComponent(p)); return get(p); }; await w.store.fresh('AvenueStaffChecklistAnswers', A.runAnswers("r'1")); expect(paths[0]).toContain("$filter=(RunId eq 'r''1') and FacilityId eq"); });
  it('one answer per checklist item, also when a colleague answered first', async () => {
    const run = await one('AvenueStaffChecklistRuns', 1); const item = await one('AvenueStaffChecklistItems', 4); await A.answerItem(w, run, item, 'Yes', '');
    await A.answerItem({ ...w, store: new StaffStore(site, SAMPLE_FACILITY) }, run, item, 'No', 'Off'); expect(site.data.AvenueStaffChecklistAnswers).toHaveLength(1); expect(row('AvenueStaffChecklistAnswers', Number(last('AvenueStaffChecklistAnswers').Id))).toMatchObject({ Answer: 'No', Value: 'Off' });
  });
  it('does not sign off a run with an item still open, whatever the screen thought', async () => {
    const run = await one('AvenueStaffChecklistRuns', 1); const item = await one('AvenueStaffChecklistItems', 4); await A.answerItem(w, run, item, 'Yes', ''); await expect(A.signOff(w, run, A.CLEARED, '')).rejects.toThrow(); expect(row('AvenueStaffChecklistRuns', 1).Status).toBe('Open');
    await A.answerItem(w, run, await one('AvenueStaffChecklistItems', 5), 'Pass', '38'); await A.answerItem(w, run, await one('AvenueStaffChecklistItems', 6), 'Pass', ''); await A.signOff(w, run, A.CLEARED, ''); expect(row('AvenueStaffChecklistRuns', 1)).toMatchObject({ Status: 'Signed off', IssueCount: 0 });
    await expect(A.answerItem(w, run, item, 'No', '')).rejects.toThrow();
  });
  it('sends one reservation for one form, and none when the time was just taken', async () => {
    const r: A.IReserve = { memberId: 'bright@example.com', space: 'Kitchen', startUtc: '2030-01-05T15:00:00.000Z', endUtc: '2030-01-05T18:00:00.000Z', equipment: ['gas-stove-#1'], people: '', note: '' };
    const check: Parameters<typeof A.reserveForMember>[2] = (all, docs, ov) => A.reserveProblem(r, all, docs, ov, () => 'Gas Stove #1', () => 'Tierra', Date.now());
    await A.reserveForMember(w, r, check, 'staff-1'); await A.reserveForMember(w, r, check, 'staff-1'); expect(site.data.AvenueBookingRequests).toHaveLength(1);
    site.data.AvenueBookings.push({ Id: 99, FacilityId: SAMPLE_FACILITY, BookingId: 'b99', MemberId: 'tierra@example.com', Space: 'Kitchen', EquipmentIds: 'gas-stove-#1', StartUtc: r.startUtc, EndUtc: r.endUtc, Status: 'Approved' });
    await expect(A.reserveForMember(w, r, check, 'staff-2')).rejects.toThrow('is reserved by Tierra'); expect(site.data.AvenueBookingRequests).toHaveLength(1);
  });
  it('deactivates to the end when one reservation fails, and finishes on the second press', async () => {
    row('AvenueMembers', 1).SubscriptionId = 'sub_1'; site.data.AvenueBookings.push({ ...row('AvenueBookings', 1), Id: 50, BookingId: 'b50' }); let down: boolean = true; breakOn(p => down && p.indexOf("'AvenueBookings')/items(50)") >= 0);
    const r = await A.deactivateMember(w, await one('AvenueMembers', 1), 'Left'); expect(r).toMatchObject({ cancelled: 1, left: 1, request: 'cancel-sub_1' }); expect(row('AvenueMembers', 1).Status).toBe('Inactive'); expect(asks()).toHaveLength(1);
    down = false; const r2 = await A.deactivateMember(w, await one('AvenueMembers', 1), ''); expect(r2).toMatchObject({ cancelled: 1, left: 0, request: 'cancel-sub_1', problem: '' }); expect(asks()).toHaveLength(1);
    asks()[0].Outcome = 'Error: Stripe did not answer.'; expect((await A.deactivateMember(w, await one('AvenueMembers', 1), '')).request).toBe('cancel-sub_1.2'); expect(asks()).toHaveLength(2);
  });
  it('writes only the member columns that were changed', async () => {
    const m = await one('AvenueMembers', 2); site.log.length = 0; await A.saveMember(w, m, { business: 'La Mesa Catering', plan: 'cook-60', day: '9', status: 'Active', reason: '' }); expect(site.log.map(x => x.body)).toEqual([{ CollectionDay: 9 }]);
  });
  it('approves an application one step at a time, and only the step that was asked', async () => {
    const a = await one('AvenueApplicants', 1); await expect(A.approveApplication(w, a, '', 'active')).rejects.toThrow(); expect(await A.approveApplication(w, a, '', 'created')).toBe('created'); await expect(A.approveApplication(w, a, '', 'created')).rejects.toThrow(); expect(site.data.AvenueMembers).toHaveLength(7); expect(last('AvenueMembers').Status).toBe('Onboarding');
  });
  it('asks for the invoices of an event once, and again only after a failure', async () => {
    const c = await one('AvenueEventCases', 1); expect(await A.approveEvent(w, c, '900')).toBe('event-ev1'); expect(JSON.parse(String(asks()[0].Payload))).toMatchObject({ caseId: 'ev1', quoteCents: 90000 });
    await A.reopenCase(w, 'AvenueEventCases', await one('AvenueEventCases', 1), 'Date'); expect(await A.approveEvent(w, await one('AvenueEventCases', 1), '900')).toBe('event-ev1'); expect(asks()).toHaveLength(1);
    asks()[0].Outcome = 'Refused: billing is off.'; expect(await A.caseInvoices(w, await one('AvenueEventCases', 1))).toBe('event-ev1.2');
  });
  it('leaves no false "Withdrawn" copy when the notice could not be taken down', async () => {
    const n = await one('AvenueNotices', 1); const before: number = site.data.AvenueNoticeDrafts.length; breakOn(p => p.indexOf("'AvenueNotices')") >= 0); await expect(A.withdrawNotice(w, n, true)).rejects.toThrow('503'); expect(site.data.AvenueNoticeDrafts).toHaveLength(before);
  });
  it('says the notice is out when only the draft could not be removed', async () => { breakOn(p => p.indexOf('recycle') >= 0); expect(await A.publishNotice(w, { title: 'A', body: 'b', category: 'General', pinned: false, hours: '' }, 1)).toContain('do not publish it again'); expect(site.data.AvenueNotices).toHaveLength(2); });
  it('publishes a withdrawn notice for the time it had left, and never an old one', async () => {
    const h: number = 3600000; const d = { Id: 2, Title: 'Old news', Body: 'x', State: 'Withdrawn', Modified: new Date(Date.now() - 48 * h).toISOString(), ExpiresAt: new Date(Date.now() - 43 * h).toISOString() }; await A.republish(w, d); expect(Math.round((Date.parse(String(last('AvenueNotices').ExpiresAt)) - Date.now()) / h)).toBe(5);
    await expect(A.republish(w, { ...d, ExpiresAt: new Date(Date.now() - 49 * h).toISOString() })).rejects.toThrow('already passed');
  });
  it('reverses a ledger entry once', async () => { const r = await one('AvenueHoursLedger', 1); await A.reverseHours(w, r, 'Wrong member'); expect(last('AvenueHoursLedger')).toMatchObject({ EntryId: 'rev-l0', Hours: -6 }); await expect(A.reverseHours(w, r, 'Again')).rejects.toThrow('already reversed'); });
  it('needs an issue date on an upload', () => { expect(A.uploadProblem('Permit', '', '2030-01-01', [])).toBe('Choose the issue date.'); });
  it('counts a rejected document as missing', () => { const n = needs('x@example.com', 'cook-30', sampleData().AvenuePlans as never, sampleData().AvenueRequiredDocTypes as never, [{ Id: 1, MemberId: 'x@example.com', DocType: 'County food permit', DocStatus: 'Current', RejectedAt: '2026-12-01T00:00:00Z' }]); expect(have(n)).toBe(0); });
  it('an empty "bookable" means yes, and turning it off is a change', () => { const u = { Id: 1, Title: 'A', EquipmentId: 'a' } as AnyRow; expect(formOf('AvenueEquipment', u).BookableByMembers).toBe(true); expect(valuesOf('AvenueEquipment', { ...formOf('AvenueEquipment', u), BookableByMembers: false }, u)).toEqual({ BookableByMembers: false }); });
});
