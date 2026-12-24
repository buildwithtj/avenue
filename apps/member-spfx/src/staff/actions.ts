// Every write the staff portal makes, ported one for one from the Power Apps formulas (apps/staff-powerapps). No UI here, so each can be tested.
// A decision reads the list again first: two people can have the same request open.
import type { StaffStore } from './store';
import type { ILists, ListName, IAvenueApplicants, IAvenueBookings, IAvenueChecklistQuestions, IAvenueEventCases, IAvenueHoursLedger, IAvenueMembers, IAvenueNoticeDrafts, IAvenueNotices, IAvenueStaffChecklistItems, IAvenueStaffChecklistRuns, IAvenueStorageCases, IAvenueSupportCases, IAvenueComplianceCases, IAvenueMemberDocuments } from './schema.generated';
import { type Booking, approval, conflicts, ids, isWhole, overlaps } from './rules';
import { dateTime, dayOf, time, today } from './format';

export interface IWho { store: StaffStore; me: { email: string } }
export const uid = (): string => (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const now = (): string => new Date().toISOString();
const low = (s: string | null | undefined): string => (s || '').trim().toLowerCase();
export const stamp = (me: { email: string }): string => ` (${me.email}, ${dateTime(now())})`;
const addLine = (old: string | null | undefined, line: string): string => `${old || ''}\n${line}`.trim();
export const isEmail = (s: string): boolean => /^[^\s@"]+@[^\s@'"]+\.[^\s@'"]+$/.test(s.trim());
/** Whole number in a range, or empty. */
export const whole = (s: string, min: number, max: number): boolean => !s.trim() || (/^\d+$/.test(s.trim()) && Number(s) >= min && Number(s) <= max);
export const numOrNull = (s: string): number | null => (s.trim() ? Number(s) : null);
export const cents = (s: string): number => Math.round(Number(s) * 100);

/** The row as it is on the site now; refuses when somebody else has changed what this decision is about. */
async function current<K extends ListName>(w: IWho, list: K, id: number, ok: (r: ILists[K]) => boolean): Promise<ILists[K]> {
  const row: ILists[K] | undefined = (await w.store.fresh(list)).filter(r => r.Id === id)[0];
  if (!row) { throw new Error('This record is no longer there.'); }
  if (!ok(row)) { throw new Error('This was already changed by somebody else. The latest is shown now.'); }
  return row;
}

// ---- reservations ----
const decided = (w: IWho): Partial<IAvenueBookings> => ({ DecidedBy: w.me.email, DecidedAt: now() });

export async function approveBooking(w: IWho, b: Booking, note: string): Promise<void> {
  const [all, eq] = await Promise.all([w.store.fresh('AvenueBookings'), w.store.fresh('AvenueEquipment')]);
  const row: Booking | undefined = all.filter(x => x.Id === b.Id)[0];
  if (!row || row.Status !== 'Pending') { throw new Error('This request was already decided.'); }
  if (row.CancelRequestedAt) { throw new Error('The member asked to withdraw this request.'); }
  const a = approval(row, all, eq, Date.now());
  if (!a.ok) { throw new Error(a.why); }
  await w.store.update('AvenueBookings', b.Id, { Status: 'Approved', ...decided(w), OverlapNote: note, EquipmentIds: a.equipmentIds });
}
export async function declineBooking(w: IWho, b: Booking, note: string): Promise<void> {
  await current(w, 'AvenueBookings', b.Id, r => r.Status === 'Pending');
  await w.store.update('AvenueBookings', b.Id, { Status: 'Declined', ...decided(w), OverlapNote: note });
}
export async function withdrawBooking(w: IWho, b: Booking, note: string): Promise<void> {
  await current(w, 'AvenueBookings', b.Id, r => r.Status === 'Pending');
  await w.store.update('AvenueBookings', b.Id, { Status: 'Cancelled', CancelRequestedAt: null, ...decided(w), OverlapNote: note.trim() || 'Withdrawn at the member\'s request' });
}
const approved = (r: IAvenueBookings): boolean => r.Status === 'Approved';
export async function cancelBooking(w: IWho, b: Booking, note: string): Promise<void> {
  await current(w, 'AvenueBookings', b.Id, approved);
  await w.store.update('AvenueBookings', b.Id, { Status: 'Cancelled', ...decided(w), OverlapNote: note });
}
export async function cancelKeepHours(w: IWho, b: Booking, note: string): Promise<void> {
  if (!note.trim()) { throw new Error('Write the reason for the member in the note first.'); }
  await current(w, 'AvenueBookings', b.Id, approved);
  await w.store.update('AvenueBookings', b.Id, { Status: 'Cancelled (hours kept)', CancelRequestedAt: null, ...decided(w), OverlapNote: note.trim() });
}
export async function creditNoShow(w: IWho, b: Booking, note: string): Promise<void> {
  await current(w, 'AvenueBookings', b.Id, approved);
  await w.store.update('AvenueBookings', b.Id, { Status: 'No-show credited', ...decided(w), OverlapNote: note });
}
export async function keepBooking(w: IWho, b: Booking, note: string): Promise<void> {
  if (!note.trim()) { throw new Error('Write the reason for the member in the note first.'); }
  await current(w, 'AvenueBookings', b.Id, approved);
  await w.store.update('AvenueBookings', b.Id, { CancelRequestedAt: null, OverlapNote: note.trim() });
}
export async function adjustDeparture(w: IWho, b: Booking, endUtc: string, why: string): Promise<void> {
  if (!why.trim()) { throw new Error('Write the reason for the change.'); }
  if (!(Date.parse(endUtc) > Date.parse(b.StartUtc || ''))) { throw new Error('The departure must be after the start.'); }
  const row: Booking = await current(w, 'AvenueBookings', b.Id, approved);
  await w.store.update('AvenueBookings', b.Id, { ActualEndUtc: endUtc, OverlapNote: addLine(row.OverlapNote, `Departure corrected to ${time(endUtc)} by ${w.me.email}: ${why.trim()}`) });
}
/** Approved reservations in the added time (any equipment). */
export const extensionOverlaps = (b: Booking, endUtc: string, all: Booking[]): Booking[] => all.filter(o => o.Status === 'Approved' && o.BookingId !== b.BookingId && overlaps(b.EndUtc || '', endUtc, o));
export async function extendBooking(w: IWho, b: Booking, endUtc: string): Promise<void> {
  if (!(Date.parse(endUtc) > Date.parse(b.EndUtc || ''))) { throw new Error('The new end must be after the reserved end.'); }
  const all: Booking[] = await w.store.fresh('AvenueBookings');
  const row: Booking | undefined = all.filter(x => x.Id === b.Id)[0];
  if (!row || row.Status !== 'Approved') { throw new Error('This reservation is no longer approved.'); }
  if (row.ExtensionDecision === 'Pending') { throw new Error('A member request for this reservation is waiting. Decide it first.'); }
  await w.store.update('AvenueBookings', b.Id, {
    ExtensionTo: endUtc, ExtensionRequestedAt: now(), ExtensionRequestId: `staff-${uid()}`,
    ExtensionConflict: extensionOverlaps(row, endUtc, all).length ? 'Extended by staff over an overlapping reservation' : 'No other approved reservation in the Additional Hours',
    ExtensionDecision: 'Approved', ExtendedBy: w.me.email, ExtendedAt: now()
  });
}
export async function decideExtension(w: IWho, b: Booking, yes: boolean): Promise<void> {
  await current(w, 'AvenueBookings', b.Id, r => r.Status === 'Approved' && r.ExtensionDecision === 'Pending');
  await w.store.update('AvenueBookings', b.Id, { ExtensionDecision: yes ? 'Approved' : 'Declined', ExtendedBy: w.me.email, ExtendedAt: now() });
}

export interface IReserve { memberId: string; space: string; startUtc: string; endUtc: string; equipment: string[]; people: string; note: string }
/** Why this reservation cannot be sent; '' when it can. The flow checks the same things again. */
export function reserveProblem(r: IReserve, all: Booking[], docs: IAvenueMemberDocuments[], overrides: { MemberId?: string | null; Active?: boolean | null }[], names: (b: { EquipmentIds: string }) => string, member: (id: string | null | undefined) => string, nowMs: number): string {
  if (!r.memberId) { return 'Choose a member.'; }
  if (!r.startUtc || !r.endUtc) { return 'Choose the date, start and end.'; }
  if (Date.parse(r.endUtc) <= Date.parse(r.startUtc)) { return 'The end must be after the start.'; }
  if (Date.parse(r.startUtc) < nowMs) { return 'The start is in the past.'; }
  if (r.space === 'Kitchen' && !r.equipment.length) { return 'Choose the equipment.'; }
  if (r.space === 'Dining' && !(Number(r.people) > 0)) { return 'Enter how many people.'; }
  const hit: Booking[] = r.space === 'Kitchen' ? conflicts(all, r.startUtc, r.endUtc, r.equipment) : [];
  if (hit.length) {
    const c: Booking = hit[0];
    return `${names({ EquipmentIds: ids(c).filter(i => r.equipment.indexOf(i) >= 0).join(';') })} is reserved by ${member(c.MemberId)} until ${time(c.EndUtc)}${hit.length > 1 ? ` (and ${hit.length - 1} more)` : ''}. Choose another time or unit.`;
  }
  const m: string = low(r.memberId);
  if (docs.some(d => low(d.MemberId) === m && d.DocStatus === 'Expired' && !d.SupersededBy) && !overrides.some(o => low(o.MemberId) === m && o.Active)) {
    return 'This member has an expired document that has not been renewed. Only the owner can override.';
  }
  return '';
}
type Problem = (all: Booking[], docs: IAvenueMemberDocuments[], overrides: ILists['AvenueComplianceOverrides'][]) => string;
/** Goes through the same checks as a member's own request; returns the request id to follow. `RequestId` belongs to one filled form: pressing again after a lost answer sends nothing twice. */
export async function reserveForMember(w: IWho, r: IReserve, problem: Problem, RequestId: string = `staff-${uid()}`): Promise<string> {
  const [all, docs, ov, sent] = await Promise.all([w.store.fresh('AvenueBookings'), w.store.fresh('AvenueMemberDocuments'), w.store.fresh('AvenueComplianceOverrides'), w.store.fresh('AvenueBookingRequests')]);
  if (sent.some(x => x.RequestId === RequestId)) { return RequestId; }
  const why: string = problem(all, docs, ov); if (why) { throw new Error(why); }
  await w.store.add('AvenueBookingRequests', {
    Title: 'Staff reservation', RequestId, Space: r.space, EquipmentIds: r.space === 'Kitchen' ? r.equipment.join(';') : '',
    PeopleCount: r.space === 'Dining' ? Number(r.people) : null, StartUtc: r.startUtc, EndUtc: r.endUtc, OnBehalfOf: low(r.memberId), StaffNote: r.note.trim()
  });
  return RequestId;
}
export const wholeText = (s: string | null | undefined): string => (isWhole(s) ? 'Entire facility' : s === 'Dining' ? 'Dining Room' : s || '');

// ---- check-ins ----
export const logOutreach = (w: IWho, b: Booking, kind: 'Entry' | 'Exit', note: string): Promise<void> => w.store.update('AvenueBookings', b.Id, kind === 'Entry'
  ? { OutreachAt: now(), OutreachBy: w.me.email, OutreachNote: note.trim() } : { ExitOutreachAt: now(), ExitOutreachBy: w.me.email, ExitOutreachNote: note.trim() });
export const resolveCheckIn = (w: IWho, id: number, note: string): Promise<void> => w.store.update('AvenueCheckIns', id, { ResolvedAt: now(), ResolvedBy: w.me.email, ResolutionNote: note.trim() });
export const reviewEventChecklist = (w: IWho, id: number, note: string): Promise<void> => w.store.update('AvenueEventChecklists', id, { ReviewedAt: now(), ReviewedBy: w.me.email, ReviewNote: note.trim() });
export const reviewHaccp = (w: IWho, id: number, accept: boolean, note: string): Promise<void> => w.store.update('AvenueHaccpAnswers', id, { ReviewStatus: accept ? 'Accepted' : 'Returned', ReviewedBy: w.me.email, ReviewedAt: now(), ReviewNote: note.trim() });

export interface IRunStart { member?: IAvenueMembers; facilityStatus?: string; onSite?: string; prior?: boolean; incidents?: boolean }
export async function startRun(w: IWho, key: 'KOS' | 'FoodCompliance', s: IRunStart): Promise<number> {
  const RunId: string = `${key === 'KOS' ? 'kos' : 'fc'}-${uid()}`;
  const open = (await w.store.fresh('AvenueStaffChecklistRuns')).some(r => r.ChecklistKey === key && r.RunDay === today() && r.Status === 'Open' && (key === 'KOS' || low(r.OperatorMemberId) === low(s.member?.MemberId)));
  if (open) { throw new Error('Today\'s run is already open.'); }
  return w.store.add('AvenueStaffChecklistRuns', {
    Title: RunId, RunId, ChecklistKey: key, RunDay: today(), StaffEmail: w.me.email, Status: 'Open',
    ...(key === 'KOS' ? { FacilityStatus: s.facilityStatus, MembersOnSite: (s.onSite || '').trim(), PriorOpenIssues: !!s.prior, IncidentLogReviewed: !!s.incidents }
      : { OperatorMemberId: low(s.member?.MemberId), OperatorName: s.member?.BusinessName })
  });
}
/** Only this run's answers are read: the whole list grows by a hundred rows a day. */
export const runAnswers = (runId: string | null | undefined): string => `RunId eq '${(runId || '').replace(/'/g, "''")}'`;
export async function answerItem(w: IWho, run: IAvenueStaffChecklistRuns, item: IAvenueStaffChecklistItems, answer: string, value: string): Promise<void> {
  await current(w, 'AvenueStaffChecklistRuns', run.Id, r => r.Status === 'Open');
  // Somebody else may have answered it since this screen was read: one row per item.
  const old = (await w.store.fresh('AvenueStaffChecklistAnswers', runAnswers(run.RunId))).filter(a => a.RunId === run.RunId && a.ItemKey === item.ItemKey)[0];
  const f: Partial<ILists['AvenueStaffChecklistAnswers']> = { Title: `${run.RunId}|${item.ItemKey}`, RunId: run.RunId, ItemKey: item.ItemKey, Section: item.Section, Critical: !!item.Critical, Answer: answer, Value: value.trim(), AnsweredBy: w.me.email, AnsweredAt: now() };
  if (old) { await w.store.update('AvenueStaffChecklistAnswers', old.Id, f); } else { await w.store.add('AvenueStaffChecklistAnswers', f); }
}
export const badAnswer = (a: string | null | undefined): boolean => a === 'No' || a === 'Fail' || a === 'NC';
export const CLEARED: string = 'Cleared to operate';
/** Why a run cannot be signed off; '' when it can. */
export function signOffProblem(items: number, answers: { Answer?: string | null; Critical?: boolean | null }[], result: string, notes: string, needResult: boolean = true): string {
  const bad = answers.filter(a => badAnswer(a.Answer));
  return !items || answers.length < items ? `Answer every item first: ${answers.length} of ${items} done.` : needResult && !result ? 'Choose the result.'
    : bad.some(a => a.Critical) && result === CLEARED ? 'A critical finding cannot be Cleared to operate.' : bad.length && !notes.trim() ? 'Write notes about the findings.' : '';
}
type RunAnswer = ILists['AvenueStaffChecklistAnswers'];
/** One answer per item of the checklist as it is now: a doubled row or a retired item never counts. */
export const liveAnswers = (items: IAvenueStaffChecklistItems[], answers: RunAnswer[]): RunAnswer[] => items.map(i => answers.filter(a => a.ItemKey === i.ItemKey)[0]).filter(a => !!a);
export const runItems = (r: IAvenueStaffChecklistRuns, all: IAvenueStaffChecklistItems[]): IAvenueStaffChecklistItems[] => all.filter(i => i.ChecklistKey === r.ChecklistKey && i.Active).sort((x, y) => (x.SortOrder || 0) - (y.SortOrder || 0));
export async function signOff(w: IWho, run: IAvenueStaffChecklistRuns, result: string, notes: string): Promise<void> {
  await current(w, 'AvenueStaffChecklistRuns', run.Id, r => r.Status === 'Open');
  const items = runItems(run, await w.store.fresh('AvenueStaffChecklistItems'));
  const answers = liveAnswers(items, (await w.store.fresh('AvenueStaffChecklistAnswers', runAnswers(run.RunId))).filter(a => a.RunId === run.RunId));
  const why: string = signOffProblem(items.length, answers, result, notes, run.ChecklistKey !== 'KOS'); if (why) { throw new Error(why); }
  await w.store.update('AvenueStaffChecklistRuns', run.Id, {
    Status: 'Signed off', ...(result ? { Result: result } : {}), Notes: notes.trim(), IssueCount: answers.filter(a => badAnswer(a.Answer)).length, CriticalCount: answers.filter(a => badAnswer(a.Answer) && a.Critical).length, SignedOffBy: w.me.email, SignedOffAt: now()
  });
}

// ---- members ----
export interface IMemberEdit { business: string; plan: string; day: string; status: string; reason: string }
export async function saveMember(w: IWho, m: IAvenueMembers, e: IMemberEdit): Promise<void> {
  if (!e.business.trim()) { throw new Error('Enter the business name.'); }
  if (!whole(e.day, 1, 15)) { throw new Error('Payment due day must be a whole number from 1 to 15.'); }
  if (e.status !== m.Status && !e.reason.trim()) { throw new Error('Write the reason for the status change.'); }
  // Only what was changed here is written: a status a flow changed meanwhile (paid, deactivated) is never put back.
  const day: number | null = numOrNull(e.day);
  await w.store.update('AvenueMembers', m.Id, {
    ...(e.business.trim() !== (m.BusinessName || '') ? { Title: e.business.trim().slice(0, 255), BusinessName: e.business.trim() } : {}),
    ...(e.plan && e.plan !== m.PlanId ? { PlanId: e.plan } : {}), ...(day !== (m.CollectionDay ?? null) ? { CollectionDay: day } : {}), ...(e.status !== m.Status ? { Status: e.status } : {}),
    ...(e.reason.trim() ? { ChangeReason: e.reason.trim() + stamp(w.me) } : {})
  });
}
export async function addMember(w: IWho, business: string, email: string, plan: string = '', day: string = ''): Promise<number> {
  if (!whole(day, 1, 15)) { throw new Error('Payment due day must be a whole number from 1 to 15.'); }
  if (!business.trim() || !isEmail(email)) { throw new Error('Enter a business name and a valid e-mail.'); }
  if ((await w.store.fresh('AvenueMembers')).some(m => low(m.MemberId) === low(email))) { throw new Error('This e-mail is already a member.'); }
  return w.store.add('AvenueMembers', { Title: business.trim().slice(0, 255), MemberId: low(email), BusinessName: business.trim(), ...(plan ? { PlanId: plan } : {}), ...(day.trim() ? { CollectionDay: Number(day) } : {}), Status: 'Onboarding', ChangeReason: `Added by staff${stamp(w.me)}` });
}
const hostRequest = (w: IWho, Kind: string, id: string, payload: Record<string, unknown>): Promise<number> => w.store.add('AvenueHostRequests', { Title: Kind, RequestId: id, Kind, Payload: JSON.stringify(payload) });
const FAILED: RegExp = /^(Error|Refused|Try again)/i;
/** Asks the server once for one thing. An earlier request that is waiting or done is followed instead of sent again; only a failed one is followed by a new one. Returns the id to follow. */
async function askOnce(w: IWho, Kind: string, id: string, payload: Record<string, unknown>): Promise<string> {
  const old = (await w.store.fresh('AvenueHostRequests')).filter(r => r.RequestId === id || (r.RequestId || '').indexOf(`${id}.`) === 0);
  const good = old.filter(r => !FAILED.test(r.Outcome || ''))[0]; if (good) { return good.RequestId || id; }
  const rid: string = old.length ? `${id}.${old.length + 1}` : id;
  await hostRequest(w, Kind, rid, payload);
  return rid;
}
/** What is still ahead for a member: cancelled when they are deactivated. */
export const futureOf = (all: Booking[], memberId: string | null | undefined, nowMs: number = Date.now()): Booking[] => all.filter(b => low(b.MemberId) === low(memberId) && Date.parse(b.StartUtc || '') > nowMs && (b.Status === 'Approved' || b.Status === 'Pending'));
export interface IDeactivated { cancelled: number; left: number; request: string; problem: string }
/** Sets the member Inactive, cancels future reservations (hours return), ends the Stripe subscription at the end of the paid period. One failed step never stops the others; pressing again finishes what is left. */
export async function deactivateMember(w: IWho, m: IAvenueMembers, reason: string): Promise<IDeactivated> {
  if (!reason.trim() && m.Status !== 'Inactive') { throw new Error('Write the reason first.'); }
  const all: Booking[] = await w.store.fresh('AvenueBookings');
  if (m.Status !== 'Inactive') { await w.store.update('AvenueMembers', m.Id, { Status: 'Inactive', ChangeReason: reason.trim() + stamp(w.me) }); }
  const future: Booking[] = futureOf(all, m.MemberId); const r: IDeactivated = { cancelled: 0, left: 0, request: '', problem: '' };
  for (const b of future) {
    try { await w.store.update('AvenueBookings', b.Id, { Status: 'Cancelled', ...decided(w), OverlapNote: 'Cancelled because the membership was deactivated.' }); r.cancelled++; }
    catch (x) { r.left++; r.problem = (x as Error).message; }
  }
  if (m.SubscriptionId) { try { r.request = await askOnce(w, 'CancelSubscription', `cancel-${m.SubscriptionId}`, { memberEmail: m.MemberId }); } catch (x) { r.problem = `The subscription was not cancelled: ${(x as Error).message}`; } }
  return r;
}
export const liftOverdue = (w: IWho, m: IAvenueMembers): Promise<void> => w.store.update('AvenueMembers', m.Id, { PaymentStatus: 'OwnerOverride', ChangeReason: `Overdue reservation block lifted by ${w.me.email}, ${dateTime(now())}` });
const ledger = (w: IWho, memberId: string, period: string, hours: number, note: string, id: string = `adj-${uid()}`): Promise<number> => {
  return w.store.add('AvenueHoursLedger', { Title: 'Adjustment', EntryId: id, ChargeKey: id, MemberId: low(memberId), BookingId: '', Period: period, Hours: hours, Reason: 'Adjustment', Note: `${note} (by ${w.me.email})` });
};
/** Already given back: by its own counter-entry, or by an older one that names it in its note. */
export const reversed = (r: IAvenueHoursLedger, all: IAvenueHoursLedger[]): boolean => all.some(x => x.EntryId === `rev-${r.EntryId}` || (x.Note || '').indexOf(`Reverses ${r.EntryId}:`) === 0);
export async function reverseHours(w: IWho, r: IAvenueHoursLedger, why: string): Promise<number> {
  if (reversed(r, await w.store.fresh('AvenueHoursLedger'))) { throw new Error('This entry was already reversed.'); }
  return ledger(w, r.MemberId || '', r.Period || '', -(r.Hours || 0), `Reverses ${r.EntryId}: ${why.trim()}`, `rev-${r.EntryId}`);
}
export const adjustHours = (w: IWho, memberId: string, hours: number, why: string): Promise<number> => ledger(w, memberId, today().slice(0, 7), hours, why.trim());
export const requestReset = (w: IWho, memberId: string): Promise<number> => w.store.add('AvenueResetRequests', { Title: `reset-${uid()}`, MemberId: low(memberId) });

// ---- documents ----
export const verifyDocument = (w: IWho, id: number, yes: boolean): Promise<void> => w.store.update('AvenueMemberDocuments', id, yes
  ? { Verified: true, VerifiedBy: w.me.email, VerifiedAt: now(), RejectedAt: null, RejectedBy: '', RejectedReason: '' } : { Verified: false });
export const rejectDocument = (w: IWho, id: number, reason: string): Promise<void> => w.store.update('AvenueMemberDocuments', id, { Verified: false, RejectedAt: now(), RejectedBy: w.me.email, RejectedReason: reason.trim() });
export const MAX_FILES: number = 5; export const MAX_MB: number = 10;
export const fileProblem = (files: File[]): string => (!files.length ? 'Choose the file.' : files.length > MAX_FILES ? `At most ${MAX_FILES} files.`
  : files.some(f => f.size > MAX_MB * 1048576) ? `Each file must be ${MAX_MB} MB or smaller.` : files.some(f => !/\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name)) ? 'Use a PDF or a photo.' : '');
/** The flow files it for the member once Outcome is cleared, so the files are attached first. A failed upload is marked and ignored by the flow. */
export const uploadProblem = (type: string, issue: string, expiry: string, files: File[]): string => (!type ? 'Choose the document.' : !issue ? 'Choose the issue date.' : !expiry ? 'Choose the expiry date.' : expiry <= issue ? 'The expiry must be after the issue date.' : fileProblem(files));
/** Returns the submission id, to follow the flow's answer. */
export async function uploadDocument(w: IWho, memberId: string, type: string, issue: string, expiry: string, files: File[]): Promise<string> {
  const problem: string = uploadProblem(type, issue, expiry, files);
  if (problem) { throw new Error(problem); }
  const sid: string = `staff-doc-${uid()}`;
  const id: number = await w.store.add('AvenueDocumentSubmissions', { Title: sid, SubmissionId: sid, DocType: type, IssueDate: `${issue}T12:00:00Z`, ExpiryDate: `${expiry}T12:00:00Z`, OnBehalfOf: low(memberId), Outcome: 'Uploading' });
  try { for (const f of files) { await w.store.attach('AvenueDocumentSubmissions', id, f); } await w.store.update('AvenueDocumentSubmissions', id, { Outcome: '' }); }
  catch (x) { await w.store.update('AvenueDocumentSubmissions', id, { Outcome: 'Cancelled by staff' }).catch(() => undefined); throw x; }
  return sid;
}
export type CaseMove = 'Cleared' | 'More information' | 'Hold' | 'Released';
export async function moveCase(w: IWho, c: IAvenueComplianceCases, to: CaseMove, message: string): Promise<void> {
  if ((to === 'More information' || to === 'Hold') && !message.trim()) { throw new Error('Write a message the member will see.'); }
  await w.store.update('AvenueComplianceCases', c.Id, { Status: to, StaffMessage: message.trim(), Active: to === 'Hold' });
}
export async function placeHold(w: IWho, memberId: string, why: string): Promise<void> {
  if (!memberId || !why.trim()) { throw new Error('Choose the member and write a reason.'); }
  await w.store.add('AvenueComplianceCases', { Title: 'Hold', MemberId: low(memberId), Reason: 'Placed by staff', Status: 'Hold', StaffMessage: why.trim(), Active: true });
}
export async function grantOverride(w: IWho, memberId: string, why: string): Promise<void> {
  if (!memberId || !why.trim()) { throw new Error('Choose the member and write a reason.'); }
  await w.store.add('AvenueComplianceOverrides', { Title: 'Override', MemberId: low(memberId), Reason: why.trim(), Active: true });
}

// ---- applications ----
export type Stage = 'PaymentPending' | 'Paid' | 'InviteNeeded' | 'Onboarding' | 'Active' | 'Rejected' | 'Expired';
export const stageOf = (a: IAvenueApplicants, nowMs: number = Date.now()): Stage => (a.Stage === 'PaymentPending' && a.ExpiresAt && Date.parse(a.ExpiresAt) < nowMs ? 'Expired' : a.Stage as Stage);
export interface IApplication { business: string; contact: string; email: string; phone: string; plan: string; day: string; team: string }
export const applicationProblem = (a: IApplication): string => (!a.business.trim() || !a.contact.trim() ? 'Enter the business and the contact name.' : !isEmail(a.email) ? 'Enter a valid e-mail.' : !a.plan ? 'Choose a plan.'
  : !whole(a.day, 1, 15) || !whole(a.team, 1, 50) ? 'Payment due day must be 1 to 15 and team size 1 to 50.' : '');
export async function createApplication(w: IWho, a: IApplication): Promise<number> {
  const p: string = applicationProblem(a); if (p) { throw new Error(p); }
  if ((await w.store.fresh('AvenueMembers')).some(m => low(m.MemberId) === low(a.email))) { throw new Error('This e-mail already has a member record. Edit it in Members.'); }
  return w.store.add('AvenueApplicants', {
    Title: a.business.trim().slice(0, 255), ApplicantId: `app-staff-${uid()}`, Email: low(a.email), BusinessName: a.business.trim(), ContactName: a.contact.trim(), Phone: a.phone.trim(), PlanId: a.plan,
    CollectionDay: numOrNull(a.day), TeamSize: numOrNull(a.team) || 1, Stage: 'InviteNeeded', Source: 'Staff', InviteSent: false, InviteAccepted: false, GroupAdded: false,
    Note: `Created by staff${stamp(w.me)}. No payment link was sent; payment is arranged outside Avenue until live payments are approved.`
  });
}
const stageChange = (w: IWho, a: IAvenueApplicants, Stage: string, note: string): Promise<void> => w.store.update('AvenueApplicants', a.Id, { Stage, DecidedBy: w.me.email, DecidedAt: now(), Note: note.trim() || a.Note });
/** First press with no member record creates one as Onboarding; the next makes the member Active. `expect` is what the person was asked: something else is never done instead. */
export async function approveApplication(w: IWho, a: IAvenueApplicants, note: string, expect: 'created' | 'active'): Promise<'created' | 'active'> {
  await current(w, 'AvenueApplicants', a.Id, r => ['Onboarding', 'Paid'].indexOf(stageOf(r)) >= 0);
  const m: IAvenueMembers | undefined = (await w.store.fresh('AvenueMembers')).filter(x => low(x.MemberId) === low(a.Email))[0];
  if ((expect === 'active') !== !!m) { throw new Error(m ? 'The member record was just created. Check it, then approve again to make them Active.' : 'The member record is no longer there. Approve again to create it.'); }
  if (!m) {
    await w.store.add('AvenueMembers', {
      Title: (a.BusinessName || a.Email || '').slice(0, 255), MemberId: low(a.Email), BusinessName: a.BusinessName, PlanId: a.PlanId, CollectionDay: a.CollectionDay, Status: 'Onboarding',
      ...(a.PayMethod ? { PayMethod: a.PayMethod } : {}), ChangeReason: `Created from application ${a.ApplicantId}${stamp(w.me)}`
    });
    await stageChange(w, a, 'Onboarding', note);
    return 'created';
  }
  await w.store.update('AvenueMembers', m.Id, { Status: 'Active', ChangeReason: `Approved from application ${a.ApplicantId}${stamp(w.me)}` });
  await stageChange(w, a, 'Active', note);
  return 'active';
}
export const applicationInvited = (w: IWho, a: IAvenueApplicants, note: string): Promise<void> => w.store.update('AvenueApplicants', a.Id, { Stage: 'Onboarding', InviteSent: true, DecidedBy: w.me.email, DecidedAt: now(), Note: note.trim() || a.Note });
export async function rejectApplication(w: IWho, a: IAvenueApplicants, note: string): Promise<void> {
  if (!note.trim()) { throw new Error('Write why in the note first.'); }
  await stageChange(w, a, 'Rejected', note);
}
export async function reopenApplication(w: IWho, a: IAvenueApplicants, note: string): Promise<void> {
  if (!note.trim()) { throw new Error('Write why in the note first.'); }
  const paid: boolean = !!a.PaidAt || a.Source === 'Staff';
  await w.store.update('AvenueApplicants', a.Id, { Stage: paid ? 'InviteNeeded' : 'PaymentPending', ExpiresAt: paid ? a.ExpiresAt : new Date(Date.now() + 14 * 86400000).toISOString(), Note: addLine(a.Note, `Re-opened: ${note.trim()}${stamp(w.me)}`) });
}
export async function editApplication(w: IWho, a: IAvenueApplicants, e: { contact: string; phone: string; plan: string; day: string; team: string }, note: string): Promise<void> {
  if (!whole(e.day, 1, 15) || !whole(e.team, 1, 50)) { throw new Error('Payment due day must be 1 to 15 and team size 1 to 50.'); }
  await w.store.update('AvenueApplicants', a.Id, { ContactName: e.contact.trim(), Phone: e.phone.trim(), PlanId: e.plan || a.PlanId, CollectionDay: numOrNull(e.day), TeamSize: numOrNull(e.team), Note: addLine(a.Note, `Edited${stamp(w.me)}${note.trim() ? `: ${note.trim()}` : ''}`) });
}
export const saveInvite = (w: IWho, a: IAvenueApplicants, sent: boolean, accepted: boolean, group: boolean): Promise<void> => {
  const yn = (b: boolean): string => (b ? 'yes' : 'no');
  return w.store.update('AvenueApplicants', a.Id, { InviteSent: sent, InviteAccepted: accepted, GroupAdded: group, Note: addLine(a.Note, `Checklist: sent ${yn(sent)}, accepted ${yn(accepted)}, group ${yn(group)}${stamp(w.me)}`) });
};

// ---- messages ----
export const replyCase = (w: IWho, c: IAvenueSupportCases, text: string): Promise<void> => w.store.update('AvenueSupportCases', c.Id, { StaffReply: text.trim(), RepliedBy: w.me.email, RepliedAt: now(), Status: 'Answered' });
export const setCase = (w: IWho, c: IAvenueSupportCases, status: string, topic?: string): Promise<void> => w.store.update('AvenueSupportCases', c.Id, {
  Status: status, ...(topic ? { Category: topic } : {}), ArchivedBy: status === 'Archived' ? w.me.email : '', ArchivedAt: status === 'Archived' ? now() : null
});

// ---- notices ----
export interface INotice { title: string; body: string; category: string; pinned: boolean; hours: string }
export const noticeProblem = (n: INotice): string => (!n.title.trim() || !n.body.trim() ? 'Enter a heading and the notice text.' : n.hours.trim() && !(Number(n.hours) > 0) ? 'Hide after must be empty or a number of hours above 0.' : '');
const noticeFields = (n: INotice): Partial<IAvenueNotices> => ({ Title: n.title.trim().slice(0, 255), Body: n.body, Category: n.category, Pinned: n.pinned, ExpiresAt: n.hours.trim() ? new Date(Date.now() + Number(n.hours) * 3600000).toISOString() : null });
/** Returns what went wrong after the notice was already out, '' when nothing did. */
export async function publishNotice(w: IWho, n: INotice, draftId?: number): Promise<string> {
  const p: string = noticeProblem(n); if (p) { throw new Error(p); }
  await w.store.add('AvenueNotices', { ...noticeFields(n), PublishedAt: now(), Active: true });
  if (draftId) { try { await w.store.recycle('AvenueNoticeDrafts', draftId); } catch { return 'Published, but the draft could not be removed. Delete it, do not publish it again.'; } }
  return '';
}
export async function saveNoticeDraft(w: IWho, n: INotice, draftId?: number): Promise<void> {
  const p: string = noticeProblem(n); if (p) { throw new Error(p); }
  const f = { ...noticeFields(n), State: 'Draft' };
  if (draftId) { await w.store.update('AvenueNoticeDrafts', draftId, f); } else { await w.store.add('AvenueNoticeDrafts', f); }
}
const copyOf = (n: IAvenueNotices): Partial<IAvenueNoticeDrafts> => ({ Title: n.Title, Body: n.Body, Category: n.Category, Pinned: n.Pinned, ExpiresAt: n.ExpiresAt });
/** Keeps the notice as a Withdrawn record, then takes it away from members. `edit` also opens a new draft and returns its id. */
export async function withdrawNotice(w: IWho, n: IAvenueNotices, edit?: boolean): Promise<number | undefined> {
  const made: number[] = [await w.store.add('AvenueNoticeDrafts', { ...copyOf(n), State: 'Withdrawn', PublishedAt: n.PublishedAt, WithdrawnAt: now(), WithdrawnBy: w.me.email })];
  try {
    if (edit) { made.push(await w.store.add('AvenueNoticeDrafts', { ...copyOf(n), State: 'Draft' })); }
    await w.store.recycle('AvenueNotices', n.Id);
  } catch (x) {   // members still see it: the copies would say it was withdrawn
    for (const id of made) { await w.store.recycle('AvenueNoticeDrafts', id).catch(() => undefined); }
    throw x;
  }
  return made[1];
}
/** Publishes a withdrawn notice again, for the time it had left when it was withdrawn. */
export async function republish(w: IWho, d: IAvenueNoticeDrafts): Promise<string> {
  const left: number | undefined = d.ExpiresAt ? Date.parse(d.ExpiresAt) - Date.parse(d.Modified || d.Created || now()) : undefined;
  if (left !== undefined && !(left > 0)) { throw new Error('Its time had already passed when it was withdrawn. Write it as a new notice.'); }
  await w.store.add('AvenueNotices', { Title: d.Title, Body: d.Body, Category: d.Category, Pinned: d.Pinned, ExpiresAt: left === undefined ? null : new Date(Date.now() + left).toISOString(), PublishedAt: now(), Active: true });
  try { await w.store.recycle('AvenueNoticeDrafts', d.Id); } catch { return 'Published, but the withdrawn copy could not be removed.'; }
  return '';
}
/** The hide-after time still left on a saved draft, in hours ('' = keep until withdrawn). Its time had passed when it was saved: a day again. */
export function draftHours(d: IAvenueNoticeDrafts): string {
  if (!d.ExpiresAt) { return ''; }
  const h: number = (Date.parse(d.ExpiresAt) - Date.parse(d.Modified || d.Created || now())) / 3600000;
  return h > 0 ? String(Math.max(1, Math.round(h))) : '24';
}

export interface IMail { audience: string; business: string; memberId: string; heading: string; message: string }
export const AUDIENCES: string[] = ['All active members', 'One member business', 'One member'];
export const mailTo = (m: IMail, members: IAvenueMembers[]): IAvenueMembers[] => members.filter(x => x.Status === 'Active' && (m.audience === AUDIENCES[0] || (m.audience === AUDIENCES[1] ? x.BusinessName === m.business : low(x.MemberId) === low(m.memberId))));
export const mailProblem = (m: IMail, members: IAvenueMembers[]): string => (!m.heading.trim() ? 'Enter a heading.' : m.heading.length > 120 ? 'The heading is longer than 120 characters.' : !m.message.trim() ? 'Enter the message.'
  : m.message.length > 4000 ? 'The message is longer than 4000 characters.' : !mailTo(m, members).length ? 'No active member matches this audience.' : '');
export async function saveMail(w: IWho, m: IMail, send: boolean, id?: number): Promise<void> {
  const heading: string = m.heading.trim().slice(0, 120);
  const f: Partial<ILists['AvenueStaffMessages']> = { Title: heading, Heading: heading, Message: m.message.slice(0, 4000), Audience: m.audience, TargetBusiness: m.audience === AUDIENCES[1] ? m.business : '', TargetMemberId: m.audience === AUDIENCES[2] ? m.memberId : '', State: send ? 'Send' : 'Draft' };
  if (id) { await w.store.update('AvenueStaffMessages', id, f); } else { await w.store.add('AvenueStaffMessages', f); }
}

// ---- events and storage ----
export const caseRequest = (c: IAvenueEventCases): string => `event-${c.CaseId || c.Id}`;
/** The two invoices of an event, once per event: approving it a second time, or asking again, follows the first request unless that one failed. */
export const caseInvoices = (w: IWho, c: IAvenueEventCases): Promise<string> => askOnce(w, 'EventInvoice', caseRequest(c), { memberEmail: low(c.MemberId), packageName: c.Package, eventDate: dayOf(c.EventDate || ''), member: true, caseId: c.CaseId || String(c.Id), ...(typeof c.QuoteCents === 'number' ? { quoteCents: c.QuoteCents } : {}) });
export async function approveEvent(w: IWho, c: IAvenueEventCases, quote: string): Promise<string> {
  if (!(Number(quote) >= 1)) { throw new Error('Enter the quote in dollars.'); }
  if (!(Date.parse(c.EventDate || '') > Date.now())) { throw new Error('This event date has passed, so invoices cannot be requested.'); }
  await current(w, 'AvenueEventCases', c.Id, r => r.Status === 'Requested');
  await w.store.update('AvenueEventCases', c.Id, { Status: 'Approved', QuoteCents: cents(quote), DecidedBy: w.me.email, DecidedAt: now() });
  return caseInvoices(w, { ...c, QuoteCents: cents(quote) });
}
export async function eventInvoice(w: IWho, memberId: string, pkg: string, day: string, member: boolean): Promise<string> {
  if (!memberId || !day || day <= today()) { throw new Error('Choose the member and a future event date.'); }
  const rid: string = `event-${uid()}`;
  await hostRequest(w, 'EventInvoice', rid, { memberEmail: low(memberId), packageName: pkg, eventDate: day, member });
  return rid;
}
export async function stripeRequest(w: IWho, kind: 'AccountLink' | 'ConnectStatus'): Promise<string> {
  const rid: string = `${kind === 'AccountLink' ? 'acct' : 'conn'}-${uid()}`;
  await hostRequest(w, kind, rid, {});
  return rid;
}
type Case = IAvenueEventCases | IAvenueStorageCases;
type CaseList = 'AvenueEventCases' | 'AvenueStorageCases';
export async function declineCase(w: IWho, list: CaseList, c: Case, reason: string): Promise<void> {
  if (!reason.trim()) { throw new Error('Write the reason first.'); }
  await current(w, list, c.Id, r => r.Status === 'Requested');
  await w.store.update(list, c.Id, { Status: 'Declined', Notes: addLine(c.Notes, `Declined: ${reason.trim()}`), DecidedBy: w.me.email, DecidedAt: now() });
}
export async function reopenCase(w: IWho, list: CaseList, c: Case, reason: string): Promise<void> {
  if (!reason.trim()) { throw new Error('Write the reason first.'); }
  await w.store.update(list, c.Id, { Status: 'Requested', Notes: addLine(c.Notes, `Re-opened: ${reason.trim()} by ${w.me.email}, ${dateTime(now())}`) });
}
export const markInvoiced = (w: IWho, c: IAvenueEventCases): Promise<void> => w.store.update('AvenueEventCases', c.Id, { Status: 'Invoiced' });
export const saveQuote = (w: IWho, c: IAvenueEventCases, quote: string): Promise<void> => w.store.update('AvenueEventCases', c.Id, { QuoteCents: cents(quote), Notes: addLine(c.Notes, `Quote changed to $${Number(quote).toFixed(2)} by ${w.me.email}, ${dateTime(now())}`) });
export async function approveStorage(w: IWho, c: IAvenueStorageCases, amount: string): Promise<void> {
  if (!(Number(amount) > 0)) { throw new Error('Enter the amount in dollars.'); }
  await current(w, 'AvenueStorageCases', c.Id, r => r.Status === 'Requested');
  await w.store.update('AvenueStorageCases', c.Id, { Status: 'Approved', MonthlyCents: cents(amount), DecidedBy: w.me.email, DecidedAt: now() });
}
export const saveStorageAmount = (w: IWho, c: IAvenueStorageCases, amount: string): Promise<void> => w.store.update('AvenueStorageCases', c.Id, { MonthlyCents: cents(amount), Notes: addLine(c.Notes, `Amount changed to $${Number(amount).toFixed(2)} by ${w.me.email}, ${dateTime(now())}`) });

// ---- sensors ----
export const acknowledge = (w: IWho, id: number, action: string): Promise<void> => w.store.update('AvenueTempExcursions', id, { State: 'Acknowledged', AcknowledgedBy: w.me.email, AcknowledgedAt: now(), CorrectiveAction: action.trim() });

// ---- checklist questions: PART|Section|type|c or -|text (the member portal reads the same encoding) ----
export interface IQuestion { kind: string; order: string; part: string; section: string; type: 'yn' | 'pf' | 'tf' | 'ack'; unit: string; covers: string; critical: boolean; text: string }
const QRE: RegExp = /^([^|]{1,40})\|([^|]{1,80})\|(yn|pf|tf|ack)(?:\+([^|@]{1,6})|@([0-9A-Za-z,]{1,40}))?\|(c|-)\|([\s\S]+)$/;
export function parseQuestion(q: IAvenueChecklistQuestions): IQuestion & { plain: boolean } {
  const m: RegExpExecArray | null = QRE.exec(q.Question || '');
  const base = { kind: q.Kind || 'Entry', order: String(q.SortOrder ?? '') };
  return m ? { ...base, part: m[1], section: m[2], type: m[3] as IQuestion['type'], unit: m[4] || '', covers: m[5] || '', critical: m[6] === 'c', text: m[7], plain: false }
    : { ...base, part: '', section: '', type: 'yn', unit: '', covers: '', critical: false, text: q.Question || '', plain: true };
}
export function questionProblem(q: IQuestion): string {
  const part: string = q.part.trim(); const sec: string = q.section.trim();
  return !part || part.length > 40 || part.indexOf('|') >= 0 ? 'Part is required, up to 40 characters, without |.' : !sec || sec.length > 80 || sec.indexOf('|') >= 0 ? 'Section is required, up to 80 characters, without |.'
    : !/^\d+$/.test(q.order.trim()) ? 'Order must be a whole number, 0 or more.' : !q.text.trim() ? 'Enter the question text.'
      : q.type !== 'ack' && q.unit.trim() && (q.unit.trim().length > 6 || /[|@]/.test(q.unit)) ? 'The unit is up to 6 characters, for example °F or ppm.'
        : q.type === 'ack' && q.covers.trim() && !/^[0-9A-Za-z,]{1,40}$/.test(q.covers.replace(/ /g, '')) ? 'Item numbers separated by commas, for example 32,36.' : '';
}
export async function saveQuestion(w: IWho, q: IQuestion, row?: IAvenueChecklistQuestions): Promise<void> {
  const p: string = questionProblem(q); if (p) { throw new Error(p); }
  const n: number = Number(q.order); const unit: string = q.unit.trim(); const covers: string = q.covers.replace(/ /g, '').toUpperCase();
  const f: Partial<IAvenueChecklistQuestions> = {
    Title: q.text.trim().slice(0, 255), Kind: q.kind, SortOrder: n, Part: q.part.trim(), Section: q.section.trim(), Critical: q.critical,
    Question: `${q.part.trim()}|${q.section.trim()}|${q.type}${q.type === 'ack' ? (covers ? `@${covers}` : '') : unit ? `+${unit}` : ''}|${q.critical ? 'c' : '-'}|${q.text.trim()}`,
    AnswerType: q.type === 'yn' ? 'YesNo' : q.type === 'pf' ? 'PassFailNA' : q.type === 'tf' ? (unit ? 'Temperature' : 'PassFailNA') : 'Acknowledge',
    ChecklistId: q.kind === 'Arrival' || q.kind === 'Departure' ? 'event' : q.kind === 'Preop' ? 'food-compliance' : q.kind === 'Shift' ? 'kos-daily' : 'member-session',
    Audience: q.kind === 'Preop' || q.kind === 'Shift' ? 'Staff' : 'Member',
    ItemNo: n >= 10 && n % 10 === 0 ? String(n / 10) : n > 10 && n % 10 === 5 ? `${(n - 5) / 10}A` : ''
  };
  if (row) { await w.store.update('AvenueChecklistQuestions', row.Id, f); } else { await w.store.add('AvenueChecklistQuestions', { ...f, Active: true, QuestionKey: `ce-${uid().replace(/-/g, '').slice(0, 10)}` }); }
}
/** An order between two rows that never lands on a numbered document item (a multiple of 5), or 0 when there is no room. */
export function slotBetween(after: number, before: number): number { for (let n: number = after + 1; n < before; n++) { if (n % 5) { return n; } } return 0; }
/** Moves a row past its neighbour. Only the moved row changes when there is room, so document item numbers stay; otherwise the two trade places. */
export async function moveRow(w: IWho, list: 'AvenueChecklistQuestions' | 'AvenueStaffChecklistItems', all: { Id: number; SortOrder?: number | null }[], id: number, past: number, up: boolean): Promise<void> {
  const of = (r: { SortOrder?: number | null } | undefined, none: number): number => (r ? r.SortOrder || 0 : none);
  const at: number = all.findIndex(r => r.Id === past); const a = all.filter(r => r.Id === id)[0]; const b = all[at]; if (!a || !b) { return; }
  const n: number = up ? slotBetween(Math.max(0, of(all[at - 1], of(b, 0) - 20)), of(b, 0)) : slotBetween(of(b, 0), of(all[at + 1], of(b, 0) + 20));
  if (n > 0) { await w.store.update(list, id, { SortOrder: n }); return; }
  if (of(a, 0) === of(b, 0)) { await w.store.update(list, id, { SortOrder: of(a, 0) + (up ? -1 : 1) }); return; }
  await w.store.update(list, id, { SortOrder: of(b, 0) }); await w.store.update(list, past, { SortOrder: of(a, 0) });
}
export const addStaffItem = (w: IWho, f: Partial<IAvenueStaffChecklistItems>): Promise<number> => { const k: string = `ce-${uid().replace(/-/g, '').slice(0, 10)}`; return w.store.add('AvenueStaffChecklistItems', { ...f, Title: k, ItemKey: k, Active: true }); };
