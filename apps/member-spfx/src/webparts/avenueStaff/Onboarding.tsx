import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useList, useNow, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Go, Page, Ready, Rows, Sec, Select, Split, Switch, Text, Word, cx, useForm } from './ui';
import { DocActs } from './docs';
import * as A from '../../staff/actions';
import { type INeed, have, needs } from '../../staff/required';
import type { IAvenueApplicants, IAvenueMembers } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { date, dateTime } from '../../staff/format';

const low = (s?: string | null): string => (s || '').toLowerCase();
const STAGE: Record<string, { word: string; tone: Tone }> = { PaymentPending: { word: 'Not paid', tone: 'warn' }, Paid: { word: 'Paid', tone: 'warn' }, InviteNeeded: { word: 'Invite needed', tone: 'warn' }, Onboarding: { word: 'Onboarding', tone: 'warn' }, Active: { word: 'Active', tone: 'ok' }, Rejected: { word: 'Rejected', tone: 'mute' }, Expired: { word: 'Expired', tone: 'mute' } };
const STEPS: string[] = ['Applied', 'Paid', 'Invited', 'Documents', 'Approved', 'Active'];
/** How many of the six steps are done. */
export function stepOf(a: IAvenueApplicants, member: IAvenueMembers | undefined, n: INeed[]): number {
  return a.Stage === 'Active' ? 6 : !(a.PaidAt || a.Source === 'Staff' || ['Paid', 'InviteNeeded', 'Onboarding'].indexOf(a.Stage || '') >= 0) ? 1 : !(a.InviteSent || a.Stage === 'Onboarding') || (a.Source !== 'Portal' && !(a.InviteAccepted && a.GroupAdded)) ? 2 : have(n) < n.length ? 3 : !member ? 4 : member.Status === 'Active' ? 6 : 5;
}
function useNeeds(): (id: string | null | undefined, plan: string | null | undefined) => INeed[] {
  const plans = useList('AvenuePlans').rows; const types = useList('AvenueRequiredDocTypes').rows; const docs = useList('AvenueMemberDocuments').rows;
  return (id, plan) => needs(id, plan, plans, types, docs);
}
const usePlans = (): [string, string][] => useList('AvenuePlans').rows.filter(p => p.Active).map(p => [p.PlanId || '', p.Title || p.PlanId || '']);

/** The answer to "does this member exist, and what is missing" decides what the buttons say: nothing is offered before it is known. */
function Application({ a }: { a: IAvenueApplicants }): JSX.Element {
  const of = [useList('AvenueMembers'), useList('AvenuePlans'), useList('AvenueRequiredDocTypes'), useList('AvenueMemberDocuments')];
  return <Ready of={of}>{() => <AppBody a={a} />}</Ready>;
}
function AppBody({ a }: { a: IAvenueApplicants }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const now = useNow(); const need = useNeeds(); const plans = usePlans(); const ok: boolean = s.can('ManageMembers');
  const member = useList('AvenueMembers').rows.filter(m => low(m.MemberId) === low(a.Email))[0]; const stage: A.Stage = A.stageOf(a, now); const n: INeed[] = need(a.Email, a.PlanId); const step: number = stepOf(a, member, n);
  const [edit, setEdit] = React.useState<boolean>(false); const [f, set] = useForm({ contact: a.ContactName || '', phone: a.Phone || '', plan: a.PlanId || '', day: a.CollectionDay ? String(a.CollectionDay) : '', team: a.TeamSize ? String(a.TeamSize) : '', note: '' });
  const inv = { InviteSent: !!a.InviteSent, InviteAccepted: !!a.InviteAccepted, GroupAdded: !!a.GroupAdded };
  const act = (key: string, title: string, text: string, yes: string, work: (note: string) => Promise<unknown>, done: string, required?: boolean, bad?: boolean): void => { s.ask({ title, text, yes, bad, note: 'Note', required }).then(x => (x === undefined ? false : run(key, () => work(x), done))).catch(() => undefined); };
  const live: boolean = stage !== 'Active' && stage !== 'Rejected'; const st = STAGE[stage] || { word: stage, tone: 'mute' as Tone }; const missing: number = n.length - have(n);
  const label = (x: INeed): string => `${x.type.Label || x.type.DocType} (${x.word.toLowerCase()})`; const short: INeed[] = n.filter(x => x.word !== 'Verified');
  const approve = (): void => { s.ask({ title: member ? 'Make this member active?' : 'Create the member record?', text: `${short.length ? `Not verified yet: ${short.map(label).join(', ')}.` : 'All required documents are verified.'}\n${member ? 'They can reserve right away.' : 'They start as Onboarding. Approve once more to make them Active.'}`, yes: member ? 'Make Active' : 'Create Member', note: 'Note' })
    .then(x => (x === undefined ? false : run('a', () => A.approveApplication(s, a, x, member ? 'active' : 'created').then(r => s.toast(r === 'active' ? 'Active. They can reserve now.' : 'Member created as Onboarding.'))))).catch(() => undefined); };
  const flip = (k: 'InviteSent' | 'InviteAccepted' | 'GroupAdded'): ((v: boolean) => void) => (v: boolean): void => { const x = { ...inv, [k]: v }; run('i', () => A.saveInvite(s, a, x.InviteSent, x.InviteAccepted, x.GroupAdded), 'Checklist saved.').catch(() => undefined); };
  return <Detail name={a.BusinessName || a.Email || ''} title={a.BusinessName || a.Email} sub={<>{a.ContactName}<br />{a.Email}</>} word={<Word t={st.tone}>{st.word}</Word>}
    acts={ok && <>{(stage === 'Onboarding' || stage === 'Paid') && <Btn kind="ink" busy={busy === 'a'} onClick={approve}>{member ? 'Approve: Make Active' : 'Approve: Create Member'}</Btn>}
      {stage === 'InviteNeeded' && <Btn kind="ink" busy={busy === 'v'} onClick={() => act('v', 'Was the invite sent?', 'Moves the application to Onboarding. They upload documents after signing in.', 'Invite Sent', x => A.applicationInvited(s, a, x), 'Moved to onboarding.')}>Invite Sent</Btn>}
      {(stage === 'Rejected' || stage === 'Expired') && <Btn kind="ink" busy={busy === 'o'} onClick={() => act('o', 'Re-open this application?', '', 'Re-open', x => A.reopenApplication(s, a, x), 'Re-opened.', true)}>Re-open Application</Btn>}
      {live && !edit && <Btn onClick={() => setEdit(true)}>Edit</Btn>}
      {live && <Btn kind="bad" busy={busy === 'x'} onClick={() => act('x', 'Reject this application?', 'Any refund is done by the owner in Stripe.', 'Reject', x => A.rejectApplication(s, a, x), 'Rejected.', true, true)}>Reject</Btn>}</>}>
    {stage !== 'Rejected' && stage !== 'Expired' && <><div className={styles.steps} role="img" aria-label={`Step ${Math.min(step + 1, 6)} of 6: ${STEPS[Math.min(step, 5)]}`}>{STEPS.map((x, i) => <i key={x} className={i < step ? styles.d : i === step ? styles.n : ''} />)}</div><div className={styles.stepNames}>{STEPS.map((x, i) => <small key={x} className={i === step ? styles.n : ''}>{x}{x === 'Documents' && n.length ? ` (${have(n)} of ${n.length})` : ''}</small>)}</div><br /></>}
    {edit ? <Form onSubmit={() => { run('e', () => A.editApplication(s, a, f, f.note), 'Changes saved.').then(k => { if (k) { set('note')(''); setEdit(false); } }).catch(() => undefined); }}>
      <Text label="Contact name" value={f.contact} onChange={set('contact')} /><Text label="Phone" type="tel" value={f.phone} onChange={set('phone')} /><Select label="Plan" value={f.plan} onChange={set('plan')} options={plans} />
      <Text label="Collection day" hint="1 to 15" type="number" value={f.day} onChange={set('day')} /><Text label="Team size" hint="1 to 50" type="number" value={f.team} onChange={set('team')} /><Text label="Note" hint="Optional" value={f.note} onChange={set('note')} />
      <div className={cx(styles.acts, styles.wide)}><Btn onClick={() => setEdit(false)}>Go Back</Btn><Btn submit kind="ink" off={!A.whole(f.day, 1, 15) || !A.whole(f.team, 1, 50)} why="Collection day must be 1 to 15 and team size 1 to 50." busy={busy === 'e'}>Save Changes</Btn></div></Form>
      : <Facts of={[['Plan', (plans.filter(p => p[0] === a.PlanId)[0] || [])[1] || a.PlanId], ['Collection day', a.CollectionDay], ['Team size', a.TeamSize], ['Phone', a.Phone], ['Pays by', a.PayMethod], ['Applied', date(a.Created)], ['Paid', date(a.PaidAt)], ['Link expires', stage === 'PaymentPending' ? date(a.ExpiresAt) : ''], ['From', a.Source], ['Decided', a.DecidedAt ? `${dateTime(a.DecidedAt)}, ${a.DecidedBy || ''}` : '']]} />}
    {live && <Sec title="Invite Checklist"><Switch label="Invite sent" value={inv.InviteSent} off={!ok || !!busy} onChange={flip('InviteSent')} /><Switch label="Invite accepted" value={inv.InviteAccepted} off={!ok || !!busy} onChange={flip('InviteAccepted')} /><Switch label="Added to the members group" value={inv.GroupAdded} off={!ok || !!busy} onChange={flip('GroupAdded')} /></Sec>}
    <Sec title={`Documents (${have(n)} of ${n.length}${missing ? `, ${missing} to send` : ''})`} actions={member && <Go to={['onboarding', 'documents', member.Id]}>Review</Go>}><Rows empty="No documents are required." of={n.map(x => ({ key: x.type.Id, title: x.type.Label || x.type.DocType, side: <Word t={x.tone}>{x.word}</Word> }))} /></Sec>
    {a.Note && <Sec title="Notes"><p className={styles.pre}>{a.Note}</p></Sec>}
  </Detail>;
}
function NewApplication(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const plans = usePlans(); const [f, set] = useForm<A.IApplication>({ business: '', contact: '', email: '', phone: '', plan: '', day: '', team: '' }); const why: string = A.applicationProblem(f);
  const add = (): void => { if (!why) { run('a', () => A.createApplication(s, f).then(id => go('onboarding', 'applications', id)), 'Application created.').catch(() => undefined); } };
  return <Detail title="New Application" sub="No payment link is sent. Payment is arranged outside Avenue for now." acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 'a'} onClick={add}>Create Application</Btn>}><Form onSubmit={add}>
    <Text label="Business name" value={f.business} onChange={set('business')} max={255} /><Text label="Contact name" value={f.contact} onChange={set('contact')} /><Text label="E-mail" type="email" value={f.email} onChange={set('email')} /><Text label="Phone" hint="Optional" type="tel" value={f.phone} onChange={set('phone')} />
    <Select label="Plan" value={f.plan} onChange={set('plan')} options={plans} /><Text label="Collection day" hint="1 to 15, optional" type="number" value={f.day} onChange={set('day')} /><Text label="Team size" hint="1 to 50, optional" type="number" value={f.team} onChange={set('team')} /></Form></Detail>;
}
function MemberDocs({ m }: { m: IAvenueMembers }): JSX.Element {
  const n: INeed[] = useNeeds()(m.MemberId, m.PlanId);
  return <Detail name={m.BusinessName || ''} title={m.BusinessName || m.MemberId} sub={m.MemberId} word={<Word t={have(n) === n.length ? 'ok' : 'warn'}>{have(n)} of {n.length} sent</Word>}>
    <Rows empty="No documents are required." of={n.map(x => ({ key: x.type.Id, title: x.type.Label || x.type.DocType, sub: x.doc ? [x.doc.ExpiryDate ? `Expires ${date(x.doc.ExpiryDate)}` : '', x.doc.DocNumber ? `No. ${x.doc.DocNumber}` : '', x.doc.RejectedReason].filter(v => v).join(', ') : 'Not sent yet', side: <Word t={x.tone}>{x.word}</Word>, acts: x.doc && <DocActs d={x.doc} reject /> }))} />
  </Detail>;
}
export function Onboarding(): JSX.Element {
  const route = useRoute(); const now = useNow(); const { can } = useStaff(); const ap = useList('AvenueApplicants'); const mem = useList('AvenueMembers'); const need = useNeeds(); const [show, setShow] = React.useState<string>('open');
  const tab: string = route[1] === 'documents' ? 'documents' : 'applications'; const stage = (a: IAvenueApplicants): string => A.stageOf(a, now); const closed: string[] = ['Active', 'Rejected', 'Expired'];
  const apps = ap.rows.filter(a => show === 'all' || (show === 'open' ? closed.indexOf(stage(a)) < 0 : stage(a) === show)).sort((a, b) => Date.parse(b.Created || '') - Date.parse(a.Created || ''));
  const people = mem.rows.filter(m => m.Status !== 'Inactive').map(m => ({ m, n: need(m.MemberId, m.PlanId) }));
  const refused = (n: INeed[]): number => n.filter(x => x.word === 'Rejected').length; const todo = (n: INeed[]): number => n.filter(x => x.word === 'To verify').length; people.sort((a, b) => todo(b.n) - todo(a.n) || (a.m.BusinessName || '').localeCompare(b.m.BusinessName || ''));
  return <Page title="Onboarding" base="onboarding" tab={tab} tabs={[{ id: 'applications', label: 'Applications', n: ap.rows.filter(a => ['Paid', 'InviteNeeded', 'Onboarding'].indexOf(stage(a)) >= 0).length }, { id: 'documents', label: 'Documents', n: people.reduce((c, p) => c + todo(p.n), 0) }]} actions={can('ManageMembers') && <Go to={['onboarding', 'applications', 'new']} className={cx(styles.btn, styles.ink)}>New Application</Go>}>
    {tab === 'applications' ? <Split key="a" state={ap} rows={apps} all={ap.rows} id={a => String(a.Id)} base={['onboarding', tab]} open={route[2]} back="Applications" find={a => `${a.BusinessName} ${a.ContactName} ${a.Email}`} findLabel="Search applications" empty="No applications here." create={can('ManageMembers') && <NewApplication />}
      tools={<select className={styles.pick} aria-label="Show" value={show} onChange={e => setShow(e.target.value)}><option value="open">In Progress</option><option value="all">All</option>{Object.keys(STAGE).map(k => <option key={k} value={k}>{STAGE[k].word}</option>)}</select>}
      row={a => { const x = STAGE[stage(a)]; const n = need(a.Email, a.PlanId); return { name: a.BusinessName || a.Email || '', title: a.BusinessName || a.Email, sub: <>{a.ContactName}<br />{have(n)} of {n.length} documents</>, side: <Word t={x && x.tone}>{x ? x.word : stage(a)}</Word> }; }} detail={a => <Application a={a} />} />
      : <Split key="d" state={mem} rows={people} id={p => String(p.m.Id)} base={['onboarding', tab]} open={route[2]} back="Documents" find={p => `${p.m.BusinessName} ${p.m.MemberId}`} findLabel="Search members" empty="No members yet."
        row={p => ({ name: p.m.BusinessName || '', title: p.m.BusinessName || p.m.MemberId, sub: `${have(p.n)} of ${p.n.length} sent`, side: todo(p.n) ? <Word t="warn">{todo(p.n)} to verify</Word> : refused(p.n) ? <Word t="bad">{refused(p.n)} rejected</Word> : have(p.n) < p.n.length ? <Word t="bad">{p.n.length - have(p.n)} missing</Word> : <Word t="ok">Complete</Word> })} detail={p => <MemberDocs m={p.m} />} />}
  </Page>;
}
