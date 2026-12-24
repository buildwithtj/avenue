import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useEquipmentNames, useFacility, useList, useMemberName, useNow, useStaff } from './context';
import { Avatar, Btn, Count, Empty, Go, Icon, Page, Panel, Ready, Select, Seg, Text, Word, cx, useForm, useThumb } from './ui';
import { standing, useDecide } from './Reservations';
import * as A from '../../staff/actions';
import { type Booking, type Tone, approval, failedToReview, missedEntries, overdueExits, phase } from '../../staff/rules';
import { date, dayLabel, dayLong, dayOf, hours, money, monthLong, plural, range, time, toUtc, today, when, zone } from '../../staff/format';

interface ILine { key: number; name: string; sub: string; a: string; b?: string; word?: string; tone?: Tone; acts?: React.ReactNode; to: (string | number)[] }
interface IQueue { id: string; label: string; icon: string; tone?: Tone; all: (string | number)[]; empty: string; lines: ILine[]; of: { loading: boolean; error?: string; refresh(): Promise<void> }[] }
const LINES: number = 5;

/** A notice for everybody, or an e-mail for one member. Both are the same writes as the Notices page. */
function Post(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const members = useList('AvenueMembers').rows.filter(m => m.Status === 'Active'); const fac = useFacility();
  const [f, set, reset] = useForm({ to: 'all', member: '', title: '', body: '' });
  const one: boolean = f.to === 'one'; const mail: A.IMail = { audience: A.AUDIENCES[2], business: '', memberId: f.member, heading: f.title, message: f.body };
  const why: string = one && !f.member ? 'Choose the member.' : one ? A.mailProblem(mail, members) : !f.title.trim() || !f.body.trim() ? 'Enter a heading and the text.' : '';
  const send = (): void => {
    s.ask(one ? { title: 'Send this e-mail?', text: `To ${f.member}. An e-mail cannot be taken back.${fac && fac.MemberEmailsOn === false ? ' Member e-mails are off in Setup, so nothing is sent.' : ''} Do not include payment, compliance or health details.`, yes: 'Send E-mail' } : { title: 'Publish this notice?', text: 'Every member sees it in the portal for 24 hours.', yes: 'Publish' })
      .then(n => (n === undefined ? false : run('p', () => (one ? A.saveMail(s, mail, true) : A.publishNotice(s, { title: f.title, body: f.body, category: 'General', pinned: false, hours: '24' }).then(x => { if (x) { throw new Error(x); } })), one ? 'Sending. See Notices, E-mail.' : 'Published.')))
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
  const bk = useList('AvenueBookings'); const eqs = useList('AvenueEquipment'); const cis = useList('AvenueCheckIns'); const ci = cis.rows; const ap = useList('AvenueApplicants'); const apps = ap.rows; const ms = useList('AvenueMembers'); const mem = ms.rows;
  const iv = useList('AvenueInvoices'); const inv = iv.rows; const dc = useList('AvenueMemberDocuments'); const docs = dc.rows; const sc = useList('AvenueSupportCases'); const sup = sc.rows; const cc = useList('AvenueComplianceCases'); const cmp = cc.rows; const led = useList('AvenueHoursLedger'); const pl = useList('AvenuePlans');
  const tiles = useThumb<HTMLDivElement>(); const [open, setOpen] = React.useState<string>('pending'); const [look, setLook] = React.useState<string>('today');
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
    { id: 'pending', label: 'Pending Reservations', icon: 'res', tone: 'warn', all: ['reservations', 'pending'], empty: 'No pending reservations.', of: [bk, eqs], lines: pend.map(line) },
    { id: 'conflicts', label: 'Conflicts', icon: 'warn', tone: 'bad', all: ['reservations', 'pending'], empty: 'No conflicts.', of: [bk, eqs], lines: clash.map(line) },
    { id: 'new', label: 'New Member Requests', icon: 'add', tone: 'warn', all: ['onboarding', 'applications'], empty: 'No new member requests.', of: [ap], lines: apps.filter(a => ['PaymentPending', 'Paid', 'InviteNeeded'].indexOf(A.stageOf(a, now)) >= 0).map(a => ({ key: a.Id, name: a.BusinessName || a.Email || '', sub: a.ContactName || a.Email || '', a: a.PlanId || '', b: `Applied ${date(a.Created)}`, word: A.stageOf(a, now) === 'PaymentPending' ? 'Not paid' : A.stageOf(a, now) === 'Paid' ? 'Paid' : 'Invite needed', tone: 'warn', to: ['onboarding', 'applications', a.Id], acts: view(['onboarding', 'applications', a.Id]) })) },
    { id: 'onb', label: 'Members Onboarding', icon: 'mem', all: ['onboarding', 'documents'], empty: 'No members onboarding.', of: [ms], lines: mem.filter(m => m.Status === 'Onboarding' || m.Status === 'Paid' || m.Status === 'Invited').map(m => ({ key: m.Id, name: m.BusinessName || '', sub: m.MemberId || '', a: m.PlanId || 'No plan yet', word: m.Status || '', to: ['onboarding', 'documents', m.Id], acts: view(['onboarding', 'documents', m.Id], 'Documents') })) },
    ...(!can('ViewPayments') ? [] : [{ id: 'pay', label: 'Outstanding Payments', icon: 'pay', tone: 'bad', all: ['payments', 'invoices'], empty: 'No outstanding payments.', of: [iv], lines: inv.filter(i => i.Status === 'open').sort((a, b) => at(a.DueDate) - at(b.DueDate)).map(i => ({ key: i.Id, name: name(i.MemberId), sub: `${i.Kind || 'Invoice'} ${i.Number || ''}`, a: money(i.AmountDueCents), b: i.DueDate ? `Due ${date(i.DueDate)}` : '', word: late(i) ? 'Overdue' : 'Open', tone: late(i) ? 'bad' : 'warn', to: ['payments', 'invoices', i.Id], acts: view(['payments', 'invoices', i.Id]) })) } as IQueue]),
    { id: 'docs', label: 'Expired Compliance Documents', icon: 'doc', tone: 'bad', all: ['compliance', 'documents'], empty: 'No expired documents.', of: [dc], lines: docs.filter(x => x.DocStatus === 'Expired' && !x.SupersededBy).sort((a, b) => at(a.ExpiryDate) - at(b.ExpiryDate)).map(x => ({ key: x.Id, name: name(x.MemberId), sub: x.DocType || '', a: `Expired ${date(x.ExpiryDate)}`, word: 'Expired', tone: 'bad', to: ['compliance', 'documents', x.Id], acts: view(['compliance', 'documents', x.Id]) })) },
    { id: 'msg', label: 'Messages', icon: 'msg', tone: 'warn', all: ['messages'], empty: 'No messages waiting for a reply.', of: [sc], lines: sup.filter(c => c.Status === 'Open').map(c => ({ key: c.Id, name: name(c.MemberId), sub: c.Subject || '', a: c.Category || '', b: when(c.CreatedAt || c.Created), word: 'Waiting', tone: 'warn', to: ['messages', c.Id], acts: view(['messages', c.Id], 'Reply') })) }
  ];
  const n = (xs: unknown[]): number => xs.length;
  const soon: number = (fac && fac.CheckoutAlertMinutes) || 0; const okd = bk.rows.filter(b => b.Status === 'Approved'); const left = (b: Booking): number => at(b.ActualEndUtc || b.EndUtc);
  const also: [string, number, (string | number)[]][] = ([
    ['Starting in the next 2 hours', n(okd.filter(b => at(b.StartUtc) > now && at(b.StartUtc) <= now + 7200000)), ['reservations', 'approved']],
    [`Ending in the next ${soon} minutes`, n(okd.filter(b => at(b.StartUtc) <= now && left(b) > now && left(b) <= now + soon * 60000)), ['reservations', 'approved']],
    ['Cancellation requests', n(bk.rows.filter(b => b.Status === 'Approved' && b.CancelRequestedAt)), ['reservations', 'approved']],
    ['Additional Hours requests', n(bk.rows.filter(b => b.Status === 'Approved' && b.ExtensionDecision === 'Pending')), ['reservations', 'hours']],
    ['Documents to verify', n(docs.filter(x => !x.Verified && !x.SupersededBy)), ['compliance', 'documents']], ['Documents expiring', n(docs.filter(x => x.DocStatus === 'Expiring' && !x.SupersededBy)), ['compliance', 'documents']],
    ['Checklists to follow up', n(failedToReview(ci, now)), ['checkins', 'followup']], ['Check-Ins missed', n(missedEntries(bk.rows, ci, now)), ['checkins', 'followup']], ['Check-Outs overdue', n(overdueExits(bk.rows, ci, now)), ['checkins', 'followup']],
    ['Compliance cases to review', n(cmp.filter(c => c.Status === 'Open')), ['compliance', 'cases']], ['Reservation holds active', n(cmp.filter(c => c.Active)), ['compliance', 'cases']],
    ['New members to approve', n(apps.filter(a => A.stageOf(a, now) === 'Onboarding')), ['onboarding', 'applications']], ['Staff alert e-mail is not set', fac && !fac.StaffAlertEmail ? 1 : 0, ['setup', 'emails']]
  ] as [string, number, (string | number)[]][]).filter(x => x[1] > 0);
  const day = bk.rows.filter(b => b.Status === 'Approved' && !!b.StartUtc && !!b.EndUtc && dayOf(b.StartUtc) <= today() && at(b.EndUtc) > Date.parse(toUtc(today(), '00:00'))).sort((a, b) => at(a.StartUtc) - at(b.StartUtc));
  const h: number = Number(new Date(now).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit' })) % 24;
  const q: IQueue = queues.filter(x => x.id === open)[0] || queues[0];
  // A number is shown only once its list was read: a list still loading, or one that failed, is never a zero.
  const count = (x: IQueue): React.ReactNode => (x.of.some(s => s.error) ? <span aria-label="Not available">!</span> : x.of.some(s => s.loading) ? <span aria-label="Loading">–</span> : <Count n={x.lines.length} />);
  const month: string = today().slice(0, 7); const recent = bk.rows.filter(b => b.Status !== 'Approved' || !!b.RequestedAt).slice().sort((a, b) => at(b.RequestedAt || b.Created) - at(a.RequestedAt || a.Created)).slice(0, 8);
  const used: Record<string, number> = {}; led.rows.forEach(r => { if (r.Period === month && r.MemberId) { const k: string = r.MemberId.toLowerCase(); used[k] = (used[k] || 0) + (r.Hours || 0); } });
  const hrs = Object.keys(used).filter(k => used[k] > 0).sort((a, b) => used[b] - used[a]).map(k => { const m = mem.filter(x => (x.MemberId || '').toLowerCase() === k)[0]; const p = m && pl.rows.filter(x => x.PlanId === m.PlanId)[0]; return { k, id: m && m.Id, used: used[k], cap: p && p.MonthlyHours }; });

  const dayPanel: JSX.Element = <Panel title="Reservations for the Day" className={styles.day} actions={<Go to={['calendar']}>Open Calendar</Go>}><Ready of={[bk, eqs]}>{() => (day.length ? <ul>{day.map(b => {
    const p = phase(b, ci, now); return <li key={b.Id} className={cx(p.word === 'In Progress' && styles.now, now > at(b.ActualEndUtc || b.EndUtc) && p.tone === 'mute' && styles.past)}><span className={styles.tx}><b>{time(b.StartUtc)}</b><span>{time(b.EndUtc)}</span></span><i /><Go to={['reservations', 'approved', b.Id]} className={styles.plain}><span className={styles.tx}><b>{name(b.MemberId)}</b><span>{names(b)}</span></span></Go><Word t={p.tone}>{p.word}</Word></li>;
  })}</ul> : <Empty>No reservations today.</Empty>)}</Ready></Panel>;
  const recentPanel: JSX.Element = <Panel title="Recent Requests"><Ready of={[bk, eqs]}>{() => (recent.length ? <ul className={styles.recent}>{recent.map(b => <li key={b.Id}><Go to={['reservations', b.Status === 'Pending' ? 'pending' : 'approved', b.Id]} className={styles.plain}><span className={styles.tx}><b>{name(b.MemberId)}</b><span>{dayLabel(dayOf(b.StartUtc || new Date()))}, {range(b.StartUtc, b.EndUtc)}</span></span></Go><Word t={b.Status === 'Pending' ? 'warn' : b.Status === 'Approved' ? 'ok' : 'mute'}>{b.Status}</Word></li>)}</ul> : <Empty>No requests yet.</Empty>)}</Ready></Panel>;
  const hoursPanel: JSX.Element = <Panel title={`Hours in ${monthLong(today())}`}><Ready of={[led, ms, pl]}>{() => (hrs.length ? <ul className={styles.hrs2}>{hrs.slice(0, 8).map(x => <li key={x.k}><Go to={x.id ? ['members', x.id, 'hours'] : ['members']}><span>{name(x.k)}<small className={cx(!!x.cap && x.used > x.cap && styles.bad)}>{hours(x.used)}{x.cap ? ` of ${hours(x.cap)}` : ', no plan'}</small></span>{!!x.cap && <i><i className={cx(x.used > x.cap && styles.ov)} style={{ transform: `scaleX(${Math.min(1, x.used / x.cap)})` }} /></i>}</Go></li>)}</ul> : <Empty>No hours reserved this month.</Empty>)}</Ready>{hrs.length > 8 && <p className={styles.mute}>{plural(hrs.length - 8, 'more member')} under Members.</p>}</Panel>;
  const alsoPanel: JSX.Element | false = !!also.length && <Panel title="Also Needs Attention"><ul className={styles.also}>{also.map(([t, c, to]) => <li key={t}><Go to={to}><span>{t}</span>{t.indexOf('e-mail') < 0 && <b className={styles.warn}>{c}</b>}<Icon n="r" /></Go></li>)}</ul></Panel>;
  // One of these at a time, so the Dashboard is not a long page to scroll.
  const looks: [string, string, React.ReactNode][] = ([['today', 'Today', dayPanel], ...(phone && alsoPanel ? [['also', 'To Do', alsoPanel]] : []), ['recent', 'Recent', recentPanel], ['hours', 'Hours', hoursPanel], ...(phone && can('PostNotices') ? [['post', 'Post', <Post key="post" />]] : [])]) as [string, string, React.ReactNode][];
  const shown = looks.filter(x => x[0] === look)[0] || looks[0];
  const looking: JSX.Element = <div className={styles.stack}><Seg label="Show" options={looks.map(x => [x[0], x[1]] as [string, string])} value={shown[0]} onChange={setLook} />{shown[2]}</div>;
  return <Page title={`Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${me.name.split(' ')[0] || 'there'}`} sub={`${dayLong(today())}, ${time(new Date(now).toISOString())} ${zone()}`} actions={ok && <Btn kind="ink" onClick={() => go('reservations', 'reserve')}>Reserve for a Member</Btn>}>
    {phone ? <><section className={cx(styles.pn, styles.queue)} aria-label="Needs attention"><ul>{queues.map(x => <li key={x.id}><Go to={x.all}><Icon n={x.icon} /><span>{x.label}</span><strong className={x.lines.length ? styles[x.tone || 'none'] : styles.mute}>{count(x)}</strong><Icon n="r" /></Go></li>)}</ul></section>{looking}</>
      : <><section className={cx(styles.pn, styles.inbox)} aria-label="Needs attention"><div className={styles.tiles} role="tablist" aria-label="Needs attention" ref={tiles}><i className={styles.thumb} aria-hidden="true" />{queues.map(x => <button key={x.id} type="button" role="tab" aria-selected={x.id === q.id} data-on={x.id === q.id} className={cx(styles.ti, x.id === q.id && styles.on)} onClick={() => setOpen(x.id)}><strong className={x.lines.length ? styles[x.tone || 'none'] : styles.mute}>{count(x)}</strong><span>{x.label}</span></button>)}</div>
          <div className={styles.work} key={q.id}><div className={styles.hd}><h2>{q.label}</h2><Go to={q.all}>View All{q.lines.length > LINES ? ` (${q.lines.length})` : ''}</Go></div><Ready of={q.of}>{() => (q.lines.length ? <ul className={styles.wk}>{q.lines.slice(0, LINES).map(l => <li key={l.key}><Avatar name={l.name} /><Go to={l.to} className={styles.plain}><span className={styles.tx}><b>{l.name}</b><span>{l.sub}</span></span></Go><span className={styles.tx}><b>{l.a}</b>{l.b && <span>{l.b}</span>}</span><Word t={l.tone}>{l.word}</Word><span className={styles.acts}>{l.acts}</span></li>)}</ul> : <Empty>{q.empty}</Empty>)}</Ready></div></section>
        <div className={styles.home}>{looking}{alsoPanel}{can('PostNotices') && <Post />}</div></>}
  </Page>;
}
