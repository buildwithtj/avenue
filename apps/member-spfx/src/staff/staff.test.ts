// The rules behind the staff portal's buttons, against the Power Apps formulas they replace.
import * as A from './actions';
import { SCHEMA } from './schema.generated';
import { EDITABLE, canDelete, formOf, problemsOf, valuesOf, type AnyRow } from './records';
import { docState, needs, requiredFor } from './required';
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
