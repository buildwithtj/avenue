import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useEquipmentNames, useList, useMemberName, useNow, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Page, Ready, Rows, Sec, Select, Seg, Split, Switch, Text, Who, Word, cx, useForm } from './ui';
import { dayRange } from './Reservations';
import * as A from '../../staff/actions';
import type { IAvenueCheckIns, IAvenueEventChecklists, IAvenueStaffChecklistAnswers, IAvenueStaffChecklistItems, IAvenueStaffChecklistRuns } from '../../staff/schema.generated';
import { type Booking, failedToReview, missedEntries, overdueExits } from '../../staff/rules';
import { date, dateTime, dayLabel, plural, today, when } from '../../staff/format';

interface IAns { q: string; a: string; n: string; t: string; v: string; crit: boolean; bad: boolean }
/** A sent checklist: critical problems first, then other problems, then the rest. */
export function answersOf(json: string | null | undefined): IAns[] | undefined {
  try {
    const raw: unknown = JSON.parse(json || '[]'); if (!Array.isArray(raw)) { return undefined; }
    const s = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
    const xs: IAns[] = raw.map((r: Record<string, unknown>) => ({ q: s(r.q), a: s(r.a), n: s(r.n), t: s(r.t), v: s(r.v), crit: ['true', '1'].indexOf(s(r.c)) >= 0 || s(r.q).indexOf('CRITICAL') >= 0, bad: ['no', 'fail', 'nc', 'false', ''].indexOf(s(r.a).trim().toLowerCase()) >= 0 }));
    const rank = (x: IAns): number => (x.bad && x.crit ? 0 : x.bad ? 1 : 2);
    return xs.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(v => v.x);
  } catch { return undefined; }
}
export function Answers({ json }: { json: string | null | undefined }): JSX.Element {
  const xs: IAns[] | undefined = answersOf(json);
  if (!xs) { return <Sec title="Answers"><p className={styles.pre}>{json}</p></Sec>; }
  const bad: IAns[] = xs.filter(x => x.bad); const ok: IAns[] = xs.filter(x => !x.bad);
  const row = (x: IAns, i: number): { key: number; title: React.ReactNode; sub?: React.ReactNode; side: React.ReactNode } => ({ key: i, title: x.q, sub: [x.crit && x.bad && x.q.indexOf('CRITICAL') < 0 ? 'Critical' : '', x.v, x.n, x.t].filter(v => v).join(', '), side: <Word t={x.bad ? 'bad' : 'ok'}>{x.a || 'No answer'}</Word> });
  return <>{!!bad.length && <Sec title={`Needs Follow-Up (${bad.length})`}><Rows of={bad.map(row)} empty="" /></Sec>}<Sec title={`Passed (${ok.length})`}><Rows of={ok.map(row)} empty="Nothing passed." /></Sec></>;
}

const KIND: Record<string, string> = { Entry: 'Check-In', Exit: 'Check-Out', Wellness: 'Wellness Check' };
function useResolve(): { busy: string; log(key: string, title: string, f: (n: string) => Promise<void>): void } {
  const { ask } = useStaff(); const { busy, run } = useAction();
  return { busy, log: (key, title, f) => { ask({ title, yes: 'Save', note: 'What was done', required: true }).then(n => (n === undefined ? false : run(key, () => f(n), 'Follow-up saved.'))).catch(() => undefined); } };
}
function Session({ c }: { c: IAvenueCheckIns }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const names = useEquipmentNames(); const { busy, log } = useResolve();
  const b: Booking | undefined = useList('AvenueBookings').rows.filter(x => x.BookingId === c.BookingId)[0]; const failed: boolean = c.AllPassed === false;
  return <Detail name={name(c.MemberId || (b && b.MemberId))} title={name(c.MemberId || (b && b.MemberId))} sub={c.MemberId || (b && b.MemberId)} keys={[['Checklist', KIND[c.Kind || ''] || c.Kind, c.PersonName && `Sent by ${c.PersonName}`], ['Sent', when(c.SubmittedAt)], ['Reservation', b ? dayRange(b) : 'Not found', b && names(b)]]} word={<Word t={failed && !c.ResolvedAt ? 'bad' : 'ok'}>{!failed ? 'Passed' : c.ResolvedAt ? 'Followed up' : 'Needs follow-up'}</Word>}
    alert={c.ResolvedAt && <><p><b>{c.ResolutionNote}</b></p><p>{c.ResolvedBy}, {dateTime(c.ResolvedAt)}</p></>} tone="ok"
    acts={failed && !c.ResolvedAt && s.can('ManageDocuments') && <Btn kind="ink" busy={busy === 'r'} onClick={() => log('r', 'What was done', n => A.resolveCheckIn(s, c.Id, n))}>Resolve</Btn>}>
    <Answers json={c.Answers} />
    <Sec title="Details"><Facts of={[['Photos', c.PhotoCount || ''], ['Reservation ID', c.BookingId]]} /></Sec>
  </Detail>;
}
interface IFollow { id: string; what: string; b?: Booking; c?: IAvenueCheckIns; at?: string | null }
function FollowUp({ f }: { f: IFollow }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const names = useEquipmentNames(); const { busy, log } = useResolve();
  if (f.c) { return <Session c={f.c} />; }
  const b: Booking = f.b!; const entry: boolean = f.id.charAt(0) === 'm';
  return <Detail name={name(b.MemberId)} title={name(b.MemberId)} sub={b.MemberId} keys={[['Reservation', dayRange(b), names(b)], ['Flagged', when(entry ? b.MissedCheckInAt : b.ExitFlaggedAt)], ['Reminders sent', String(b.CheckInReminderCount || 0)]]} word={<Word t="bad">{f.what}</Word>} alert={<p><b>{entry ? 'The Check-In has not been sent.' : 'The Check-Out has not been sent.'}</b> Contact the member, then log it.</p>}
    acts={<Btn kind="ink" busy={busy === 'o'} onClick={() => log('o', 'Log the call or message', n => A.logOutreach(s, b, entry ? 'Entry' : 'Exit', n))}>Log and Resolve</Btn>}>
  </Detail>;
}
function EventCheck({ e }: { e: IAvenueEventChecklists }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const { busy, run } = useAction(); const c = useList('AvenueEventCases').rows.filter(x => x.CaseId === e.CaseId)[0];
  const review = (): void => { s.ask({ title: 'Mark this checklist reviewed?', yes: 'Mark Reviewed', note: 'Note' }).then(n => (n === undefined ? false : run('r', () => A.reviewEventChecklist(s, e.Id, n), 'Marked reviewed.'))).catch(() => undefined); };
  return <Detail name={name(e.MemberId)} title={name(e.MemberId)} sub={e.MemberId} keys={[['Checklist', `Event ${e.Phase}`, e.PersonName && `Sent by ${e.PersonName}`], ['Sent', when(e.SubmittedAt)], ['Event', c ? c.Package : '', c && date(c.EventDate)]]} word={<Word t={e.CriticalFail ? 'bad' : e.AllPassed === false ? 'warn' : 'ok'}>{e.CriticalFail ? 'Critical finding' : e.AllPassed === false ? 'Findings' : 'Passed'}</Word>}
    tone="ok" alert={e.ReviewedAt && <><p><b>Reviewed by {e.ReviewedBy}, {dateTime(e.ReviewedAt)}</b></p>{e.ReviewNote && <p>{e.ReviewNote}</p>}</>}
    acts={!e.ReviewedAt && s.can('ManageDocuments') && <Btn kind="ink" busy={busy === 'r'} onClick={review}>Mark Reviewed</Btn>}>
    <Answers json={e.Answers} />
  </Detail>;
}

// ---- daily runs (Member Operator food compliance, KOS) ----
const CHOICES: Record<string, string[]> = { CNC: ['C', 'NC', 'COS', 'NA'], PassFail: ['Pass', 'Fail', 'N/A'], Temp: ['Pass', 'Fail', 'N/A'], YesNo: ['Yes', 'No', 'N/A'], Text: [] };
const LONG: Record<string, string> = { C: 'Compliant', NC: 'Not Compliant', COS: 'Corrected', NA: 'N/A' };
function Item({ run, it, ans, off }: { run: IAvenueStaffChecklistRuns; it: IAvenueStaffChecklistItems; ans?: { Id: number; Answer?: string | null; Value?: string | null }; off: boolean }): JSX.Element {
  const s = useStaff(); const a = useAction(); const stored: string = (ans && ans.Value) || ''; const [v, setV] = React.useState<string>(stored); const opts: string[] = CHOICES[it.Response || ''] || CHOICES.YesNo;
  const save = (x: string): void => { a.run('i', () => A.answerItem(s, run, it, x, v)).catch(() => undefined); };
  const cur: string = (ans && ans.Answer) || ''; const text: boolean = it.Response === 'Text'; const dirty: boolean = v.trim() !== stored;
  // A colleague's value appears here, unless something is being typed over it.
  const was: React.MutableRefObject<string> = React.useRef<string>(stored); React.useEffect(() => { const before: string = was.current; was.current = stored; setV(x => (x.trim() === before.trim() ? stored : x)); }, [stored]);
  return <li className={styles.q}><span className={styles.tx}><b>{it.ItemNo ? `${it.ItemNo}. ` : ''}{it.Prompt}</b><span>{it.Critical && <Word t={A.badAnswer(cur) ? 'bad' : 'mute'}>Critical</Word>}{ans ? <Word t={A.badAnswer(cur) ? 'bad' : 'ok'}> {LONG[cur] || cur}</Word> : ''}</span></span>
    {!off && !text && <Seg label={it.Prompt || ''} value={cur} options={opts.map(o => [o, LONG[o] || o])} onChange={save} />}
    <span className={cx(styles.wide, styles.vrow)}>{off ? ans && ans.Value && <span className={styles.mute}>{ans.Value}</span> : <><input aria-label={`${it.Prompt}: ${it.Response === 'Temp' ? 'temperature' : 'note'}`} inputMode={it.Response === 'Temp' ? 'decimal' : undefined} placeholder={it.Response === 'Temp' ? 'Temperature °F' : text ? 'Write here' : 'Note'} value={v} maxLength={255} onChange={e => setV(e.target.value)} />
      {(text || (dirty && !!ans)) && <Btn busy={a.busy === 'i'} off={text && !v.trim()} why="Write something first." onClick={() => save(text ? 'Done' : cur)}>Save</Btn>}</>}</span></li>;
}
function Run({ r }: { r: IAvenueStaffChecklistRuns }): JSX.Element {
  const items = useList('AvenueStaffChecklistItems'); const answers = useList('AvenueStaffChecklistAnswers', A.runAnswers(r.RunId));
  return <Ready of={[items, answers]}>{() => <RunBody r={r} items={A.runItems(r, items.rows)} answers={answers.rows.filter(x => x.RunId === r.RunId)} />}</Ready>;
}
function RunBody({ r, items, answers }: { r: IAvenueStaffChecklistRuns; items: IAvenueStaffChecklistItems[]; answers: IAvenueStaffChecklistAnswers[] }): JSX.Element {
  const s = useStaff(); const a = useAction(); const kos: boolean = r.ChecklistKey === 'KOS'; const open: boolean = r.Status === 'Open' && s.can('ManageDocuments');
  const ans: IAvenueStaffChecklistAnswers[] = A.liveAnswers(items, answers);
  const secs: string[] = items.reduce<string[]>((x, i) => (x.indexOf(i.Section || '') < 0 ? x.concat(i.Section || '') : x), []); const [sec, setSec] = React.useState<string>('');
  const [f, set] = useForm({ result: r.Result || '', notes: r.Notes || '' });
  const left = (n: string): number => items.filter(i => i.Section === n && !ans.some(x => x.ItemKey === i.ItemKey)).length;
  const cur: string = sec || secs.filter(n => left(n) > 0)[0] || secs[open ? secs.length - 1 : 0] || ''; const at: number = secs.indexOf(cur); const done: number = items.filter(i => ans.some(x => x.ItemKey === i.ItemKey)).length;
  const why: string = A.signOffProblem(items.length, ans, f.result, f.notes, !kos); const bad = ans.filter(x => A.badAnswer(x.Answer));
  const sign = (): void => { s.ask({ title: 'Sign off this checklist?', text: `${plural(bad.length, 'finding')}. It cannot be changed after sign-off.`, yes: 'Sign Off' }).then(n => (n === undefined ? false : a.run('s', () => A.signOff(s, r, f.result, f.notes), 'Signed off.'))).catch(() => undefined); };
  return <Detail title={kos ? 'KOS Daily Checklist' : r.OperatorName || 'Member Operator'} sub={`${dayLabel(r.RunDay || today())}, by ${r.StaffEmail || ''}`} word={<Word t={r.Status === 'Open' ? 'warn' : 'ok'}>{r.Status === 'Open' ? `${done} of ${items.length} answered` : 'Signed off'}</Word>}
    acts={open && <><Btn off={at <= 0} why="This is the first section." onClick={() => setSec(secs[at - 1])}>Back</Btn><Btn off={at >= secs.length - 1} why="This is the last section." onClick={() => setSec(secs[at + 1])}>Next Section</Btn><Btn kind="ink" off={!!why} why={why} busy={a.busy === 's'} onClick={sign}>Sign Off</Btn></>}>
    <Facts of={[['Facility', r.FacilityStatus], ['Members on site', r.MembersOnSite], ['Open issues from earlier', kos ? (r.PriorOpenIssues ? 'Yes' : 'No') : ''], ['Incident log reviewed', kos ? (r.IncidentLogReviewed ? 'Yes' : 'No') : ''], ['Result', r.Status === 'Open' ? '' : r.Result], ['Signed off', r.SignedOffAt ? `${r.SignedOffBy}, ${dateTime(r.SignedOffAt)}` : ''], ['Findings', r.Status === 'Open' ? '' : `${r.IssueCount || 0}, ${r.CriticalCount || 0} critical`], ['Notes', r.Status === 'Open' ? '' : r.Notes]]} />
    {r.Status === 'Open' && <div className={styles.prog}><i style={{ transform: `scaleX(${items.length ? done / items.length : 0})` }} /></div>}
    {items.length ? <Sec title={cur} actions={<select className={styles.pick} aria-label="Section" value={cur} onChange={e => setSec(e.target.value)}>{secs.map((n, i) => <option key={n} value={n}>{i + 1}. {n}{left(n) ? ` (${left(n)} left)` : ''}</option>)}</select>}><ul>{items.filter(i => i.Section === cur).map(i => <Item key={i.Id} run={r} it={i} off={!open} ans={ans.filter(x => x.ItemKey === i.ItemKey)[0]} />)}</ul></Sec> : <p className={styles.empty}>This checklist has no questions yet.</p>}
    {open && at === secs.length - 1 && <Sec title="Sign Off"><Form>{!kos && <Select label="Result" value={f.result} onChange={set('result')} options={[A.CLEARED, 'Cleared with conditions', 'Not cleared - do not operate']} />}<Text label="Notes" hint={bad.length ? 'Required' : 'Optional'} area={3} value={f.notes} onChange={set('notes')} /></Form>{why && <p className={styles.mute}>{why}</p>}</Sec>}
  </Detail>;
}
function StartRun({ kos, done }: { kos: boolean; done(id: number): void }): JSX.Element {
  const s = useStaff(); const a = useAction(); const members = useList('AvenueMembers').rows.filter(m => m.Status === 'Active').sort((x, y) => (x.BusinessName || '').localeCompare(y.BusinessName || ''));
  const [f, set] = useForm({ op: '', status: 'Normal Operations', on: '', prior: false, inc: false }); const why: string = !kos && !f.op ? 'Choose the member operator.' : '';
  const start = (): void => { a.run('s', () => A.startRun(s, kos ? 'KOS' : 'FoodCompliance', kos ? { facilityStatus: f.status, onSite: f.on, prior: f.prior, incidents: f.inc } : { member: members.filter(m => m.MemberId === f.op)[0] }).then(done), 'Started.').catch(() => undefined); };
  return <Detail title="Start Today's Checklist" sub={dayLabel(today())} acts={<Btn kind="ink" off={!!why} why={why} busy={a.busy === 's'} onClick={start}>Start</Btn>}><Form onSubmit={() => { if (!why) { start(); } }}>
    {kos ? <><Select label="Facility status" value={f.status} onChange={set('status')} options={['Normal Operations', 'Restricted', 'Maintenance Mode']} /><Text label="Members on site" hint="Optional" value={f.on} onChange={set('on')} max={255} /><div className={styles.wide}><Switch label="Open issues from earlier" value={f.prior} onChange={set('prior')} /><Switch label="Incident log reviewed" value={f.inc} onChange={set('inc')} /></div></>
      : <Select label="Member operator" value={f.op} onChange={set('op')} options={members.map(m => [m.MemberId || '', m.BusinessName || ''])} />}
  </Form></Detail>;
}

export function CheckIns(): JSX.Element {
  const route = useRoute(); const now = useNow(); const name = useMemberName(); const { can } = useStaff();
  const ci = useList('AvenueCheckIns'); const bk = useList('AvenueBookings'); const ev = useList('AvenueEventChecklists'); const runs = useList('AvenueStaffChecklistRuns');
  const [show, setShow] = React.useState<string>('all'); const [evShow, setEv] = React.useState<string>('all');
  const T: string[] = ['followup', 'sessions', 'events', 'food', 'kos']; const tab: string = T.indexOf(route[1]) >= 0 ? route[1] : T[0]; const base: string[] = ['checkins', tab];
  const b = (id?: string | null): Booking | undefined => bk.rows.filter(x => x.BookingId === id)[0]; const who = (c: IAvenueCheckIns): string => name(c.MemberId || (b(c.BookingId) || ({} as Booking)).MemberId);
  const follow: IFollow[] = [
    ...failedToReview(ci.rows, now).map(c => ({ id: `f${c.Id}`, what: 'Failed items', c, at: c.SubmittedAt })), ...missedEntries(bk.rows, ci.rows, now).map(x => ({ id: `m${x.Id}`, what: 'Check-In missed', b: x, at: x.StartUtc })),
    ...overdueExits(bk.rows, ci.rows, now).map(x => ({ id: `x${x.Id}`, what: 'Check-Out overdue', b: x, at: x.EndUtc }))
  ];
  const sessions = ci.rows.filter(c => (show === 'all' ? true : show === 'open' ? c.AllPassed === false && !c.ResolvedAt : show === 'failed' ? c.AllPassed === false : c.Kind === 'Exit' && Date.parse(c.SubmittedAt || '') >= now - 86400000 && (c.Answers || '').indexOf('Yes: Member Refrigerator') >= 0)).sort((x, y) => Date.parse(y.SubmittedAt || '') - Date.parse(x.SubmittedAt || ''));
  const events = ev.rows.filter(e => (evShow === 'all' ? true : evShow === 'new' ? !e.ReviewedAt : e.Phase === evShow));
  const kos: boolean = tab === 'kos'; const mine = runs.rows.filter(r => r.ChecklistKey === (kos ? 'KOS' : 'FoodCompliance')).sort((x, y) => (y.RunDay || '').localeCompare(x.RunDay || '') || y.Id - x.Id);
  const pick = (label: string, v: string, set: (x: string) => void, o: [string, string][]): JSX.Element => <Seg label={label} value={v} onChange={set} options={o} />;
  return <Page title="Check-Ins" base="checkins" tab={tab} tabs={[{ id: 'followup', label: 'Follow Up', n: follow.length }, { id: 'sessions', label: 'All Check-Ins' }, { id: 'events', label: 'Event Checklists', n: ev.rows.filter(e => !e.ReviewedAt).length }, { id: 'food', label: 'Member Operator' }, { id: 'kos', label: 'KOS Daily' }]}
    actions={(tab === 'food' || kos) && can('ManageDocuments') && <a href={`#/checkins/${tab}/new`} data-interception="off" className={cx(styles.btn, styles.ink)}>Start Today&apos;s Checklist</a>}>
    {tab === 'followup' ? <Split state={[ci, bk]} rows={follow} id={f => f.id} base={base} open={route[2]} back="Follow Up" empty="Nothing needs follow-up." cols={[{ h: 'Member', w: 'minmax(220px, 1.3fr)', v: f => <Who name={f.c ? who(f.c) : name(f.b!.MemberId)} sub={f.c ? f.c.PersonName : undefined} /> }, { h: 'Reservation', w: 'minmax(220px, 1.3fr)', v: f => { const x = f.b || b(f.c && f.c.BookingId); return x ? dayRange(x) : 'Not found'; } }, { h: 'Checklist', w: '130px', v: f => (f.c ? KIND[f.c.Kind || ''] : f.id.charAt(0) === 'm' ? 'Check-In' : 'Check-Out') }, { h: 'Time', w: '170px', v: f => <span className={styles.mute}>{when(f.at)}</span> }, { h: 'Status', w: '180px', v: f => <Word t="bad">{f.what}</Word> }]} row={f => { const n: string = f.c ? who(f.c) : name(f.b!.MemberId); return { name: n, title: n, sub: f.c ? `${KIND[f.c.Kind || '']}, ${when(f.at)}` : `${dayRange(f.b!)}`, side: <Word t="bad">{f.what}</Word> }; }} detail={f => <FollowUp f={f} />} />
      : tab === 'sessions' ? <Split state={[ci, bk]} rows={sessions} id={c => String(c.Id)} base={base} open={route[2]} back="All Check-Ins" find={who} findLabel="Search members" empty="No checklists." tools={pick('Show', show, setShow, [['all', 'All'], ['open', 'Needs Follow-Up'], ['failed', 'Failed (All)'], ['fridge', 'Overnight Storage (24 h)']])}
        cols={[{ h: 'Member', w: 'minmax(220px, 1.3fr)', v: c => <Who name={who(c)} sub={c.PersonName} /> }, { h: 'Checklist', w: '150px', v: c => <b>{KIND[c.Kind || ''] || c.Kind}</b> }, { h: 'Reservation', w: 'minmax(200px, 1.2fr)', v: c => { const x = b(c.BookingId); return x ? dayRange(x) : <span className={styles.mute}>Not found</span>; } }, { h: 'Sent', w: '170px', v: c => <span className={styles.mute}>{when(c.SubmittedAt)}</span> }, { h: 'Status', w: '160px', v: c => <Word t={c.AllPassed === false && !c.ResolvedAt ? 'bad' : c.AllPassed === false ? 'mute' : 'ok'}>{c.AllPassed !== false ? 'Passed' : c.ResolvedAt ? 'Followed up' : 'Needs follow-up'}</Word> }]}
        row={c => ({ name: who(c), title: who(c), sub: `${KIND[c.Kind || ''] || c.Kind}, ${when(c.SubmittedAt)}`, side: <Word t={c.AllPassed === false && !c.ResolvedAt ? 'bad' : c.AllPassed === false ? 'mute' : 'ok'}>{c.AllPassed !== false ? 'Passed' : c.ResolvedAt ? 'Followed up' : 'Needs follow-up'}</Word> })} detail={c => <Session c={c} />} />
        : tab === 'events' ? <Split state={ev} rows={events} id={e => String(e.Id)} base={base} open={route[2]} back="Event Checklists" empty="No event checklists." tools={pick('Show', evShow, setEv, [['all', 'All'], ['Arrival', 'Arrival'], ['Departure', 'Departure'], ['new', 'Not Reviewed']])}
          cols={[{ h: 'Member', w: 'minmax(220px, 1.4fr)', v: e => <Who name={name(e.MemberId)} sub={e.PersonName} /> }, { h: 'Checklist', w: '1fr', v: e => <b>{e.Phase}</b> }, { h: 'Sent', w: '1fr', v: e => <span className={styles.mute}>{when(e.SubmittedAt)}</span> }, { h: 'Status', w: '150px', v: e => <Word t={e.CriticalFail && !e.ReviewedAt ? 'bad' : e.ReviewedAt ? 'mute' : 'warn'}>{e.CriticalFail && !e.ReviewedAt ? 'Critical' : e.ReviewedAt ? 'Reviewed' : 'Not reviewed'}</Word> }]}
          row={e => ({ name: name(e.MemberId), title: name(e.MemberId), sub: `${e.Phase}, ${when(e.SubmittedAt)}`, side: <Word t={e.CriticalFail ? 'bad' : e.ReviewedAt ? 'mute' : 'warn'}>{e.CriticalFail && !e.ReviewedAt ? 'Critical' : e.ReviewedAt ? 'Reviewed' : 'Not reviewed'}</Word> })} detail={e => <EventCheck e={e} />} />
          : <Split key={tab} state={runs} rows={mine} id={r => String(r.Id)} base={base} open={route[2]} wide back={kos ? 'KOS Daily' : 'Member Operator'} empty="No checklists yet." create={<StartRun key={tab} kos={kos} done={id => { window.location.hash = `#/checkins/${tab}/${id}`; }} />}
            cols={[{ h: kos ? 'Day' : 'Member Operator', w: 'minmax(220px, 1.4fr)', v: r => (kos ? <b>{dayLabel(r.RunDay || today())}</b> : <Who name={r.OperatorName || 'Member Operator'} />) }, ...(kos ? [] : [{ h: 'Day', w: '150px', v: (r: IAvenueStaffChecklistRuns) => dayLabel(r.RunDay || today()) }]), { h: 'Started by', w: 'minmax(180px, 1.2fr)', v: r => <span className={styles.mute}>{r.StaffEmail}</span> }, { h: 'Findings', w: '110px', v: r => (r.Status === 'Open' ? '' : String(r.IssueCount || 0)) }, { h: 'Status', w: '150px', v: r => (r.Status === 'Open' ? <Word t="warn">Open</Word> : <Word t={r.Result && r.Result !== A.CLEARED ? 'bad' : 'ok'}>{r.Result === 'Not cleared - do not operate' ? 'Not cleared' : r.Result === 'Cleared with conditions' ? 'Conditions' : 'Signed off'}</Word>) }]}
            row={r => ({ title: kos ? dayLabel(r.RunDay || today()) : r.OperatorName || '', sub: kos ? r.StaffEmail : dayLabel(r.RunDay || today()), side: r.Status === 'Open' ? <Word t="warn">Open</Word> : <Word t={r.Result && r.Result !== A.CLEARED ? 'bad' : 'ok'}>{r.Result === 'Not cleared - do not operate' ? 'Not cleared' : r.Result === 'Cleared with conditions' ? 'Conditions' : 'Signed off'}</Word> })} detail={r => <Run r={r} />} />}
  </Page>;
}
