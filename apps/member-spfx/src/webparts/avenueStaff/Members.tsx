import * as React from 'react';
import styles from './Staff.module.scss';
import { OWNERS, go, useAction, useEquipmentNames, useFacility, useList, useNow, useOutcome, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Page, Rows, Sec, Seg, Select, Split, Tabs, Text, Two, Who, Word, cx, useForm, Go } from './ui';
import { DocActs } from './docs';
import { useAnswer } from './Payments';
import { docState } from '../../staff/required';
import { dayRange } from './Reservations';
import * as A from '../../staff/actions';
import { SCHEMA, type IAvenueHoursLedger, type IAvenueMembers } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { date, dateTime, expiry, hours, monthLong, plural, today } from '../../staff/format';

const low = (s?: string | null): string => (s || '').toLowerCase();
export const DOC_TYPES: string[] = SCHEMA.AvenueMemberDocuments.fields.filter(f => f.name === 'DocType')[0].choices || [];
const stTone = (s?: string | null): Tone => (s === 'Active' ? 'ok' : s === 'Inactive' ? 'mute' : 'warn');
const PAY: Record<string, string> = { Current: 'Paid up', PastDue: 'Past due', Unpaid: 'Unpaid', Cancelled: 'Cancelled', OwnerOverride: 'Allowed by the owner' };
const VIEWS: [string, string][] = [['profile', 'Profile'], ['reservations', 'Reservations'], ['hours', 'Hours'], ['documents', 'Documents'], ['team', 'Team']];

type Off = { r: A.IDeactivated; set(r: A.IDeactivated): void };
function Profile({ m, off: gone }: { m: IAvenueMembers; off: Off }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const plans = useList('AvenuePlans').rows; const ok: boolean = s.can('ManageMembers'); const left: number = A.futureOf(useList('AvenueBookings').rows, m.MemberId).length; const ans = useAnswer(gone.r.request);
  const init: A.IMemberEdit = { business: m.BusinessName || '', plan: m.PlanId || '', day: m.CollectionDay ? String(m.CollectionDay) : '', status: m.Status || '', reason: '' };
  const [f, set, reset] = useForm(init); const dirty: boolean = f.business !== init.business || f.plan !== init.plan || f.day !== init.day || f.status !== init.status;
  const why: string = !dirty ? 'Nothing has changed.' : !f.business.trim() ? 'Enter the business name.' : !A.whole(f.day, 1, 15) ? 'Payment due day must be a whole number from 1 to 15.' : f.status !== m.Status && !f.reason.trim() ? 'Write the reason for the status change.' : '';
  const inactive: boolean = m.Status === 'Inactive';
  const end = (n: string): void => { run('d', () => A.deactivateMember(s, m, n).then(r => { gone.set(r); s.toast(r.left || r.problem ? 'Deactivated, but not everything finished. Read the note on this page.' : `${inactive ? 'Finished' : 'Deactivated'}. ${plural(r.cancelled, 'reservation')} cancelled.`, r.left || r.problem ? 'bad' : 'ok'); })).catch(() => undefined); };
  const off = (): void => { s.ask({ title: `Deactivate ${m.BusinessName || 'this member'}?`, text: `Their future reservations are cancelled and the hours return.${m.SubscriptionId ? ' Their subscription ends at the end of the paid period.' : ''} The record is kept.`, yes: 'Deactivate', bad: true, note: 'Reason', required: true })
    .then(n => { if (n !== undefined) { end(n); } }).catch(() => undefined); };
  const lift = (): void => { s.ask({ title: 'Allow reservations for this member?', text: 'They can reserve until their payment status changes.', yes: 'Allow Reservations' }).then(n => (n === undefined ? false : run('o', () => A.liftOverdue(s, m), 'New reservations are allowed.'))).catch(() => undefined); };
  const owes: boolean = m.PaymentStatus === 'PastDue' || m.PaymentStatus === 'Unpaid';
  return <>
    {(gone.r.problem || ans) && <div className={cx(styles.al, gone.r.problem ? styles.albad : styles.almute)} role="status">{gone.r.left > 0 && <p><b>{plural(gone.r.left, 'reservation')} could not be cancelled.</b></p>}{gone.r.problem && <p>{gone.r.problem}</p>}{ans && <p>Subscription: {ans.text}</p>}</div>}
    {inactive && ok && (left > 0 || !!gone.r.problem) && <div className={cx(styles.al, styles.albad)}><p><b>{left ? `This member is inactive but still has ${plural(left, 'future reservation')}.` : 'The deactivation did not finish.'}</b></p><br /><Btn busy={busy === 'd'} onClick={() => end('')}>Finish Deactivation</Btn></div>}
    {owes && <div className={cx(styles.al, styles.albad)}><p><b>{PAY[m.PaymentStatus || '']}. New reservations are blocked.</b></p>{s.owner && <><br /><Btn busy={busy === 'o'} onClick={lift}>Allow Reservations (Override)</Btn></>}</div>}
    <Form onSubmit={() => { if (!why) { run('s', () => A.saveMember(s, m, f).then(() => reset({ ...f, reason: '' })), 'Saved.').catch(() => undefined); } }}>
      <Text label="Business name" value={f.business} onChange={set('business')} off={!ok} max={255} />
      <Select label="Plan" value={f.plan} onChange={set('plan')} off={!ok} options={plans.filter(p => p.Active).map(p => [p.PlanId || '', p.Title || p.PlanId || ''])} />
      <Text label="Payment due day" type="number" hint="1 to 15" value={f.day} onChange={set('day')} off={!ok} max={2} />
      <Select label="Status" value={f.status} onChange={set('status')} off={!ok} options={['Invited', 'Paid', 'Onboarding', 'Active'].concat(m.Status === 'Inactive' ? ['Inactive'] : [])} />
      {(f.status !== m.Status || !!f.reason) && <Text wide label="Reason for the status change" value={f.reason} onChange={set('reason')} max={500} />}
      {ok && <div className={cx(styles.acts, styles.wide)}>{m.Status !== 'Inactive' && <Btn kind="bad" busy={busy === 'd'} onClick={off}>Deactivate</Btn>}<Btn submit kind="ink" off={!!why} why={why} busy={busy === 's'}>Save</Btn></div>}
    </Form>
    <Sec title="On File"><Facts of={[['Sign-in e-mail', m.MemberId], ['Pays by', m.PayMethod], ['Payments', m.PaymentStatus ? PAY[m.PaymentStatus] || m.PaymentStatus : 'Not known'], ['Company type', m.CompanyType], ['Member since', date(m.Created)], ['Last change', m.ChangeReason], ['Stripe customer', m.StripeCustomerId], ['Stripe subscription', m.SubscriptionId]]} /></Sec>
  </>;
}
function Upcoming({ m }: { m: IAvenueMembers }): JSX.Element {
  const now = useNow(); const names = useEquipmentNames(); const rows = useList('AvenueBookings').rows.filter(b => low(b.MemberId) === low(m.MemberId) && Date.parse(b.StartUtc || '') > now && (b.Status === 'Approved' || b.Status === 'Pending')).sort((a, b) => Date.parse(a.StartUtc || '') - Date.parse(b.StartUtc || ''));
  return <Rows empty="No upcoming reservations." of={rows.map(b => ({ key: b.Id, title: dayRange(b), sub: names(b), side: <Word t={b.Status === 'Pending' ? 'warn' : 'ok'}>{b.Status}</Word>, acts: <Btn onClick={() => go('reservations', b.Status === 'Pending' ? 'pending' : 'approved', b.Id)}>Open</Btn> }))} />;
}
function Hours({ m }: { m: IAvenueMembers }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('ManageMembers'); const plan = useList('AvenuePlans').rows.filter(p => p.PlanId === m.PlanId)[0];
  const rows = useList('AvenueHoursLedger').rows.filter(r => low(r.MemberId) === low(m.MemberId)); const month: string = today().slice(0, 7); const [f, set, reset] = useForm({ h: '', why: '' });
  const used: number = rows.filter(r => r.Period === month).reduce((a, r) => a + (r.Hours || 0), 0); const n: number = Number(f.h);
  const why: string = !f.h.trim() || isNaN(n) || n === 0 ? 'Enter hours, for example 2 or -2.' : !f.why.trim() ? 'Write the reason.' : '';
  const undo = (r: IAvenueHoursLedger): void => { s.ask({ title: 'Reverse this entry?', text: `Records ${hours(-(r.Hours || 0))} in the same month.`, yes: 'Reverse', note: 'Reason', required: true }).then(x => (x === undefined ? false : run(`u${r.Id}`, () => A.reverseHours(s, r, x), 'Reversed.'))).catch(() => undefined); };
  return <>
    <Facts of={[[`Used in ${monthLong(today())}`, hours(used)], ['Monthly Allotment', plan ? hours(plan.MonthlyHours) : 'No plan'], ['Additional Hours', plan && used > (plan.MonthlyHours || 0) ? <Word t="bad">{hours(used - (plan.MonthlyHours || 0))}</Word> : '']]} />
    {ok && <Sec title="Adjust Hours"><Form onSubmit={() => { if (!why) { run('a', () => A.adjustHours(s, m.MemberId || '', n, f.why).then(() => reset({ h: '', why: '' })), 'Adjustment recorded.').catch(() => undefined); } }}>
      <Text label="Hours" hint="Use a minus sign to give hours back" value={f.h} onChange={set('h')} max={7} /><Text label="Reason" value={f.why} onChange={set('why')} max={300} />
      <div className={cx(styles.acts, styles.wide)}><Btn submit kind="ink" off={!!why} why={why} busy={busy === 'a'}>Record Adjustment</Btn></div></Form></Sec>}
    <Sec title="Hours History"><Rows empty="No hours recorded yet." of={rows.map(r => ({ key: r.Id, title: `${r.Reason}, ${r.Period}`, sub: [r.Note, date(r.Created), r.BookingId ? `Reservation ${r.BookingId}` : '', r.EntryId].filter(x => x).join(', '), side: <b>{hours(r.Hours)}</b>, acts: ok && !!r.Hours && (A.reversed(r, rows) ? <Word>Reversed</Word> : <Btn kind="text" busy={busy === `u${r.Id}`} onClick={() => undo(r)}>Reverse</Btn>) }))} /></Sec>
  </>;
}
function Documents({ m }: { m: IAvenueMembers }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const docs = useList('AvenueMemberDocuments').rows.filter(d => low(d.MemberId) === low(m.MemberId)).sort((a, b) => Date.parse(b.ExpiryDate || '') - Date.parse(a.ExpiryDate || ''));
  const [add, setAdd] = React.useState<boolean>(false); const [f, set, reset] = useForm({ type: '', issue: '', expiry: '', files: [] as File[] });
  const why: string = A.uploadProblem(f.type, f.issue, f.expiry, f.files); const [sid, setSid] = React.useState<string>(''); const ans = useOutcome('AvenueDocumentSubmissions', 'SubmissionId', sid); const all = useList('AvenueMemberDocuments');
  React.useEffect(() => { if (ans.text) { all.refresh().catch(() => undefined); } }, [ans.text]);
  const send = (): void => { if (!why) { run('u', () => A.uploadDocument(s, m.MemberId || '', f.type, f.issue, f.expiry, f.files).then(setSid), 'Sent. The answer appears here in about a minute.').then(k => { if (k) { reset({ type: '', issue: '', expiry: '', files: [] }); setAdd(false); } }).catch(() => undefined); } };
  return <>
    {sid && <div className={cx(styles.al, ans.waiting ? styles.alwarn : styles.almute)} role="status"><p><b>{ans.text || (ans.quiet ? 'No answer yet. Check the list below first.' : 'Saving the document. This takes about a minute.')}</b></p></div>}
    {s.can('ManageDocuments') && (add ? <Form onSubmit={send}><Select label="Document" value={f.type} onChange={set('type')} options={DOC_TYPES} /><Text label="Issued" type="date" value={f.issue} onChange={set('issue')} /><Text label="Expires" type="date" value={f.expiry} onChange={set('expiry')} />
      <div className={cx(styles.fd, styles.wide)}><label htmlFor="st-files">File</label><input id="st-files" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.webp" onChange={e => set('files')(Array.prototype.slice.call(e.target.files || []))} /><small>PDF or photo, up to {A.MAX_FILES} files of {A.MAX_MB} MB</small></div>
      <div className={cx(styles.acts, styles.wide)}><Btn onClick={() => setAdd(false)}>Go Back</Btn><Btn submit kind="ink" off={!!why} why={why} busy={busy === 'u'}>Upload</Btn></div></Form>
      : <div className={styles.acts}><Btn onClick={() => setAdd(true)}>Upload for This Member</Btn></div>)}
    <Rows empty="No documents yet." of={docs.map(d => ({ key: d.Id, title: d.DocType, sub: [expiry(d.ExpiryDate) ? `Expires ${expiry(d.ExpiryDate)}` : 'No expiry date', d.IssueDate ? `issued ${date(d.IssueDate)}` : '', d.UploadedBy ? `sent by ${d.UploadedBy}` : '', d.RejectedAt ? d.RejectedReason : ''].filter(x => x).join(', '), side: d.SupersededBy ? <Word>Replaced</Word> : <Word t={docState(d).tone}>{docState(d).word}</Word>, acts: <DocActs d={d} undo /> }))} />
  </>;
}
function Team({ m }: { m: IAvenueMembers }): JSX.Element {
  const st = useList('AvenueTeamMembers'); const rows = st.rows.filter(t => low((t as { Author?: { EMail?: string } }).Author?.EMail) === low(m.MemberId));
  return <><Rows empty={st.error || 'No team members.'} of={rows.map(t => ({ key: t.Id, title: t.PersonName || t.Title, sub: [t.IsFSM ? 'FSM' : t.Role, t.CertNumber ? `Cert # ${t.CertNumber}` : ''].filter(x => x).join(', '), side: <Word t={t.Active === false ? 'mute' : 'ok'}>{t.Active === false ? 'Not active' : 'Active'}</Word> }))} /></>;
}
function Reset({ m }: { m: IAvenueMembers }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const staff = useList('AvenueStaffCapabilities').rows; const st = useList('AvenueResetRequests'); const rows = st.rows.filter(r => low(r.MemberId) === low(m.MemberId));
  const id: string = low(m.MemberId); const no: string = OWNERS.indexOf(id) >= 0 || staff.some(x => low(x.StaffEmail) === id) || id === low(s.me.email) ? 'Owner and staff accounts cannot be reset.' : '';
  const wait: boolean = rows.some(r => !r.Outcome);
  React.useEffect(() => { if (!wait) { return undefined; } const t: number = window.setInterval(() => { st.refresh().catch(() => undefined); }, 10000); return () => window.clearInterval(t); }, [wait]);
  const ask = async (): Promise<void> => {
    if (await s.ask({ title: 'Reset this test member?', text: `Every Avenue record of ${m.MemberId} is deleted, so they can join again. Testing only.`, yes: 'Continue', bad: true }) === undefined) { return; }
    if (await s.ask({ title: 'Are you sure?', text: 'It cannot be undone from here.', yes: 'Request Reset', bad: true, type: m.MemberId || '' }) === undefined) { return; }
    await run('r', () => A.requestReset(s, m.MemberId || ''), 'Reset requested.');
  };
  return <><p>Testing only.</p><br /><Btn kind="bad" off={!!no} why={no} busy={busy === 'r'} onClick={() => { ask().catch(() => undefined); }}>Request Reset</Btn>{no && <p className={styles.mute}>{no}</p>}
    <Sec title="Requests"><Rows empty={st.error || 'None yet.'} of={rows.map(r => ({ key: r.Id, title: r.Outcome || 'Waiting', sub: dateTime(r.Created), side: r.Status && <Word>{r.Status}</Word> }))} /></Sec></>;
}
function Member({ m, view }: { m: IAvenueMembers; view: string }): JSX.Element {
  const [r, setR] = React.useState<A.IDeactivated>({ cancelled: 0, left: 0, request: '', problem: '' }); const f = useFacility(); const { can } = useStaff(); const plan = useList('AvenuePlans').rows.filter(p => p.PlanId === m.PlanId)[0];
  const month: string = today().slice(0, 7); const used: number = useList('AvenueHoursLedger').rows.filter(x => x.Period === month && low(x.MemberId) === low(m.MemberId)).reduce((a, x) => a + (x.Hours || 0), 0);
  const views: [string, string][] = f && f.TestToolsOn && can('ManageMembers') ? VIEWS.concat([['test', 'Reset (Testing)']]) : VIEWS; const v: string = views.some(x => x[0] === view) ? view : 'profile';
  return <Detail name={m.BusinessName || m.MemberId || ''} title={m.BusinessName || m.MemberId} sub={m.MemberId} word={<Word t={stTone(m.Status)}>{m.Status}</Word>} keys={[['Plan', plan ? plan.Title : m.PlanId || 'No plan yet'], [`Used in ${monthLong(today()).split(' ')[0]}`, hours(used), plan && plan.MonthlyHours ? `of ${hours(plan.MonthlyHours)}` : ''], ['Payments', m.PaymentStatus ? PAY[m.PaymentStatus] || m.PaymentStatus : 'Not known', m.CollectionDay ? `Payment due day ${m.CollectionDay}` : '']]}>
    <Tabs label="Member" base={['members', m.Id]} tab={v} tabs={views.map(x => ({ id: x[0], label: x[1] }))} />
    {v === 'profile' ? <Profile key={[m.Status, m.PlanId, m.CollectionDay, m.BusinessName].join('|')} m={m} off={{ r, set: setR }} /> : v === 'reservations' ? <Upcoming m={m} /> : v === 'hours' ? <Hours m={m} /> : v === 'documents' ? <Documents m={m} /> : v === 'team' ? <Team m={m} /> : <Reset m={m} />}
  </Detail>;
}
function Add(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [f, set] = useForm({ b: '', e: '', p: '', d: '' }); const plans = useList('AvenuePlans').rows.filter(p => p.Active); const why: string = !f.b.trim() || !A.isEmail(f.e) ? 'Enter a business name and a valid e-mail.' : !A.whole(f.d, 1, 15) ? 'Payment due day must be a whole number from 1 to 15.' : '';
  const add = (): void => { if (!why) { run('a', () => A.addMember(s, f.b, f.e, f.p, f.d).then(id => go('members', id)), f.p && f.d ? 'Added as Onboarding.' : 'Added as Onboarding. Set the plan and payment due day next.').catch(() => undefined); } };
  return <Detail title="Add a Member" sub="Starts as Onboarding. No e-mail is sent." acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 'a'} onClick={add}>Add Member</Btn>}><Form onSubmit={add}><Text label="Business name" value={f.b} onChange={set('b')} max={255} /><Text label="Sign-in e-mail" type="email" value={f.e} onChange={set('e')} /><Select label="Plan" hint="Optional" value={f.p} onChange={set('p')} options={plans.map(p => [p.PlanId || '', p.Title || p.PlanId || ''])} /><Text label="Payment due day" hint="1 to 15, optional" type="number" max={2} value={f.d} onChange={set('d')} /></Form></Detail>;
}
export function Members(): JSX.Element {
  const route = useRoute(); const st = useList('AvenueMembers'); const { can } = useStaff(); const [show, setShow] = React.useState<string>('all');
  const plans = useList('AvenuePlans').rows; const pass = (m: IAvenueMembers, k: string): boolean => k === 'all' || (k === 'due' ? m.PaymentStatus === 'PastDue' || m.PaymentStatus === 'Unpaid' : m.Status === k);
  const rows = st.rows.filter(m => pass(m, show)).sort((a, b) => (a.BusinessName || '').localeCompare(b.BusinessName || ''));
  return <Page title="Members" sub={plural(st.rows.filter(m => m.Status === 'Active').length, 'active member')} actions={can('ManageMembers') && <Go to={['members', 'new']} className={cx(styles.btn, styles.ink)}>Add Member</Go>}>
    <Split state={st} rows={rows} all={st.rows} id={m => String(m.Id)} base={['members']} open={route[1]} wide back="Members" find={m => `${m.BusinessName} ${m.MemberId} ${m.PlanId}`} findLabel="Search members" empty="No members." create={can('ManageMembers') && <Add />}
      tools={<Seg label="Show" value={show} onChange={setShow} options={([['all', 'All'], ['Active', 'Active'], ['Onboarding', 'Onboarding'], ['Invited', 'Invited'], ['Paid', 'Paid'], ['due', 'Payment Overdue'], ['Inactive', 'Inactive']] as [string, string][]).map(([k, l]) => [k, l, st.rows.filter(m => pass(m, k)).length] as [string, string, number])} />}
      cols={[{ h: 'Member', w: 'minmax(240px, 1.6fr)', v: m => <Who name={m.BusinessName || m.MemberId || ''} sub={m.MemberId} /> }, { h: 'Plan', w: 'minmax(150px, 1fr)', v: m => { const p = plans.filter(x => x.PlanId === m.PlanId)[0]; return p ? <Two a={p.Title} b={`${hours(p.MonthlyHours)} a month`} /> : m.PlanId || <span className={styles.mute}>No plan yet</span>; } }, { h: 'Payments', w: '150px', v: m => (m.PaymentStatus === 'PastDue' || m.PaymentStatus === 'Unpaid' ? <Word t="bad">{PAY[m.PaymentStatus]}</Word> : <span className={styles.mute}>{m.PaymentStatus ? PAY[m.PaymentStatus] || m.PaymentStatus : 'Not known'}</span>) }, { h: 'Payment Due Day', w: '130px', v: m => m.CollectionDay || '' }, { h: 'Member Since', w: '130px', v: m => <span className={styles.mute}>{date(m.Created)}</span> }, { h: 'Status', w: '130px', v: m => <Word t={stTone(m.Status)}>{m.Status}</Word> }]}
      row={m => ({ name: m.BusinessName || m.MemberId || '', title: m.BusinessName || m.MemberId, sub: (plans.filter(p => p.PlanId === m.PlanId)[0] || {}).Title || m.PlanId || 'No plan yet', side: <><Word t={stTone(m.Status)}>{m.Status}</Word>{(m.PaymentStatus === 'PastDue' || m.PaymentStatus === 'Unpaid') && <Word t="bad">{PAY[m.PaymentStatus]}</Word>}</> })}
      detail={m => <Member m={m} view={route[2] || 'profile'} />} />
  </Page>;
}
