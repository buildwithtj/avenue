import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useEquipmentNames, useFacility, useList, useMemberName, useNow, useStaff } from './context';
import { Avatar, Btn, Empty, Go, Icon, Page, Panel, Ready, Select, Seg, Text, Word, cx, useForm } from './ui';
import { standing, useDecide } from './Reservations';
import * as A from '../../staff/actions';
import { type Booking, type Tone, approval, failedToReview, missedEntries, overdueExits, phase } from '../../staff/rules';
import { date, dayLabel, dayLong, dayOf, money, range, time, today, when, zone } from '../../staff/format';

interface ILine { key: number; name: string; sub: string; a: string; b?: string; word?: string; tone?: Tone; acts?: React.ReactNode; to: (string | number)[] }
interface IQueue { id: string; label: string; icon: string; tone?: Tone; all: (string | number)[]; empty: string; lines: ILine[] }
const LINES: number = 5;

/** A notice for everybody, or an e-mail for one member. Both are the same writes as the Notices page. */
function Post(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const members = useList('AvenueMembers').rows.filter(m => m.Status === 'Active');
  const [f, set, reset] = useForm({ to: 'all', member: '', title: '', body: '' });
  const one: boolean = f.to === 'one'; const mail: A.IMail = { audience: A.AUDIENCES[2], business: '', memberId: f.member, heading: f.title, message: f.body };
  const why: string = one && !f.member ? 'Choose the member.' : one ? A.mailProblem(mail, members) : !f.title.trim() || !f.body.trim() ? 'Enter a heading and the text.' : '';
  const send = (): void => {
    s.ask(one ? { title: 'Send this e-mail?', text: `To ${f.member}. An e-mail cannot be taken back. No payment, compliance or health details in an e-mail.`, yes: 'Send E-mail' } : { title: 'Publish this notice?', text: 'Every member sees it in the portal for 24 hours.', yes: 'Publish' })
      .then(n => (n === undefined ? false : run('p', () => (one ? A.saveMail(s, mail, true) : A.publishNotice(s, { title: f.title, body: f.body, category: 'General', pinned: false, hours: '24' })), one ? 'Sending. The result is under Notices, E-mail.' : 'Published.')))
      .then(k => { if (k) { reset({ to: f.to, member: '', title: '', body: '' }); } }).catch(() => undefined);
  };
  return <Panel title="Post a Notice"><div className={styles.form}>
    <Seg label="Send to" value={f.to} onChange={set('to')} options={[['all', 'All Members'], ['one', 'One Member']]} />
    {one && <Select label="Member" value={f.member} onChange={set('member')} options={members.map(m => [m.MemberId || '', m.BusinessName || m.MemberId || ''])} />}
    <Text wide label="Heading" value={f.title} max={one ? 120 : 255} onChange={set('title')} />
    <Text label="Text" area={4} max={4000} value={f.body} onChange={set('body')} />
    <div className={cx(styles.acts, styles.wide)}><Go to={['notices']}>All Notices</Go><Btn kind="ink" off={!!why} why={why} busy={busy === 'p'} onClick={send}>{one ? 'Send E-mail' : 'Publish'}</Btn></div>
  </div></Panel>;
}

export function Dashboard(): JSX.Element {
  const { me, phone, can } = useStaff(); const now = useNow(); const name = useMemberName(); const names = useEquipmentNames(); const d = useDecide(); const fac = useFacility();
  const bk = useList('AvenueBookings'); const eqs = useList('AvenueEquipment'); const ci = useList('AvenueCheckIns').rows; const apps = useList('AvenueApplicants').rows; const mem = useList('AvenueMembers').rows;
  const inv = useList('AvenueInvoices').rows; const docs = useList('AvenueMemberDocuments').rows; const sup = useList('AvenueSupportCases').rows; const cmp = useList('AvenueComplianceCases').rows;
  const [open, setOpen] = React.useState<string>('pending');
  const eq = eqs.rows; const at = (v?: string | null): number => Date.parse(v || '') || 0; const ok: boolean = can('ApproveBookings');

  const line = (b: Booking): ILine => {
    const w = standing(b, approval(b, bk.rows, eq, now)); const to = ['reservations', 'pending', b.Id];
    return { key: b.Id, name: name(b.MemberId), sub: names(b), a: dayLabel(dayOf(b.StartUtc || new Date())), b: range(b.StartUtc, b.EndUtc), word: w.word, tone: w.tone, to,
      acts: !ok ? undefined : b.CancelRequestedAt ? <Btn kind="ink" busy={d.busy === `w${b.Id}`} onClick={() => d.withdraw(b)}>Withdraw</Btn> : <><Btn busy={d.busy === `d${b.Id}`} onClick={() => d.decline(b)}>Decline</Btn>
        {w.tone === 'ok' ? <Btn kind="ink" busy={d.busy === `a${b.Id}`} onClick={() => d.approve(b)}>Approve</Btn> : <Btn kind="ink" onClick={() => go(...to)}>Review</Btn>}</> };
  };
  const view = (to: (string | number)[], t: string = 'Open'): React.ReactNode => <Btn onClick={() => go(...to)}>{t}</Btn>;
  const pend = bk.rows.filter(b => b.Status === 'Pending').sort((a, b) => at(a.RequestedAt || a.Created) - at(b.RequestedAt || b.Created));
  const clash = pend.filter(b => !b.CancelRequestedAt && at(b.StartUtc) >= now && !approval(b, bk.rows, eq, now).ok);
  const late = (i: { DueDate?: string | null }): boolean => !!i.DueDate && dayOf(i.DueDate) < today();
  const queues: IQueue[] = [
    { id: 'pending', label: 'Pending Reservations', icon: 'res', tone: 'warn', all: ['reservations', 'pending'], empty: 'No requests are waiting.', lines: pend.map(line) },
    { id: 'conflicts', label: 'Conflicts', icon: 'warn', tone: 'bad', all: ['reservations', 'pending'], empty: 'No waiting request conflicts with another.', lines: clash.map(line) },
    { id: 'new', label: 'New Member Requests', icon: 'add', tone: 'warn', all: ['onboarding', 'applications'], empty: 'No new requests.', lines: apps.filter(a => ['PaymentPending', 'Paid', 'InviteNeeded'].indexOf(A.stageOf(a, now)) >= 0).map(a => ({ key: a.Id, name: a.BusinessName || a.Email || '', sub: a.ContactName || a.Email || '', a: a.PlanId || '', b: `Applied ${date(a.Created)}`, word: A.stageOf(a, now) === 'PaymentPending' ? 'Not paid' : A.stageOf(a, now) === 'Paid' ? 'Paid' : 'Invite needed', tone: 'warn', to: ['onboarding', 'applications', a.Id], acts: view(['onboarding', 'applications', a.Id]) })) },
    { id: 'onb', label: 'Members Onboarding', icon: 'mem', all: ['onboarding', 'documents'], empty: 'Nobody is onboarding.', lines: mem.filter(m => m.Status === 'Onboarding' || m.Status === 'Paid' || m.Status === 'Invited').map(m => ({ key: m.Id, name: m.BusinessName || '', sub: m.MemberId || '', a: m.PlanId || 'No plan yet', word: m.Status || '', to: ['onboarding', 'documents', m.Id], acts: view(['onboarding', 'documents', m.Id], 'Documents') })) },
    { id: 'pay', label: 'Outstanding Payments', icon: 'pay', tone: 'bad', all: ['payments', 'invoices'], empty: 'No invoice is open.', lines: inv.filter(i => i.Status === 'open').sort((a, b) => at(a.DueDate) - at(b.DueDate)).map(i => ({ key: i.Id, name: name(i.MemberId), sub: `${i.Kind || 'Invoice'} ${i.Number || ''}`, a: money(i.AmountDueCents), b: i.DueDate ? `Due ${date(i.DueDate)}` : '', word: late(i) ? 'Overdue' : 'Open', tone: late(i) ? 'bad' : 'warn', to: ['payments', 'invoices', i.Id], acts: view(['payments', 'invoices', i.Id]) })) },
    { id: 'docs', label: 'Expired Compliance Documents', icon: 'doc', tone: 'bad', all: ['compliance', 'documents'], empty: 'No document has expired.', lines: docs.filter(x => x.DocStatus === 'Expired' && !x.SupersededBy).sort((a, b) => at(a.ExpiryDate) - at(b.ExpiryDate)).map(x => ({ key: x.Id, name: name(x.MemberId), sub: x.DocType || '', a: `Expired ${date(x.ExpiryDate)}`, word: 'Expired', tone: 'bad', to: ['compliance', 'documents', x.Id], acts: view(['compliance', 'documents', x.Id]) })) },
    { id: 'msg', label: 'Messages', icon: 'msg', tone: 'warn', all: ['messages'], empty: 'No message is waiting for a reply.', lines: sup.filter(c => c.Status === 'Open').map(c => ({ key: c.Id, name: name(c.MemberId), sub: c.Subject || '', a: c.Category || '', b: when(c.CreatedAt || c.Created), word: 'Waiting', tone: 'warn', to: ['messages', c.Id], acts: view(['messages', c.Id], 'Reply') })) }
  ];
  const n = (xs: unknown[]): number => xs.length;
  const also: [string, number, (string | number)[]][] = ([
    ['Asked to cancel', n(bk.rows.filter(b => b.Status === 'Approved' && b.CancelRequestedAt)), ['reservations', 'approved']],
    ['Additional hours to decide', n(bk.rows.filter(b => b.Status === 'Approved' && b.ExtensionDecision === 'Pending')), ['reservations', 'hours']],
    ['Documents to verify', n(docs.filter(x => !x.Verified && !x.SupersededBy)), ['compliance', 'documents']], ['Documents expiring', n(docs.filter(x => x.DocStatus === 'Expiring' && !x.SupersededBy)), ['compliance', 'documents']],
    ['Checklists to follow up', n(failedToReview(ci, now)), ['checkins', 'followup']], ['Check-Ins missed', n(missedEntries(bk.rows, ci, now)), ['checkins', 'followup']], ['Check-Outs overdue', n(overdueExits(bk.rows, ci, now)), ['checkins', 'followup']],
    ['Compliance cases to review', n(cmp.filter(c => c.Status === 'Open')), ['compliance', 'cases']], ['Reservation holds active', n(cmp.filter(c => c.Active)), ['compliance', 'cases']],
    ['Applications to approve', n(apps.filter(a => A.stageOf(a, now) === 'Onboarding')), ['onboarding', 'applications']], ['Staff alert e-mail is not set', fac && !fac.StaffAlertEmail ? 1 : 0, ['setup', 'emails']]
  ] as [string, number, (string | number)[]][]).filter(x => x[1] > 0);
  const day = bk.rows.filter(b => b.Status === 'Approved' && dayOf(b.StartUtc || 0 as unknown as string) === today()).sort((a, b) => at(a.StartUtc) - at(b.StartUtc));
  const h: number = Number(new Date(now).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit' })) % 24;
  const q: IQueue = queues.filter(x => x.id === open)[0];

  const dayPanel: JSX.Element = <Panel title="Reservations for the Day" className={styles.day} actions={<Go to={['calendar']}>Open Calendar</Go>}><Ready of={[bk, eqs]}>{() => (day.length ? <ul>{day.map(b => {
    const p = phase(b, ci, now); return <li key={b.Id} className={cx(p.word === 'In the kitchen' && styles.now, now > at(b.ActualEndUtc || b.EndUtc) && p.tone === 'mute' && styles.past)}><span className={styles.tx}><b>{time(b.StartUtc)}</b><span>{time(b.EndUtc)}</span></span><Go to={['reservations', 'approved', b.Id]} className={styles.plain}><span className={styles.tx}><b>{name(b.MemberId)}</b><span>{names(b)}</span></span></Go><Word t={p.tone}>{p.word}</Word></li>;
  })}</ul> : <Empty>No reservations today.</Empty>)}</Ready></Panel>;
  const alsoPanel: JSX.Element | false = !!also.length && <Panel title="Also Needs Attention"><ul className={styles.also}>{also.map(([t, c, to]) => <li key={t}><Go to={to}><span>{t}</span>{t.indexOf('e-mail') < 0 && <b className={styles.warn}>{c}</b>}<Icon n="r" /></Go></li>)}</ul></Panel>;
  return <Page flow title={`Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${me.name.split(' ')[0] || 'there'}`} sub={`${dayLong(today())}, ${time(new Date(now).toISOString())} ${zone()}`} actions={ok && <Btn kind="ink" onClick={() => go('reservations', 'reserve')}>Reserve for a Member</Btn>}>
    {phone ? <><section className={cx(styles.pn, styles.queue)} aria-label="Waiting for you"><ul>{queues.map(x => <li key={x.id}><Go to={x.all}><Icon n={x.icon} /><span>{x.label}</span><strong className={x.lines.length ? styles[x.tone || 'none'] : styles.mute}>{x.lines.length}</strong><Icon n="r" /></Go></li>)}</ul></section>{dayPanel}{alsoPanel}{can('PostNotices') && <Post />}</>
      : <><div className={styles.tiles} role="tablist" aria-label="Waiting for you">{queues.map(x => <button key={x.id} type="button" role="tab" aria-selected={x.id === open} className={cx(styles.ti, x.id === open && styles.on)} onClick={() => setOpen(x.id)}><strong className={x.lines.length ? styles[x.tone || 'none'] : styles.mute}>{x.lines.length}</strong><span>{x.label}</span></button>)}</div>
        <div className={styles.home}>
          <Panel title={q.label} className={styles.work} actions={<Go to={q.all}>View All{q.lines.length > LINES ? ` (${q.lines.length})` : ''}</Go>}><Ready of={[bk, eqs]}>{() => (q.lines.length ? <ul className={styles.wk} key={q.id}>{q.lines.slice(0, LINES).map(l => <li key={l.key}><Avatar name={l.name} /><Go to={l.to} className={styles.plain}><span className={styles.tx}><b>{l.name}</b><span>{l.sub}</span></span></Go><span className={styles.tx}><b>{l.a}</b>{l.b && <span>{l.b}</span>}</span><Word t={l.tone}>{l.word}</Word><span className={styles.acts}>{l.acts}</span></li>)}</ul> : <Empty>{q.empty}</Empty>)}</Ready></Panel>
          {dayPanel}<div className={styles.stack}>{alsoPanel}{can('PostNotices') && <Post />}</div>
        </div></>}
  </Page>;
}
