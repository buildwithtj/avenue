import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useFacility, useList, useMemberName, useRoute, useStaff } from './context';
import { Bill, Btn, Detail, Facts, Form, Go, Page, Ready, Sec, Seg, Select, Split, Switch, Text, Two, Who, Word, cx, useForm } from './ui';
import { openWeb } from './docs';
import * as A from '../../staff/actions';
import { monthlyCharge, overageCents } from '../../avenue/payments';
import type { IAvenueFacilities, IAvenueInvoices, IAvenueMembers, IAvenuePlans } from '../../staff/schema.generated';
import { date, dateTime, dayOf, hours, money, monthLong, plural, today } from '../../staff/format';

export function stripeState(f: IAvenueFacilities | undefined): string {
  return !f || !f.StripeAccountId ? 'Not connected yet' : !f.StripeChargesEnabled ? `Details needed: ${f.StripeStatusNote || 'finish the Stripe setup'}` : `Ready to receive payments${f.StripePayoutsEnabled ? '' : '. Payouts not enabled yet'}`;
}
/** The server's answer to a request staff sent, read again every 10 seconds until it comes. */
export function useAnswer(id: string): { text: string; link?: string | null } | undefined {
  const st = useList('AvenueHostRequests'); const r = st.rows.filter(x => x.RequestId === id)[0]; const wait: boolean = !!id && !(r && r.Outcome);
  React.useEffect(() => { if (!wait) { return undefined; } const t: number = window.setInterval(() => { st.refresh().catch(() => undefined); }, 10000); return () => window.clearInterval(t); }, [wait, id]);
  return id ? { text: (r && r.Outcome) || 'Waiting for Stripe. This can take two minutes.', link: r && r.Link } : undefined;
}
const late = (i: IAvenueInvoices): boolean => i.Status === 'open' && !!i.DueDate && dayOf(i.DueDate) < today();
const WORD: Record<string, string> = { draft: 'Draft', open: 'Open', paid: 'Paid', void: 'Void', uncollectible: 'Not collected' };
function Invoice({ i }: { i: IAvenueInvoices }): JSX.Element {
  const f = useFacility(); const name = useMemberName();
  return <Detail name={name(i.MemberId)} title={name(i.MemberId)} sub={`${i.Kind || 'Invoice'} ${i.Number || ''}`} keys={[['Amount', money(i.AmountDueCents)], ['Due', date(i.DueDate) || 'No due date'], ['Paid so far', money(i.AmountPaidCents)]]} word={<Word t={late(i) ? 'bad' : i.Status === 'paid' ? 'ok' : 'warn'}>{late(i) ? 'Overdue' : WORD[i.Status || ''] || i.Status}</Word>}
    acts={<Btn kind="ink" off={!(f && f.StripeBillingOn) || !i.HostedUrl} why={f && f.StripeBillingOn ? 'This invoice has no Stripe page.' : 'Stripe billing is off in Setup.'} onClick={() => openWeb(i.HostedUrl)}>Open in Stripe</Btn>}>
    {i.Lines && lines(i.Lines)}
    <Sec title="Details"><Facts of={[['Period', i.PeriodStart && i.PeriodEnd ? `${date(i.PeriodStart)} to ${date(i.PeriodEnd)}` : ''], ['Member', i.MemberId], ['Late fee', late(i) ? '$99 applies after the due date' : ''], ['Invoice ID', i.InvoiceId]]} /></Sec>
  </Detail>;
}
const cents = (l: Record<string, unknown>): unknown => l.amountCents ?? l.amount ?? l.a;
/** Stripe's lines when they are JSON, the text as stored when not. */
function lines(v: string): JSX.Element {
  let x: unknown; try { x = JSON.parse(v); } catch { x = undefined; }
  return <Sec title="Items">{Array.isArray(x) ? <Bill of={x.map((l: Record<string, unknown>) => [String(l.description || l.d || 'Item'), typeof cents(l) === 'number' ? money(cents(l) as number) : ''])} /> : <p className={styles.pre}>{v}</p>}</Sec>;
}
function EventInvoice(): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const members = useList('AvenueMembers').rows; const [f, set] = useForm({ m: '', p: 'Simplicity', d: '', mem: true }); const [id, setId] = React.useState<string>(''); const a = useAnswer(id); const fac = useFacility();
  const why: string = !(fac && fac.StripeBillingOn) ? 'Stripe billing is off in Setup.' : !f.m ? 'Choose the member.' : !f.d || f.d <= today() ? 'Choose a future event date.' : '';
  const send = (): void => { if (!why) { s.ask({ title: 'Create the event invoices?', text: 'Stripe creates the deposit and balance invoices for this event (test mode).', yes: 'Create Invoices' }).then(n => (n === undefined ? false : run('e', () => A.eventInvoice(s, f.m, f.p, f.d, f.mem).then(setId), 'Requested.'))).catch(() => undefined); } };
  return <Detail title="Event Invoice" sub="Test mode only until live payments are approved." alert={a && <p><b>{a.text}</b></p>} acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 'e'} onClick={send}>Create Invoices</Btn>}><Form onSubmit={send}>
    <Select label="Member" value={f.m} onChange={set('m')} options={members.map(m => [m.MemberId || '', m.BusinessName || m.MemberId || ''])} /><Select label="Package" value={f.p} onChange={set('p')} options={['Simplicity', 'Opulence', 'Elevation', 'Platinum']} /><Text label="Event date" type="date" value={f.d} onChange={set('d')} />
    <div className={styles.wide}><Switch label="Member rates" value={f.mem} onChange={set('mem')} /></div></Form></Detail>;
}
interface IDue { m: IAvenueMembers; plan?: IAvenuePlans; used: number; over: number; base?: number; fee: number; extra?: number; total?: number }
/** The plan's own price first, the client's sheet when the plan has none. An estimate: nothing here charges anyone. */
export function expected(m: IAvenueMembers, plan: IAvenuePlans | undefined, used: number): IDue {
  const pay = m.PayMethod === 'Bank' || m.PayMethod === 'Card' ? m.PayMethod : undefined; const sheet = monthlyCharge(m.PlanId || undefined, pay);
  const base: number | undefined = plan && plan.PriceCents ? plan.PriceCents : sheet && sheet.planCents;
  const fee: number = base === undefined || pay !== 'Card' ? 0 : plan && plan.PriceCents ? Math.max(0, (plan.CardPriceCents || Math.round(plan.PriceCents * 1.03)) - plan.PriceCents) : sheet ? sheet.feeCents : 0;
  const over: number = plan ? Math.max(0, used - (plan.MonthlyHours || 0)) : 0; const extra: number | undefined = overageCents(over, plan && plan.ExtraHourRate !== null ? plan.ExtraHourRate : undefined, pay);
  return { m, plan, used, over, base, fee, extra, total: base === undefined ? undefined : base + fee + (extra || 0) };
}
function Due({ d }: { d: IDue }): JSX.Element {
  return <Detail name={d.m.BusinessName || ''} title={d.m.BusinessName || d.m.MemberId} sub={d.m.MemberId} keys={[[`Expected for ${monthLong(today()).split(' ')[0]}`, d.total === undefined ? 'No price set' : money(d.total)], ['Used this month', hours(d.used), d.plan ? `of ${hours(d.plan.MonthlyHours)}` : ''], ['Payment due day', d.m.CollectionDay || 'Not set', `Pays by: ${d.m.PayMethod || 'not chosen'}`]]} word={<Word t={d.m.PaymentStatus === 'PastDue' || d.m.PaymentStatus === 'Unpaid' ? 'bad' : 'mute'}>{d.m.PaymentStatus === 'PastDue' ? 'Past due' : d.m.PaymentStatus || ''}</Word>} acts={<Go to={['members', d.m.Id, 'hours']} className={cx(styles.btn, styles.line)}>Open Member</Go>}>
    <Sec title="Expected">{d.total === undefined ? <p className={styles.para}>No price set for this plan.</p> : <Bill of={[[d.plan ? d.plan.Title || '' : d.m.PlanId || 'No plan yet', money(d.base)], ['Card fee', money(d.fee)], ...(d.over ? [[`Additional Hours (${hours(d.over)})`, d.extra === undefined ? 'No rate set' : money(d.extra)] as [string, string]] : [])]} total={['Total', money(d.total)]} />}</Sec>
    <Sec title="Details"><Facts of={[['Plan', d.plan ? d.plan.Title : d.m.PlanId || 'No plan yet'], ['Hours over the plan', d.over ? hours(d.over) : 'None']]} /></Sec>
  </Detail>;
}
/** The month in words and amounts: what came in, what is owed, what is expected. */
function Totals({ of }: { of: [string, string, string, boolean?][] }): JSX.Element {
  return <dl className={styles.totals}>{of.map(([k, v, hint, bad]) => <div key={k}><dt>{k}</dt><dd className={bad ? styles.bad : undefined}>{v}</dd><small>{hint}</small></div>)}</dl>;
}
export function Payments(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const f = useFacility(); const { can } = useStaff(); const inv = useList('AvenueInvoices'); const mem = useList('AvenueMembers'); const plans = useList('AvenuePlans'); const led = useList('AvenueHoursLedger'); const [show, setShow] = React.useState<string>('all');
  const tab: string = route[1] === 'expected' ? 'expected' : 'invoices'; const rows = inv.rows.filter(i => show === 'all' || (show === 'late' ? late(i) : i.Status === show)).sort((a, b) => (b.StripeCreated || 0) - (a.StripeCreated || 0));
  const month: string = today().slice(0, 7); const due: IDue[] = mem.rows.filter(m => m.Status === 'Active').map(m => expected(m, plans.rows.filter(p => p.PlanId === m.PlanId)[0], led.rows.filter(r => r.Period === month && (r.MemberId || '').toLowerCase() === (m.MemberId || '').toLowerCase()).reduce((a, r) => a + (r.Hours || 0), 0))).sort((a, b) => (a.m.BusinessName || '').localeCompare(b.m.BusinessName || ''));
  if (!can('ViewPayments')) { return <Page title="Payments"><p className={styles.empty}>Your account does not show payments. The owner can turn this on in Setup, Staff Access.</p></Page>; }
  const sum = (xs: IAvenueInvoices[], k: 'AmountDueCents' | 'AmountPaidCents'): string => money(xs.reduce((a, i) => a + (i[k] || 0), 0)); const now = inv.rows.filter(i => !!i.DueDate && dayOf(i.DueDate).slice(0, 7) === month); const lates = inv.rows.filter(late); const priced = due.filter(d => d.total !== undefined);
  const totals: JSX.Element = tab === 'invoices' ? <Ready of={inv}>{() => <Totals of={[['Paid This Month', sum(now.filter(i => i.Status === 'paid'), 'AmountPaidCents'), 'Invoices due this month, paid'], ['Open This Month', sum(now.filter(i => i.Status === 'open'), 'AmountDueCents'), 'Due this month, not paid yet'], ['Overdue', sum(lates, 'AmountDueCents'), 'Open and past the due date', !!lates.length], ['Overdue Invoices', String(lates.length), 'These members cannot make new reservations', !!lates.length]]} />}</Ready>
    : <Ready of={[mem, plans, led]}>{() => <Totals of={[['Expected Monthly', money(priced.reduce((a, d) => a + (d.total || 0) - (d.extra || 0), 0)), 'Plans and card fees'], ['Additional Hours So Far', money(due.reduce((a, d) => a + (d.extra || 0), 0)), plural(due.filter(d => d.over > 0).length, 'member') + ' over the plan'], ['Plans Without a Price', String(due.length - priced.length), 'Members on a plan with no price', due.length > priced.length], ['Active Members', String(due.length), monthLong(today())]]} />}</Ready>;
  return <Page title="Payments" sub={`Stripe: ${stripeState(f)}${f && f.StripeStatusAt ? `, checked ${dateTime(f.StripeStatusAt)}` : ''}`} base="payments" tab={tab} tabs={[{ id: 'invoices', label: 'Invoices', n: inv.rows.filter(late).length }, { id: 'expected', label: 'Expected This Month' }]} actions={<Go to={['payments', 'invoices', 'new']} className={cx(styles.btn, styles.ink)}>Event Invoice</Go>}>
    {totals}
    {tab === 'invoices' ? <Split key="i" state={inv} rows={rows} all={inv.rows} id={i => String(i.Id)} base={['payments', tab]} open={route[2]} back="Invoices" find={i => `${name(i.MemberId)} ${i.Number} ${i.Kind}`} findLabel="Search member or number" empty="No invoices." create={<EventInvoice />}
      tools={<Seg label="Show" value={show} onChange={setShow} options={[['all', 'All', inv.rows.length], ['late', 'Overdue', inv.rows.filter(late).length], ['open', 'Open', inv.rows.filter(i => i.Status === 'open').length], ['paid', 'Paid', inv.rows.filter(i => i.Status === 'paid').length]]} />}
      cols={[{ h: 'Member', w: 'minmax(220px, 1.4fr)', v: i => <Who name={name(i.MemberId)} /> }, { h: 'Invoice', w: 'minmax(150px, 1fr)', v: i => <Two a={i.Kind || 'Invoice'} b={i.Number} /> }, { h: 'Due', w: '150px', v: i => date(i.DueDate) || <span className={styles.mute}>No due date</span> }, { h: 'Amount', w: '130px', end: true, v: i => <b>{money(i.AmountDueCents)}</b> }, { h: 'Status', w: '130px', v: i => <Word t={late(i) ? 'bad' : i.Status === 'paid' ? 'ok' : 'warn'}>{late(i) ? 'Overdue' : WORD[i.Status || ''] || i.Status}</Word> }]}
      row={i => ({ name: name(i.MemberId), title: name(i.MemberId), sub: <>{i.Kind} {i.Number}<br />{i.DueDate ? `Due ${date(i.DueDate)}` : 'No due date'}</>, side: <><b>{money(i.AmountDueCents)}</b><Word t={late(i) ? 'bad' : i.Status === 'paid' ? 'ok' : 'warn'}>{late(i) ? 'Overdue' : WORD[i.Status || ''] || i.Status}</Word></> })} detail={i => <Invoice i={i} />} />
      : <Split key="e" state={[mem, plans, led]} rows={due} id={d => String(d.m.Id)} base={['payments', tab]} open={route[2]} back="Expected This Month" find={d => `${d.m.BusinessName} ${d.m.MemberId}`} findLabel="Search members" empty="No active members." cols={[{ h: 'Member', w: 'minmax(220px, 1.4fr)', v: d => <Who name={d.m.BusinessName || d.m.MemberId || ''} /> }, { h: 'Plan', w: 'minmax(150px, 1fr)', v: d => (d.plan ? d.plan.Title : <span className={styles.mute}>No plan yet</span>) }, { h: 'Hours Used', w: '150px', v: d => <Two a={hours(d.used)} b={d.plan ? `of ${hours(d.plan.MonthlyHours)}` : undefined} /> }, { h: 'Over', w: '100px', v: d => (d.over ? <Word t="warn">{hours(d.over)}</Word> : '') }, { h: 'Payment Due Day', w: '130px', v: d => d.m.CollectionDay || '' }, { h: 'Expected', w: '130px', end: true, v: d => (d.total === undefined ? <span className={styles.mute}>No price</span> : <b>{money(d.total)}</b>) }]} row={d => ({ name: d.m.BusinessName || '', title: d.m.BusinessName || d.m.MemberId, sub: `${d.plan ? d.plan.Title : 'No plan yet'}${d.m.CollectionDay ? `, day ${d.m.CollectionDay}` : ''}`, side: <><b>{d.total === undefined ? 'No price' : money(d.total)}</b>{!!d.over && <Word t="warn">{hours(d.over)} over</Word>}</> })} detail={d => <Due d={d} />} />}
  </Page>;
}
