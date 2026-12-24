jest.mock('./support', () => ({ ...jest.requireActual('./support'), SUPPORT_ATTACHMENTS_ENABLED: true }));

import { EVENT_ADD_ONS } from './events';
import { parseAnswers } from './readSource';
import { AvenueReadSource, LISTS, mergeDocuments, mergeMirrorBookings, memberIdFilter, toHoursByPeriod, toMirrorDocument } from './readSource';
import { requiredDocs, requiredTypesFor, ONB_DOCS } from './onboardingDocs';
import { hoursUsed, monthPhrase } from './booking';
import { requiredRows, requiredSummary } from './compliance';
import { sentChecklistLabel } from './checklist';
import { MAX_ATTACHMENT_BYTES, threadStatus, groupThreads, validateAttachments, validateSupport } from './support';
import { SUPPORT_CATEGORIES, type IIntakeWriter, type IMyDocumentSubmission, type IMySupportMessage, type IMyRequest, type IResource } from './contracts';

type Rows = Record<string, unknown[] | Error>;
/** A fake SharePoint: rows per list; an Error value makes that list's read fail (e.g. the list does not exist yet). */
const fake = (rows: Rows, urls: string[] = []): ((url: string) => Promise<unknown>) => (url: string): Promise<unknown> => {
  urls.push(decodeURIComponent(url));
  const list: string = (/getbytitle\('([^']+)'\)/.exec(url) || [])[1] || '';
  const r = rows[list];
  return r instanceof Error ? Promise.reject(r) : Promise.resolve({ value: r || [] });
};
const src = (rows: Rows, urls?: string[], w?: IIntakeWriter, email: string | undefined = 'a@b.co'): AvenueReadSource => new AvenueReadSource('https://x', 'f1', fake(rows, urls), w, 5, email);
const doc = (o: Partial<IMyDocumentSubmission>): IMyDocumentSubmission => ({ submissionId: 's', docType: 'County food permit', issueDate: '2026-01-01', expiryDate: '2027-01-01', outcome: 'Received. Flavors will verify it.', ...o });

describe('documents mirror (AvenueMyDocuments)', () => {
  const sub = { SubmissionId: 'doc-1', DocType: 'Liability insurance', IssueDate: '2026-01-01T12:00:00Z', ExpiryDate: '2027-01-01T12:00:00Z', Outcome: 'Received' };
  it('merges verified records with own submissions, dropping the submission that is the same document', async () => {
    const urls: string[] = [];
    const out = await src({ [LISTS.documentSubmissions]: [sub, { ...sub, SubmissionId: 'doc-2', DocType: 'MD good standing' }],
      [LISTS.myDocuments]: [{ Id: 9, FacilityId: 'f1', DocType: 'Liability insurance', IssueDate: '2026-01-01', ExpiryDate: '2027-01-01T00:00:00Z', Verified: true, Status: 'Current' },
        { Id: 10, DocType: 'Food handler card', ExpiryDate: '2026-12-01', Verified: false }] }, urls).listMyDocuments();
    expect(out.map(d => d.submissionId).sort()).toEqual(['doc-2', 'record-10', 'record-9']);
    expect(out.filter(d => d.submissionId === 'record-9')[0]).toMatchObject({ verified: true, fromRecord: true });
    expect(urls.filter(u => u.indexOf(LISTS.myDocuments) >= 0)[0]).toContain("MemberId eq 'a@b.co'");
  });
  it('falls back silently to submissions when the mirror is missing, and never reads it without an e-mail', async () => {
    expect((await src({ [LISTS.documentSubmissions]: [sub], [LISTS.myDocuments]: new Error('404') }).listMyDocuments()).map(d => d.submissionId)).toEqual(['doc-1']);
    const urls: string[] = [];
    await src({ [LISTS.documentSubmissions]: [sub] }, urls, undefined, '').listMyDocuments();
    expect(urls.some(u => u.indexOf(LISTS.myDocuments) >= 0)).toBe(false);
  });
  it('maps a rejected record so it reads as not accepted', () => {
    expect(toMirrorDocument({ Id: 1, DocType: 'MD good standing', ExpiryDate: '2027-01-01', Status: 'Rejected', Verified: true })).toMatchObject({ verified: false, outcome: expect.stringMatching(/^Not accepted/) });
    expect(toMirrorDocument({ Id: 1, DocType: 'Unknown', ExpiryDate: '2027-01-01' })).toBeUndefined();
    expect(mergeDocuments([], [doc({})])).toHaveLength(1);
    // Flavors corrected the expiry: the record wins, the old submission does not hide it
    const mine = doc({ issueDate: '2026-06-01', expiryDate: '2027-06-01' });
    expect(mergeDocuments([{ ...mine, submissionId: 'record-1', fromRecord: true, expiryDate: '2026-12-01' }], [mine]).map(d => d.expiryDate)).toEqual(['2026-12-01']);
  });
});

describe('required documents', () => {
  const seven = ['County food permit', 'MD good standing', 'Liability insurance', 'Workers comp or waiver', 'Food safety manager', 'Food manager card', 'Food handler card'] as never[];
  it('one set for Home, Documents and the profile: the list\'s active rows; the bundled checklist only when the read failed', () => {
    const member = { planName: 'Emerging-10' };
    expect(requiredTypesFor(seven, member)).toEqual(seven);                          // the live list today: 7, on every screen
    expect(requiredDocs(seven).filter(d => d.type === 'Liability insurance')[0].label).toBe('Business Insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured');
    expect(requiredDocs(seven).filter(d => d.type === 'County food permit')[0]).toMatchObject({ section: 'A', label: 'County food permit' });
    expect(requiredTypesFor(undefined, member)).toHaveLength(10);                    // read failed: bundled Section A
    expect(requiredTypesFor(undefined, { planName: 'Mobile Kitchen-10' })).toHaveLength(12); // + Section B for a mobile kitchen
    expect(requiredTypesFor(['Vehicle registration'] as never[], member)).toEqual([]);   // Section B does not count for others
    expect(requiredTypesFor([], member)).toEqual([]);
    expect(requiredDocs(undefined)).toBe(ONB_DOCS);
  });
  it('reads Label, HelpText, AppliesTo and SortOrder from AvenueRequiredDocTypes; empty columns take the bundled wording', async () => {
    const urls: string[] = [];
    const listed = await src({ [LISTS.requiredDocTypes]: [
      { DocType: 'Menu', Label: 'Menu (PDF)', HelpText: 'Your menu.', SortOrder: 2 },
      { DocType: 'Floor plan', AppliesTo: 'Mobile kitchen only', SortOrder: 1 },
      { DocType: 'Liability insurance' },
      { DocType: 'Menu', Label: 'Duplicate' },
      { DocType: 'Not a type' }
    ] }, urls).listRequiredDocTypes();
    expect(urls[0]).toContain('Label,HelpText');
    expect(listed).toEqual([{ type: 'Floor plan', section: 'B' }, { type: 'Menu', label: 'Menu (PDF)', help: 'Your menu.' }, { type: 'Liability insurance' }]);
    const defs = requiredDocs(listed);
    expect(defs.map(d => [d.type, d.section, d.label])).toEqual([
      ['Floor plan', 'B', 'Labeled Floor Plan of Food Truck / Trailer'],
      ['Menu', 'A', 'Menu (PDF)'],
      ['Liability insurance', 'A', 'Business Insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured']]);
    expect(defs[1]).toMatchObject({ help: 'Your menu.', noExpiry: true });       // behaviour stays keyed to the type
    expect(requiredTypesFor(listed, { planName: 'Emerging-10' })).toEqual(['Menu', 'Liability insurance']);
    expect(requiredDocs([{ type: 'Liability insurance', section: 'B' }])[0].section).toBe('B');
  });
  it('falls back to the old select when the new columns are missing, and throws when the list cannot be read', async () => {
    let n = 0;
    const s = new AvenueReadSource('https://x', 'f1', () => (++n === 1 ? Promise.reject(new Error('400')) : Promise.resolve({ value: [{ DocType: 'Menu' }] })));
    expect(await s.listRequiredDocTypes()).toEqual([{ type: 'Menu' }]);
    await expect(src({ [LISTS.requiredDocTypes]: new Error('404') }).listRequiredDocTypes()).rejects.toThrow();
  });
  it('an in-date document with no verified mirror record is waiting, never current/verified', () => {
    const rows = requiredRows(['Permit' as never], [doc({ docType: 'Permit', expiryDate: '2027-06-01' })], '2026-11-23');
    expect(rows[0].state).toBe('waiting');
    const three = requiredRows(seven.slice(0, 3), seven.slice(0, 3).map(t => doc({ docType: t, expiryDate: '2027-06-01' })), '2026-11-23');
    expect(requiredSummary(three)).toMatchObject({ current: 0, waiting: 3 });
    expect(requiredRows(['Permit' as never], [doc({ docType: 'Permit', expiryDate: '2027-06-01', verified: true, fromRecord: true })], '2026-11-23')[0].state).toBe('current');
  });
  it('gives current / waiting / expiring (30-15-10) / expired / missing', () => {
    const today = '2026-11-23';
    const rows = requiredRows(seven, [
      doc({ docType: 'County food permit', expiryDate: '2027-06-01', verified: true }),
      doc({ docType: 'MD good standing', expiryDate: '2027-06-01', verified: false }),
      doc({ docType: 'Liability insurance', expiryDate: '2026-12-01' }),
      doc({ docType: 'Workers comp or waiver', expiryDate: '2026-12-20' }),
      doc({ docType: 'Food safety manager', expiryDate: '2026-11-01' }),
      doc({ docType: 'Food manager card', outcome: 'Not accepted: blurry' })
    ], today);
    expect(rows.map(r => r.state)).toEqual(['current', 'waiting', 'expiring', 'expiring', 'expired', 'missing', 'missing']);
    expect(rows[2]).toMatchObject({ daysLeft: 8, warn: 10 });
    expect(rows[3]).toMatchObject({ daysLeft: 27, warn: 30 });
    expect(rows[5].rejected).toBe(true);
    expect(requiredSummary(rows)).toEqual({ current: 1, waiting: 1, expiring: 2, expired: 1, missing: 2 });
  });
});

describe('check-in labels (A1)', () => {
  const b: IMyRequest = { requestId: 'staff-8154b356', space: 'Kitchen', equipmentIds: ['oven-1', 'stove-2'], startUtc: '2026-11-24T14:00:00Z', endUtc: '2026-11-24T18:00:00Z', cancelSent: false, cancelRequested: false };
  const h = { submissionId: 'chk-1', bookingId: 'staff-8154b356', kind: 'Entry' as const, createdUtc: '2026-11-20T15:00:00Z' };
  const res: IResource[] = [{ resourceId: 'oven-1', title: 'Convection Oven', kind: 'Equipment' }, { resourceId: 'stove-2', title: 'Range Stove #2', kind: 'Equipment' }, { resourceId: 'fryer-1', title: 'Fryer', kind: 'Equipment' }];
  it('shows date, time and equipment names (as My Reservations does), never the id', () => {
    const label = sentChecklistLabel(h, b, 'America/New_York', res);
    expect(label).toBe('Tue, Nov 24, 9:00 AM – 1:00 PM, Convection Oven, Range Stove #2');
    expect(sentChecklistLabel(h, { ...b, equipmentIds: [] }, 'America/New_York', res)).toMatch(/, Kitchen$/);
  });
  it('falls back to "Booking" and the day it was sent', () => {
    expect(sentChecklistLabel(h, undefined, 'America/New_York', res)).toBe('Reservation, sent Fri, Nov 20');
    expect(sentChecklistLabel({ ...h, createdUtc: undefined }, undefined, 'America/New_York', res)).toBe('Reservation');
  });
});

describe('support categories', () => {
  it('private event items come from the staff list, with the fee; the built-in items only when it cannot be read', async () => {
    const row = (o: object): object => ({ FacilityId: 'f1', AllowQuantity: true, FeeCents: null, ...o });
    expect(await src({ [LISTS.eventItems]: [
      row({ ItemId: 'linens', Title: 'Linens', ItemGroup: 'Equipment', FeeCents: 1500, SortOrder: 2 }), row({ ItemId: 'staff', Title: 'Event Staff', ItemGroup: 'Services', SortOrder: 1 }),
      row({ ItemId: 'x', Title: 'No group', ItemGroup: 'Other' }), row({ ItemId: 'linens', Title: 'Twice', ItemGroup: 'Equipment' }), row({ ItemId: 'far', Title: 'Elsewhere', ItemGroup: 'Equipment', FacilityId: 'f2' })
    ] }).listEventItems()).toEqual([
      { id: 'staff', group: 'Services', title: 'Event Staff', quantity: true, feeCents: undefined }, { id: 'linens', group: 'Equipment', title: 'Linens', quantity: true, feeCents: 1500 }
    ]);
    expect(await src({ [LISTS.eventItems]: [] }).listEventItems()).toEqual([]);
    expect(await src({ [LISTS.eventItems]: new Error('404') }).listEventItems()).toEqual(EVENT_ADD_ONS);
  });

  it('reads active categories in SortOrder and falls back to the built-in list when missing or empty', async () => {
    expect(await src({ [LISTS.supportCategories]: [{ Title: 'Plan change', SortOrder: 2 }, { Title: 'Kitchen', SortOrder: 1 }, { Title: 'Kitchen', SortOrder: 3 }] }).listSupportCategories()).toEqual(['Kitchen', 'Plan change']);
    expect(await src({ [LISTS.supportCategories]: [] }).listSupportCategories()).toEqual(SUPPORT_CATEGORIES);
    expect(await src({ [LISTS.supportCategories]: new Error('404') }).listSupportCategories()).toEqual(SUPPORT_CATEGORIES);
  });
  it('validates against the offered list', () => {
    const i = { facilityId: 'f', category: 'Plan change', subject: 'Change', body: 'Please move me up' };
    expect(validateSupport(i)).toEqual(['Choose what your message is about.']);
    expect(validateSupport(i, ['Plan change'])).toEqual([]);
  });
  it('reads attachments with $expand and still reads messages if the expand fails', async () => {
    const urls: string[] = [];
    const row = { Id: 1, MessageId: 'm1', Category: 'Retired one', Subject: 'S', AttachmentFiles: [{ FileName: 'a.png', ServerRelativeUrl: '/sites/x/a.png' }, { FileName: 'bad', ServerRelativeUrl: 'http://plain.example/x' }] };
    const out = await src({ [LISTS.supportMessages]: [row] }, urls).listMySupportMessages();
    expect(urls[0]).toContain('$expand=AttachmentFiles');
    expect(out[0]).toMatchObject({ category: 'Retired one', attachments: [{ name: 'a.png', url: '/sites/x/a.png' }] });
    let n = 0;
    const flaky = new AvenueReadSource('https://x', 'f1', url => (n++ === 0 ? Promise.reject(new Error('400')) : Promise.resolve({ value: [{ ...row, AttachmentFiles: undefined }] })));
    expect((await flaky.listMySupportMessages())[0].messageId).toBe('m1');
  });
});

describe('support attachments', () => {
  const f = (name: string, size: number = 1000): { name: string; size: number } => ({ name, size });
  it('limits count, size and type', () => {
    expect(validateAttachments([f('a.jpg'), f('b.PNG'), f('c.heic'), f('d.webp'), f('e.pdf')])).toEqual([]);
    expect(validateAttachments([1, 2, 3, 4, 5, 6].map(i => f(`${i}.jpg`)))).toEqual(['Attach up to 5 files.']);
    expect(validateAttachments([f('big.pdf', MAX_ATTACHMENT_BYTES + 1)])[0]).toMatch(/smaller than 10 MB/);
    expect(validateAttachments([f('x.exe')])[0]).toMatch(/photo .* or a PDF/);
    expect(validateAttachments([f('empty.png', 0)])).toHaveLength(1);
  });
  it('sends in three steps (item marked Uploading, each file, clear the mark) and without files in one', async () => {
    const calls: string[] = [];
    const w: IIntakeWriter = {
      add: async (l, i) => { calls.push(`add ${l} ${String(i.Outcome)}`); return 4; },
      attach: async (l, id, name) => { calls.push(`attach ${id} ${name}`); },
      update: async (l, id, fields) => { calls.push(`update ${id} ${JSON.stringify(fields)}`); }
    };
    const s = src({}, [], w);
    const input = { facilityId: 'f1', category: 'Billing', subject: 'Invoice', body: 'See attached' };
    const file = (name: string): Blob & { name: string } => Object.assign(new Blob(['x']), { name });
    await s.submitSupportMessage(input, 'msg-1', undefined, [file('My photo.jpg'), file('My photo.jpg'), file('scan.pdf')]);
    expect(calls).toEqual([`add ${LISTS.supportMessages} Uploading`, 'attach 4 My-photo.jpg', 'attach 4 My-photo-2.jpg', 'attach 4 scan.pdf', 'update 4 {"Outcome":null}']);
    calls.length = 0;
    await s.submitSupportMessage(input, 'msg-2');
    expect(calls).toEqual([`add ${LISTS.supportMessages} undefined`]);
    await expect(s.submitSupportMessage(input, 'msg-3', undefined, [file('virus.exe')])).rejects.toThrow(/or a PDF/);
  });
  it('derives the ticket status', () => {
    const m = (o: object): IMySupportMessage => ({ id: 1, messageId: 'm', threadId: 't', category: 'Billing', subject: 's', body: 'b', ...o });
    expect(threadStatus(groupThreads([m({})])[0])).toBe('Open');
    expect(threadStatus(groupThreads([m({ reply: 'Hi', outcome: 'Answered' })])[0])).toBe('Answered');
    expect(threadStatus(groupThreads([m({ reply: 'Hi', outcome: 'Closed by Flavors' })])[0])).toBe('Closed');
    expect(threadStatus(groupThreads([m({ outcome: 'Archived by Flavors' })])[0])).toBe('Archived');
    expect(threadStatus(groupThreads([m({ outcome: 'Uploading' })])[0])).toBe('Uploading');
  });
});

describe('bookings mirror (A2)', () => {
  const own = { RequestId: 'req-1', FacilityId: 'f1', Space: 'Kitchen', StartUtc: '2026-12-01T14:00:00Z', EndUtc: '2026-12-01T16:00:00Z', Outcome: 'Approved' };
  const staff = { BookingId: 'staff-1', FacilityId: 'f1', Space: 'Kitchen', EquipmentIds: 'oven-1', StartUtc: '2026-11-30T14:00:00Z', EndUtc: '2026-11-30T16:00:00Z', Status: 'Approved', MemberId: 'a@b.co' };
  it('adds bookings staff made for the member to listMyRequests, own rows winning on the same id', async () => {
    const urls: string[] = [];
    const out = await src({ [LISTS.requests]: [own, { RequestId: 'req-9', FacilityId: 'f1', CancelBookingId: 'staff-1' }],
      [LISTS.myBookings]: [staff, { ...staff, BookingId: 'req-1', Status: 'Pending' }, { ...staff, BookingId: 'other', FacilityId: 'f2' }] }, urls).listMyRequests();
    expect(out.map(r => r.requestId)).toEqual(['staff-1', 'req-1']);
    expect(out[0]).toMatchObject({ status: 'Approved', equipmentIds: ['oven-1'], cancelSent: true });
    expect(urls.filter(u => u.indexOf(LISTS.myBookings) >= 0)[0]).toContain("MemberId eq 'a@b.co'");
  });
  it('is unchanged when the mirror is missing or there is no e-mail', async () => {
    expect((await src({ [LISTS.requests]: [own], [LISTS.myBookings]: new Error('404') }).listMyRequests()).map(r => r.requestId)).toEqual(['req-1']);
    const urls: string[] = [];
    await src({ [LISTS.requests]: [own] }, urls, undefined, '').listMyRequests();
    expect(urls.length).toBe(1);
  });
  it('a mixed-case sign-in still finds its lower-cased mirror rows; a mirror-only staff booking is listed', async () => {
    const urls: string[] = [];
    const out = await src({ [LISTS.requests]: [], [LISTS.myBookings]: [{ ...staff, MemberId: 'tddadmin@x.co' }, { ...staff, BookingId: 'not-mine', MemberId: 'other@x.co' }] }, urls, undefined, 'TDDAdmin@x.co').listMyRequests();
    expect(out.map(r => r.requestId)).toEqual(['staff-1']);
    expect(out[0].status).toBe('Approved');
    expect(urls.filter(u => u.indexOf(LISTS.myBookings) >= 0)[0]).toContain("(MemberId eq 'tddadmin@x.co' or MemberId eq 'TDDAdmin@x.co')");
  });
  it('audit 8 Dec 2026: a mirror row "Cancelled (hours kept)" is Cancelled with the hours kept, not waiting', async () => {
    const out = await src({ [LISTS.requests]: [], [LISTS.myBookings]: [{ ...staff, Status: 'Cancelled (hours kept)' }] }).listMyRequests();
    expect(out[0]).toMatchObject({ status: 'Cancelled', hoursKept: true });
  });
  it('merge helper de-duplicates mirror rows', () => {
    const r = (id: string): IMyRequest => ({ requestId: id, space: 'Kitchen', startUtc: 'a', endUtc: 'b', cancelSent: false, cancelRequested: false });
    expect(mergeMirrorBookings([r('a')], [r('a'), r('b'), r('b')]).map(x => x.requestId)).toEqual(['a', 'b']);
  });
});

describe('member e-mail case and hours ledger (bug 1, 30 Nov)', () => {
  it('filters MemberId by the lower-cased address, and also the sign-in spelling when it differs', () => {
    expect(memberIdFilter('a@b.co')).toBe(" and MemberId eq 'a@b.co'");
    expect(memberIdFilter(' TDDAdmin@X.co ')).toBe(" and (MemberId eq 'tddadmin@x.co' or MemberId eq 'TDDAdmin@X.co')");
  });
  it('documents, membership and invoices use the case-tolerant filter', async () => {
    const urls: string[] = [];
    const s = src({ [LISTS.myMembership]: [{ MemberId: 'tddadmin@x.co', PlanId: 'p1', Status: 'Active' }], [LISTS.plans]: [{ PlanId: 'p1', Title: 'P', MonthlyHours: 10 }],
      [LISTS.myHours]: [{ HoursKey: 'tddadmin@x.co|2026-11', Period: '2026-11', UsedHours: 1.5 }, { HoursKey: 'someone@x.co|2026-11', Period: '2026-11', UsedHours: 9 }] }, urls, undefined, 'TDDAdmin@x.co');
    const m = await s.getMyMembership('TDDAdmin@x.co');
    await s.listMyDocuments();
    await s.listMyInvoices('TDDAdmin@x.co');
    expect(m?.hoursByPeriod).toEqual({ '2026-11': 1.5 });
    expect(urls.filter(u => u.indexOf(LISTS.myHours) >= 0)[0]).toContain("startswith(HoursKey,'tddadmin@x.co|')");
    for (const list of [LISTS.myMembership, LISTS.myDocuments, LISTS.invoices]) {
      expect(urls.filter(u => u.indexOf(list) >= 0)[0]).toContain("(MemberId eq 'tddadmin@x.co' or MemberId eq 'TDDAdmin@x.co')");
    }
  });
  it('20 Dec 2026 (#7): the same Stripe invoice written twice is listed once', async () => {
    const inv = { InvoiceId: 'in_1', MemberId: 'a@b.co', Status: 'open', AmountDueCents: 80000, AmountPaidCents: 0, PeriodStart: '2026-12-01' };
    const out = await src({ [LISTS.invoices]: [inv, { ...inv, AmountDueCents: 82400 }, { ...inv, InvoiceId: 'in_2', Kind: 'Overage' }] }).listMyInvoices('a@b.co');
    expect(out.map(i => i.invoiceId)).toEqual(['in_1', 'in_2']);
    expect(out[0].amountDueCents).toBe(82400);
  });
  it('a missing hours mirror leaves membership as it was', async () => {
    const m = await src({ [LISTS.myMembership]: [{ MemberId: 'a@b.co', Status: 'Active' }], [LISTS.myHours]: new Error('404') }).getMyMembership('a@b.co');
    expect(m).toBeDefined();
    expect(m && 'hoursByPeriod' in m).toBe(false);
    expect(toHoursByPeriod([{ HoursKey: 'x', Period: 'bad', UsedHours: 1 }], 'a@b.co')).toBeUndefined();
  });
  it('hours used: the ledger figure for the facility-local month, else the approved bookings', () => {
    const tz = 'America/New_York';
    const approved: IMyRequest = { requestId: 'r', space: 'Kitchen', startUtc: '2026-11-10T15:00:00Z', endUtc: '2026-11-10T17:00:00Z', cancelSent: false, cancelRequested: false, status: 'Approved' };
    const nov = new Date('2026-11-30T15:00:00Z');
    expect(hoursUsed([], tz, nov, { '2026-11': 1.5 })).toBe(1.5);                   // staff booking: in the ledger, not in own requests
    expect(hoursUsed([approved], tz, nov, undefined)).toBe(2);
    expect(hoursUsed([approved], tz, nov, { '2026-10': 4 })).toBe(2);                // no ledger row for this month: bookings
    // 1 Dec 02:00 UTC is still 30 Nov in New York: November's figure.
    expect(hoursUsed([], tz, new Date('2026-12-01T02:00:00Z'), { '2026-11': 1.5, '2026-12': 3 })).toBe(1.5);
  });
  it('the Book page names the booking\'s month when it is not the current facility-local month', () => {
    const tz = 'America/New_York';
    const now = Date.parse('2026-11-30T15:00:00Z');
    expect(monthPhrase('2026-11-30T20:00:00Z', now, tz)).toBe('this month');
    expect(monthPhrase('2026-12-01T02:00:00Z', now, tz)).toBe('this month');      // 30 Nov 21:00 local
    expect(monthPhrase('2026-12-03T15:00:00Z', now, tz)).toBe('in December');
    expect(monthPhrase('2027-01-05T15:00:00Z', now, tz)).toBe('in January 2027');
  });
});

describe('parseAnswers (View Response)', () => {
  it('reads the Answers text of a check-in item, and nothing else', async () => {
    expect(parseAnswers('[{"q":"Fever?","a":"No"},{"q":"Signed","a":"Info","v":"Ana"}]')).toEqual([{ q: 'Fever?', a: 'No' }, { q: 'Signed', a: 'Info', v: 'Ana' }]);
    expect(parseAnswers('not json')).toBeUndefined();
    expect(parseAnswers(undefined)).toBeUndefined();
  });
});

describe('plans from AvenuePlans (sheet prices only as the marked fallback)', () => {
  it('offers the list\'s open priced plans with the list\'s own values; an unpriced row is not offered', async () => {
    const out = await src({ [LISTS.plans]: [
      { PlanId: 'emerging-10', Title: 'Emerging 10', MonthlyHours: 12, ExtraHourRate: 70, PriceCents: 99900, PlanGroup: 'Emerging', OpenToNew: true },
      { PlanId: 'emerging-20', Title: 'Emerging 20', MonthlyHours: 20, PlanGroup: 'Emerging', OpenToNew: true }
    ] }).listPlans();
    expect(out).toEqual([{ planId: 'emerging-10', name: 'Emerging 10', group: 'Emerging', monthlyHours: 12, extraHourRate: 70, priceCents: 99900, cardPriceCents: 99900, openToNew: true }]);
  });
  it('uses the client sheet plans only when the read fails or no open priced plan is listed', async () => {
    const failed = await src({ [LISTS.plans]: new Error('500') }).listPlans();
    const empty = await src({ [LISTS.plans]: [{ PlanId: 'emerging-20', Title: 'Emerging 20', OpenToNew: true }] }).listPlans();
    expect(failed.length).toBeGreaterThan(0);
    expect(empty.map(p => p.planId)).toEqual(failed.map(p => p.planId));
    expect(failed.filter(p => p.planId === 'emerging-10')[0].priceCents).toBe(80000);
  });
  it('reads the member\'s plan prices from its AvenuePlans row', async () => {
    const m = await src({ [LISTS.myMembership]: [{ MemberId: 'a@b.co', PlanId: 'legacy-launch', Status: 'Active' }],
      [LISTS.plans]: [{ PlanId: 'legacy-launch', Title: 'Legacy-Launch', MonthlyHours: 5, PriceCents: 45000 }] }).getMyMembership('a@b.co');
    expect([m?.planPriceCents, m?.planCardPriceCents]).toEqual([45000, 45000]);
  });
});
