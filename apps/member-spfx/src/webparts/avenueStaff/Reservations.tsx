import * as React from 'react';
import styles from './Staff.module.scss';
import { go, href, useAction, useEquipmentNames, useFacility, useList, useMemberName, useNow, useOutcome, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Go, Page, Panel, Ready, Rows, Sec, Select, Split, Seg, Text, Ticks, Trail, Two, Who, Word, useForm } from './ui';
import * as A from '../../staff/actions';
import { type Booking, type IApproval, type Tone, approval, conflicts, overlaps, phase, requestedAfter } from '../../staff/rules';
import { addDays, dateTime, dayLabel, dayLong, dayOf, hours, plural, range, time, toUtc, today, when, zone } from '../../staff/format';

const at = (iso: string | null | undefined): number => Date.parse(iso || '') || 0;
const shift = (iso: string | null | undefined, min: number | null | undefined): string => new Date(at(iso) + (min || 0) * 60000).toISOString();
export const dayRange = (b: Booking): string => `${dayLabel(dayOf(b.StartUtc || new Date()))}, ${range(b.StartUtc, b.EndUtc)}`;

/** Approve, decline, withdraw: the same questions wherever a request is shown. */
export function useDecide(): { busy: string; approve(b: Booking): void; decline(b: Booking): void; withdraw(b: Booking): void } {
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName(); const all = useList('AvenueBookings').rows; const eq = useList('AvenueEquipment').rows;
  const act = (key: string, b: Booking, q: Parameters<typeof s.ask>[0], f: (w: A.IWho, b: Booking, n: string) => Promise<void>, done: string): void => {
    s.ask(q).then(n => (n === undefined ? false : run(key + b.Id, () => f(s, b, n), done))).catch(() => undefined);
  };
  return {
    busy,
    approve: b => act('a', b, { title: 'Approve this reservation?', text: `${name(b.MemberId)}\n${dayRange(b)}\nThe member is notified.`, yes: 'Approve', note: 'Note for the member' }, A.approveBooking, 'Approved. The member is notified.'),
    decline: b => act('d', b, { title: 'Decline this request?', text: `${name(b.MemberId)}\n${dayRange(b)}\nThe hours return to the member.`, yes: 'Decline', bad: true, note: 'Note for the member', initial: approval(b, all, eq, Date.now()).conflicts.length ? 'Another member reserved this equipment first.' : '' }, A.declineBooking, 'Declined. The member is notified.'),
    withdraw: b => act('w', b, { title: 'Withdraw this request?', text: `${name(b.MemberId)} asked to withdraw it.`, yes: 'Withdraw Request', note: 'Note for the member' }, A.withdrawBooking, 'Withdrawn.')
  };
}
/** What stands in the way of a waiting request, in one word. */
export function standing(b: Booking, a: IApproval): { word: string; tone: Tone } {
  return b.CancelRequestedAt ? { word: 'Withdrawal requested', tone: 'warn' } : a.ok ? { word: 'Available', tone: 'ok' } : { word: at(b.StartUtc) < Date.now() ? 'Start time passed' : 'Conflict', tone: 'bad' };
}

/** The answers staff look for first: when, how long, what. */
function keysOf(b: Booking, names: (b: Booking) => string): [string, React.ReactNode, React.ReactNode?][] {
  return [['Date', dayLabel(dayOf(b.StartUtc || new Date())), dayLong(dayOf(b.StartUtc || new Date()))], [`Time (${zone(b.StartUtc || undefined)})`, range(b.StartUtc, b.EndUtc), hours((at(b.EndUtc) - at(b.StartUtc)) / 3600000)], ['Reserved', names(b), b.ReservationType]];
}
function Times({ b }: { b: Booking }): JSX.Element {
  const f = useFacility();
  return <><Sec title="Details"><Facts of={[
    ['With Early Access and cleanup', f && (f.EarlyEntryMinutes || f.CleanupMinutes) ? range(shift(b.StartUtc, -(f.EarlyEntryMinutes || 0)), shift(b.EndUtc, f.CleanupMinutes)) : ''],
    ['Made by staff', b.BookedBy], ['Note', b.OverlapNote], ['Reservation ID', b.BookingId]
  ]} /></Sec><Trail of={[['Requested', dateTime(b.RequestedAt || b.Created), b.BookedBy], [b.Status === 'Pending' ? 'Decided' : b.Status || 'Decided', dateTime(b.DecidedAt), b.DecidedBy, b.Status === 'Approved' ? 'ok' : 'mute'], ['Asked to cancel', dateTime(b.CancelRequestedAt), '', 'warn']]} /></>;
}

/** What the member wrote when they asked to withdraw or cancel: the newest request that says something. */
const useAsked = (b: Booking): string => { const r = useList('AvenueBookingRequests').rows.filter(x => !!b.BookingId && x.CancelBookingId === b.BookingId && !!(x.Message || '').trim())[0]; return (r && r.Message) || ''; };
/** Everyone else in the building at that time, whatever they hold. */
function Others({ start, end, except, all }: { start: string; end: string; except?: string | null; all: Booking[] }): JSX.Element | null {
  const name = useMemberName(); const names = useEquipmentNames(); const xs: Booking[] = all.filter(o => o.Status === 'Approved' && (!except || o.BookingId !== except) && overlaps(start, end, o)).sort((x, y) => at(x.StartUtc) - at(y.StartUtc));
  return xs.length ? <Sec title="Reserved at the Same Time"><Rows empty="" of={xs.map(o => ({ key: o.Id, title: name(o.MemberId), sub: names(o), side: range(o.StartUtc, o.EndUtc) }))} /></Sec> : null;
}

function Pending({ b }: { b: Booking }): JSX.Element {
  const { can } = useStaff(); const all = useList('AvenueBookings').rows; const eq = useList('AvenueEquipment').rows; const now = useNow(); const name = useMemberName(); const names = useEquipmentNames(); const d = useDecide();
  const a: IApproval = approval(b, all, eq, now); const st = standing(b, a); const asked: string = useAsked(b); const first = requestedAfter(b, all, eq); const ok: boolean = can('ApproveBookings');
  return <Detail name={name(b.MemberId)} title={name(b.MemberId)} sub={b.MemberId} word={<Word t={st.tone}>{st.word}</Word>} keys={keysOf(b, names)}
    tone={b.CancelRequestedAt ? 'warn' : a.ok ? 'ok' : 'bad'}
    alert={b.CancelRequestedAt ? <><p>The member asked to withdraw this request on {dateTime(b.CancelRequestedAt)}.</p>{asked && <p>“{asked}”</p>}</> : <><p><b>{a.ok ? 'Everything requested is available.' : a.why}</b></p>
      {a.conflicts.map(c => <p key={c.Id}>{name(c.MemberId)} has {names(c)}, {range(c.StartUtc, c.EndUtc)}</p>)}</>}
    acts={ok && (b.CancelRequestedAt ? <Btn kind="ink" busy={d.busy === `w${b.Id}`} onClick={() => d.withdraw(b)}>Withdraw Request</Btn>
      : <><Btn kind="ink" off={!a.ok} why={a.why} busy={d.busy === `a${b.Id}`} onClick={() => d.approve(b)}>Approve</Btn><Btn busy={d.busy === `d${b.Id}`} onClick={() => d.decline(b)}>Decline</Btn></>)}>
    {first && <Sec title="First Request"><p>{first === 'first' ? 'This request came first. Another member also requested this time.' : `${name(first.MemberId)} requested this time earlier, ${dateTime(first.RequestedAt || first.Created)}.`}</p></Sec>}
    <Times b={b} />{b.StartUtc && b.EndUtc && <Others start={b.StartUtc} end={b.EndUtc} except={b.BookingId} all={all} />}
  </Detail>;
}

function Approved({ b }: { b: Booking }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const now = useNow(); const name = useMemberName(); const names = useEquipmentNames();
  const all = useList('AvenueBookings').rows; const ci = useList('AvenueCheckIns').rows; const asked: string = useAsked(b);
  const [mode, setMode] = React.useState<'' | 'extend' | 'depart'>(''); const [t, setT] = React.useState<string>(''); const [why, setWhy] = React.useState<string>('');
  const p = phase(b, ci, now); const ok: boolean = s.can('ApproveBookings') && b.Status === 'Approved';
  const act = (key: string, title: string, text: string, yes: string, f: (w: A.IWho, b: Booking, n: string) => Promise<void>, done: string, required?: boolean, bad?: boolean): void => {
    s.ask({ title, text, yes, bad, note: 'Note for the member', required }).then(n => (n === undefined ? false : run(key, () => f(s, b, n), done))).catch(() => undefined);
  };
  const cancel = (): void => act('c', 'Cancel this reservation?', `${name(b.MemberId)}\n${dayRange(b)}\nThe hours return to the member.`, 'Cancel Reservation', A.cancelBooking, 'Cancelled. The hours return to the member.', false, true);
  // Only a time is typed. An extension runs on from the end, so an earlier clock time means the next morning; a departure is on the day the reservation began, or the day it ended.
  const from: string = dayOf(b.StartUtc || new Date()); const to: string = dayOf(b.EndUtc || new Date()); const next: string = t ? toUtc(addDays(to, 1), t) : '';
  const day: string = mode === 'extend' ? (t && Date.parse(toUtc(to, t)) <= at(b.EndUtc) && Date.parse(next) - at(b.EndUtc) <= 12 * 3600000 ? addDays(to, 1) : to) : t && Date.parse(toUtc(from, t)) <= at(b.StartUtc) ? to : from; const iso: string = t ? toUtc(day, t) : '';
  const over: Booking[] = mode === 'extend' && iso ? A.extensionOverlaps(b, iso, all) : [];
  const bad: string = !t ? 'Choose the time.' : mode === 'extend' ? (Date.parse(iso) > at(b.EndUtc) ? '' : `The new end must be after ${time(b.EndUtc)}.`) : Date.parse(iso) > at(b.StartUtc) ? (why.trim() ? '' : 'Write the reason.') : `The departure must be after ${time(b.StartUtc)}.`;
  const open = (m: 'extend' | 'depart'): void => { setMode(mode === m ? '' : m); setT(''); setWhy(''); };
  const save = (): void => { run('t', () => (mode === 'extend' ? A.extendBooking(s, b, iso) : A.adjustDeparture(s, b, iso, why)), mode === 'extend' ? 'Extended.' : 'Departure time corrected.').then(k => { if (k) { setMode(''); } }).catch(() => undefined); };
  const times: JSX.Element = <><Btn onClick={() => open('extend')}>Extend</Btn><Btn onClick={() => open('depart')}>Correct Departure</Btn></>;
  return <Detail name={name(b.MemberId)} title={name(b.MemberId)} sub={b.MemberId} word={<Word t={p.tone}>{p.word}</Word>} keys={keysOf(b, names)}
    alert={b.CancelRequestedAt && <><p><b>The member asked to cancel on {dateTime(b.CancelRequestedAt)}.</b></p>{asked && <p>“{asked}”</p>}</>}
    acts={ok && (b.CancelRequestedAt ? <><Btn kind="ink" busy={busy === 'c'} onClick={cancel}>Cancel, Return Hours</Btn>
      <Btn busy={busy === 'h'} onClick={() => act('h', 'Cancel and keep the hours?', 'The hours are not returned. The member sees your reason.', 'Cancel, Keep Hours', A.cancelKeepHours, 'Cancelled. The hours are not returned.', true, true)}>Cancel, Keep Hours</Btn>
      <Btn busy={busy === 'k'} onClick={() => act('k', 'Keep this reservation?', 'The member sees your reason.', 'Keep Reservation', A.keepBooking, 'The reservation stays.', true)}>Keep Reservation</Btn>{times}</>
      : <><Btn kind="bad" busy={busy === 'c'} onClick={cancel}>Cancel Reservation</Btn>{times}
        <Btn busy={busy === 'n'} onClick={() => act('n', 'Credit the hours back?', 'For a no-show. The hours return to the member.', 'Credit Hours Back', A.creditNoShow, 'Hours credited back.')}>No-Show: Credit Hours Back</Btn></>)}>
    {mode && <Panel title={mode === 'extend' ? 'Extend This Reservation' : 'Correct the Departure Time'} className={styles.almute}><Form onSubmit={save}>
      <Text label={mode === 'extend' ? 'New end' : 'Departure time'} type="time" value={t} onChange={setT} hint={`${dayLabel(day)}, ${zone(b.StartUtc || undefined)}. Reserved until ${time(b.EndUtc)}.`} />
      {mode === 'depart' && <Text label="Reason" value={why} onChange={setWhy} max={300} />}
      {!!over.length && <p className={`${styles.warn} ${styles.wide}`}>{over.map(o => `${name(o.MemberId)} has ${names(o)}, ${range(o.StartUtc, o.EndUtc)}`).join('. ')}. You can still extend.</p>}
      <div className={`${styles.acts} ${styles.wide}`}><Btn onClick={() => setMode('')}>Go Back</Btn><Btn submit kind="ink" off={!!bad} why={bad} busy={busy === 't'}>{mode === 'extend' ? 'Extend Now' : 'Save Time'}</Btn></div>
    </Form></Panel>}
    <Times b={b} />
    {(b.ExtensionTo || b.ActualEndUtc) && <Sec title="Changes to the End"><Facts of={[['Extended to', when(b.ExtensionTo)], ['Decision', b.ExtensionDecision], ['By', b.ExtendedBy], ['Departure corrected to', when(b.ActualEndUtc)]]} /></Sec>}
    <Sec title="Check-Ins"><Rows empty="No checklist sent yet." of={ci.filter(c => c.BookingId === b.BookingId).map(c => ({ key: c.Id, title: c.Kind === 'Entry' ? 'Check-In' : c.Kind === 'Exit' ? 'Check-Out' : 'Wellness Check', sub: when(c.SubmittedAt), side: <Word t={c.AllPassed === false ? 'bad' : 'ok'}>{c.AllPassed === false ? 'Needs follow-up' : 'Passed'}</Word> }))} /></Sec>
  </Detail>;
}
export const BookingDetail = ({ b }: { b: Booking }): JSX.Element => (b.Status === 'Pending' ? <Pending b={b} /> : <Approved b={b} />);

function Hours({ b }: { b: Booking }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName(); const names = useEquipmentNames(); const all = useList('AvenueBookings').rows;
  const over: Booking[] = A.extensionOverlaps(b, b.ExtensionTo || '', all);
  const go1 = (yes: boolean): void => { s.ask({ title: yes ? 'Approve the Additional Hours?' : 'Decline the Additional Hours?', text: `${name(b.MemberId)}, until ${time(b.ExtensionTo)}.`, yes: yes ? 'Approve' : 'Decline', bad: !yes }).then(n => (n === undefined ? false : run(yes ? 'y' : 'n', () => A.decideExtension(s, b, yes), yes ? 'Approved.' : 'Declined.'))).catch(() => undefined); };
  return <Detail name={name(b.MemberId)} title={name(b.MemberId)} sub={b.MemberId} word={<Word t="warn">Waiting</Word>} keys={[['Requested until', time(b.ExtensionTo), `${hours((at(b.ExtensionTo) - at(b.EndUtc)) / 3600000)} more`], ['Reserved', range(b.StartUtc, b.EndUtc), dayLabel(dayOf(b.StartUtc || new Date()))]]} tone={over.length ? 'bad' : 'ok'}
    alert={over.length ? over.map(o => <p key={o.Id}>{name(o.MemberId)} has {names(o)}, {range(o.StartUtc, o.EndUtc)}</p>) : <p><b>No other reservation in the added time.</b></p>}
    acts={s.can('ApproveBookings') && <><Btn kind="ink" busy={busy === 'y'} onClick={() => go1(true)}>Approve</Btn><Btn busy={busy === 'n'} onClick={() => go1(false)}>Decline</Btn></>}>
    <Sec title="Details"><Facts of={[['Equipment', names(b)], ['Requested', dateTime(b.ExtensionRequestedAt)]]} /></Sec>
  </Detail>;
}

/** A staff reservation goes through the same checks as a member's own request. */
function Reserve(): JSX.Element {
  const s = useStaff(); const route = useRoute(); const { busy, run } = useAction(); const name = useMemberName(); const names = useEquipmentNames();
  const members = useList('AvenueMembers'); const eq = useList('AvenueEquipment'); const all = useList('AvenueBookings'); const docs = useList('AvenueMemberDocuments'); const ov = useList('AvenueComplianceOverrides');
  const EMPTY = { member: '', space: 'Kitchen', day: /^\d{4}-\d\d-\d\d$/.test(route[2] || '') ? route[2] : today(), from: '', to: '', eq: [] as string[], people: '', note: '' };
  const [f, set, reset] = useForm(EMPTY); const [sent, setSent] = React.useState<{ id: string; what: string }>({ id: '', what: '' }); const ans = useOutcome('AvenueBookingRequests', 'RequestId', sent.id);
  // One id for one filled form: pressing Reserve again after a lost answer never sends it twice.
  const rid: string = React.useMemo(() => `staff-${A.uid()}`, [JSON.stringify(f), sent.id]);
  const r: A.IReserve = { memberId: f.member, space: f.space, startUtc: f.day && f.from ? toUtc(f.day, f.from) : '', endUtc: f.day && f.to ? toUtc(f.day, f.to) : '', equipment: f.eq, people: f.people, note: f.note };
  const problem: Parameters<typeof A.reserveForMember>[2] = (b, d, o) => A.reserveProblem(r, b, d, o, names, name, Date.now());
  const hold: boolean = ans.waiting && !ans.quiet; const why: string = hold ? 'Wait for the last request to finish.' : problem(all.rows, docs.rows, ov.rows);
  React.useEffect(() => { if (ans.text) { all.refresh().catch(() => undefined); } }, [ans.text]);
  const taken = (id: string): string | undefined => { if (!r.startUtc || !r.endUtc) { return undefined; } const c: Booking | undefined = conflicts(all.rows, r.startUtc, r.endUtc, [id])[0]; return c ? `${name(c.MemberId)} until ${time(c.EndUtc)}` : undefined; };
  const send = (): void => { if (why || !s.can('ApproveBookings')) { return; } const what: string = `${name(r.memberId)}, ${dayLabel(f.day)}, ${range(r.startUtc, r.endUtc)}`; run('r', () => A.reserveForMember(s, r, problem, rid).then(id => { setSent({ id, what }); reset({ ...EMPTY, day: f.day }); }), 'Sent.').catch(() => undefined); };
  return <Page title="Reserve for a Member" sub={`Times are in ${zone()}.`} actions={<Go to={['reservations']} className={`${styles.btn} ${styles.line}`}>All Reservations</Go>}>
    {sent.id && <section className={`${styles.al} ${ans.waiting ? styles.alwarn : styles.almute}`} role="status"><p><b>{sent.what}</b></p><p>{ans.text || (ans.quiet ? 'No answer yet. Check Reservations before sending again.' : 'Checking. This takes up to a minute.')}</p></section>}
    <Ready of={[members, eq, all, docs, ov]}>{() => <Form onSubmit={send}>
      <Panel title="Member and Time" className={styles.wide}><div className={styles.form}>
        <Select label="Member" value={f.member} onChange={set('member')} options={members.rows.filter(m => m.Status === 'Active').sort((a, b) => (a.BusinessName || '').localeCompare(b.BusinessName || '')).map(m => [m.MemberId || '', m.BusinessName || m.MemberId || ''])} />
        <Select label="Space" value={f.space} onChange={set('space')} options={[['Kitchen', 'Kitchen'], ['Dining', 'Dining Room'], ['Whole facility', 'Entire Facility']]} />
        <Text label="Date" type="date" min={today()} value={f.day} onChange={set('day')} />
        <Text label="Start" type="time" value={f.from} onChange={set('from')} /><Text label="End" type="time" value={f.to} onChange={set('to')} />
        {f.space === 'Dining' && <Text label="People" type="number" value={f.people} onChange={set('people')} />}
        <Text label="Note" hint="Optional" value={f.note} onChange={set('note')} max={500} />
      </div></Panel>
      {f.space === 'Kitchen' && <Panel title="Equipment" className={styles.wide}><Ticks label={f.eq.length ? `${plural(f.eq.length, 'unit')} chosen` : 'Choose at least one unit'} value={f.eq} onChange={set('eq')} options={eq.rows.filter(e => e.Active).sort((a, b) => (a.SortOrder || 0) - (b.SortOrder || 0)).map(e => [e.EquipmentId || '', `${e.Title || ''}${e.Category && e.Category !== e.Title ? `, ${e.Category}` : ''}`, taken(e.EquipmentId || '')])} /></Panel>}
      {r.startUtc && r.endUtc && <div className={styles.wide}><Others start={r.startUtc} end={r.endUtc} all={all.rows} /></div>}
      <div className={`${styles.foot} ${styles.pn} ${styles.wide}`}><span className={styles.tx} style={{ flex: 1 }}>{why || 'Ready to send.'}</span>
        <Btn submit kind="ink" off={!!why || !s.can('ApproveBookings')} why={why || 'Your account cannot reserve.'} busy={busy === 'r'}>Reserve</Btn></div>
    </Form>}</Ready>
  </Page>;
}

export function Reservations(): JSX.Element {
  const route = useRoute(); const st = useList('AvenueBookings'); const eq = useList('AvenueEquipment'); const ci = useList('AvenueCheckIns'); const now = useNow(); const name = useMemberName(); const names = useEquipmentNames(); const { can } = useStaff();
  const [past, setPast] = React.useState<string>('up');
  if (route[1] === 'reserve') { return <Reserve />; }
  const tab: string = ['approved', 'hours'].indexOf(route[1]) >= 0 ? route[1] : 'pending';
  const pending = st.rows.filter(b => b.Status === 'Pending').sort((a, b) => at(a.RequestedAt || a.Created) - at(b.RequestedAt || b.Created));
  const okd = st.rows.filter(b => b.Status === 'Approved'); const left = (b: Booking): number => at(b.ActualEndUtc || b.EndUtc); const up = okd.filter(b => left(b) >= now).sort((a, b) => at(a.StartUtc) - at(b.StartUtc));
  // A member who asked to cancel is listed first.
  const approved = past === 'past' ? okd.filter(b => left(b) < now).sort((a, b) => at(b.StartUtc) - at(a.StartUtc)) : up.filter(b => b.CancelRequestedAt).concat(up.filter(b => !b.CancelRequestedAt));
  const hrs = okd.filter(b => b.ExtensionDecision === 'Pending').sort((a, b) => at(a.ExtensionRequestedAt) - at(b.ExtensionRequestedAt));
  const rows: Booking[] = tab === 'pending' ? pending : tab === 'hours' ? hrs : approved;
  return <Page title="Reservations" base="reservations" tab={tab} tabs={[{ id: 'pending', label: 'Pending', n: pending.length }, { id: 'approved', label: 'Approved', n: okd.filter(b => b.CancelRequestedAt).length }, { id: 'hours', label: 'Additional Hours', n: hrs.length }]}
    actions={can('ApproveBookings') && <a className={`${styles.btn} ${styles.ink}`} href={href('reservations', 'reserve')} data-interception="off" onClick={e => { e.preventDefault(); go('reservations', 'reserve'); }}>Reserve for a Member</a>}>
    <Split state={[st, eq]} rows={rows} all={tab === 'approved' ? st.rows : undefined} id={b => String(b.Id)} base={['reservations', tab]} open={route[2]} back={tab === 'pending' ? 'Pending' : tab === 'hours' ? 'Additional Hours' : 'Approved'}
      find={b => `${name(b.MemberId)} ${b.MemberId} ${names(b)} ${dayRange(b)}`} findLabel="Search members or equipment"
      tools={tab === 'approved' && <Seg label="Show" value={past} onChange={setPast} options={[['up', 'Upcoming', up.length], ['past', 'Past', okd.length - up.length]]} />}
      empty={tab === 'pending' ? 'No requests are waiting.' : tab === 'hours' ? 'No Additional Hours requests.' : 'No reservations.'}
      cols={[
        { h: 'Member', w: 'minmax(220px, 1.3fr)', v: b => <Who name={name(b.MemberId)} sub={b.ReservationType || b.MemberId} /> },
        { h: 'Date', w: '130px', v: b => <Two a={dayLabel(dayOf(b.StartUtc || new Date()))} b={hours((at(b.EndUtc) - at(b.StartUtc)) / 3600000)} /> },
        { h: `Time (${zone()})`, w: '190px', v: b => range(b.StartUtc, b.EndUtc) }, { h: 'Reserved', w: 'minmax(180px, 1.4fr)', v: b => names(b) },
        { h: tab === 'approved' ? 'Status' : 'Requested', w: tab === 'approved' ? '190px' : '150px', v: b => { if (tab !== 'approved') { return <span className={styles.mute}>{when(tab === 'hours' ? b.ExtensionRequestedAt : b.RequestedAt || b.Created)}</span>; } const p = phase(b, ci.rows, now); return b.CancelRequestedAt && b.Status === 'Approved' ? <Word t="warn">Cancellation requested</Word> : <Word t={p.tone}>{p.word}</Word>; } },
        ...(tab === 'approved' ? [] : [{ h: 'Status', w: '170px', v: (b: Booking) => { if (tab === 'hours') { return <Word t="warn">Until {time(b.ExtensionTo)}</Word>; } const a = standing(b, approval(b, st.rows, eq.rows, now)); return <Word t={a.tone}>{a.word}</Word>; } }])
      ]}
      row={b => { const a = tab === 'pending' ? standing(b, approval(b, st.rows, eq.rows, now)) : undefined; return { name: name(b.MemberId), title: name(b.MemberId), sub: <>{dayLabel(dayOf(b.StartUtc || new Date()))}, {range(b.StartUtc, b.EndUtc)}<br />{names(b)}</>, side: a ? <Word t={a.tone}>{a.word}</Word> : b.CancelRequestedAt ? <Word t="warn">Cancellation requested</Word> : tab === 'hours' ? <Word t="warn">Until {time(b.ExtensionTo)}</Word> : undefined }; }}
      detail={b => (tab === 'hours' ? <Hours b={b} /> : <BookingDetail b={b} />)} />
  </Page>;
}
