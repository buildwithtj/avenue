// Event requests and storage requests: the same decisions on two lists.
import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useFacility, useList, useMemberName, useRoute, useStaff } from './context';
import { Bill, Btn, Detail, Facts, Form, Page, Sec, Seg, Split, Text, Trail, Two, Who, Word } from './ui';
import { readNotes } from '../../staff/notes';
import { useAnswer } from './Payments';
import * as A from '../../staff/actions';
import { DEPOSIT_CENTS, EVENT_CLEANING_CENTS, PACKAGES } from '../../avenue/events';
import { STORAGE_RATES } from '../../avenue/storageRates';
import type { IAvenueEventCases, IAvenueStorageCases } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { date, dateTime, dayLabel, dayOf, money } from '../../staff/format';

const TONE: Record<string, Tone> = { Requested: 'warn', Approved: 'ok', Invoiced: 'ok', Declined: 'mute' };
const dollars = (c?: number | null): string => (c ? (c / 100).toFixed(2) : '');
/** What the client's rate sheet says for this storage, in cents. */
export function rateOf(c: { Item?: string | null; Portion?: string | null; RentalPeriod?: string | null; Quantity?: number | null }): number | undefined {
  const r = STORAGE_RATES.filter(x => x.unit === c.Item && x.portion === c.Portion)[0]; const usd: number | undefined = r && (r.usd as Record<string, number>)[c.RentalPeriod || ''];
  return usd === undefined ? undefined : usd * 100 * (c.Quantity || 1);
}
function useCase(list: 'AvenueEventCases' | 'AvenueStorageCases', c: IAvenueEventCases | IAvenueStorageCases): { busy: string; run: ReturnType<typeof useAction>['run']; decline(): void; reopen(): void } {
  const s = useStaff(); const { busy, run } = useAction();
  const event: boolean = list === 'AvenueEventCases';
  return { busy, run, decline: () => { s.ask({ title: 'Decline this request?', yes: 'Decline', bad: true, note: 'Reason', required: true }).then(n => (n === undefined ? false : run('d', () => A.declineCase(s, list, c, n), 'Declined.'))).catch(() => undefined); },
    reopen: () => { s.ask({ title: 'Re-open this request?', text: `It goes back to Requested.${event && c.Status === 'Approved' ? ' If Stripe already made the invoices, the owner has to void them in Stripe.' : ''}`, yes: 'Re-open', note: 'Reason', required: true }).then(n => (n === undefined ? false : run('o', () => A.reopenCase(s, list, c, n), 'Re-opened.'))).catch(() => undefined); } };
}
/** What the member sent, as facts and amounts instead of a block of text. */
function Sent({ notes, skip }: { notes?: string | null; skip?: string[] }): JSX.Element | null {
  const n = readNotes(notes); const facts = n.facts.filter(f => (skip || []).indexOf(f[0]) < 0);
  return <>{!!n.bill.length && <Sec title="Price"><Bill of={n.bill} total={[n.quoted ? 'Total before quoted items' : 'Total', n.total]} />{n.deposit && <p className={styles.under}>Refundable deposit {n.deposit}, invoiced separately.</p>}</Sec>}
    {!!(facts.length || n.text.length) && <Sec title="Request and Notes">{!!facts.length && <Facts of={facts} />}{n.text.map((t, i) => <p key={i} className={styles.para}>{t}</p>)}</Sec>}</>;
}
const away = (iso?: string | null): string => { const n: number = Math.round((Date.parse(iso || '') - Date.now()) / 86400000); return !iso || isNaN(n) ? '' : n < 0 ? 'Date passed' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };
function Event({ c }: { c: IAvenueEventCases }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const { busy, run, decline, reopen } = useCase('AvenueEventCases', c); const pack = PACKAGES[c.Package as keyof typeof PACKAGES]; const sheet: number | undefined = pack && pack.priceCents + EVENT_CLEANING_CENTS;
  // The quote starts at the total of the request (package, additional hours, cleaning), never below the package price.
  const asked: number = Math.round(Number((readNotes(c.Notes).total || '').replace(/[^0-9.]/g, '')) * 100) || 0;
  const [q, setQ] = React.useState<string>(dollars(c.QuoteCents) || dollars(sheet && Math.max(sheet, asked))); const fac = useFacility();
  // The request that belongs to this event, also after the page was closed: the newest one.
  const id: string = A.caseRequest(c); const last = useList('AvenueHostRequests').rows.filter(r => r.RequestId === id || (r.RequestId || '').indexOf(`${id}.`) === 0).sort((a, b) => b.Id - a.Id)[0]; const ans = useAnswer((last && last.RequestId) || '');
  const bad: string = !(Number(q) >= 1) ? 'Enter the quote in dollars.' : ''; const past: boolean = !(Date.parse(c.EventDate || '') > Date.now()); const why: string = bad || (past ? 'This event date has passed, so invoices cannot be requested.' : ''); const st: string = c.Status || '';
  const ok = (): void => { s.ask({ title: 'Approve and request the invoices?', text: `${name(c.MemberId)}, ${date(c.EventDate)}\nQuote ${money(A.cents(q))}. ${fac && fac.StripeBillingOn ? 'Stripe creates the deposit invoice and the balance invoice for this quote (test mode).' : 'Stripe billing is off in Setup, so no invoice is created.'}`, yes: 'Approve' }).then(n => (n === undefined ? false : run('a', () => A.approveEvent(s, c, q), 'Approved. The invoices were requested.'))).catch(() => undefined); };
  const again: boolean = !!last && /^(Error|Refused|Try again)/i.test(last.Outcome || '');
  return <Detail name={name(c.MemberId)} title={name(c.MemberId)} sub={c.MemberId} word={<Word t={TONE[st]}>{st}</Word>} keys={[['Event date', date(c.EventDate), away(c.EventDate)], ['Package', c.Package, c.Guests ? `${c.Guests} guests` : ''], ['Quote', c.QuoteCents === null || c.QuoteCents === undefined ? 'Not set' : money(c.QuoteCents), `Deposit ${money(DEPOSIT_CENTS)}`]]} tone="ok" alert={ans && <p><b>{ans.text}</b></p>}
    acts={<>{st === 'Requested' && <><Btn kind="ink" off={!!why} why={why} busy={busy === 'a'} onClick={ok}>Approve and Request Invoices</Btn><Btn busy={busy === 'd'} onClick={decline}>Decline</Btn></>}{st === 'Approved' && again && <Btn off={past} why="This event date has passed." busy={busy === 'g'} onClick={() => { run('g', () => A.caseInvoices(s, c), 'Asked again.').catch(() => undefined); }}>Request Invoices Again</Btn>}{st === 'Approved' && <Btn kind="ink" busy={busy === 'i'} onClick={() => { run('i', () => A.markInvoiced(s, c), 'Marked invoiced.').catch(() => undefined); }}>Mark Invoiced</Btn>}{(st === 'Approved' || st === 'Declined') && <Btn busy={busy === 'o'} onClick={reopen}>Re-open</Btn>}</>}>
    {(st === 'Requested' || st === 'Approved') && <Sec title="Quote"><Form onSubmit={() => { if (!bad && st === 'Approved') { run('q', () => A.saveQuote(s, c, q), 'Quote saved. Invoices already requested do not change.').catch(() => undefined); } }}><Text label="Quote ($)" hint={sheet ? `Package with Event Cleaning: ${money(sheet)}` : undefined} type="number" value={q} onChange={setQ} error={q.trim() && bad ? bad : undefined} />{st === 'Approved' && <div className={styles.acts}><Btn submit off={!!bad || A.cents(q) === c.QuoteCents} why={bad || 'Nothing has changed.'} busy={busy === 'q'}>Save Quote</Btn></div>}</Form></Sec>}
    <Sent notes={c.Notes} /><Trail of={[['Requested', dateTime(c.Created)], [st === 'Requested' ? 'Decided before' : st, dateTime(c.DecidedAt), c.DecidedBy, TONE[st]]]} />
  </Detail>;
}
function StorageCase({ c }: { c: IAvenueStorageCases }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const { busy, run, decline, reopen } = useCase('AvenueStorageCases', c); const sheet: number | undefined = rateOf(c); const [q, setQ] = React.useState<string>(dollars(c.MonthlyCents) || dollars(sheet)); const bad: string = Number(q) > 0 ? '' : 'Enter the amount in dollars.'; const st: string = c.Status || '';
  const per: string = c.RentalPeriod === 'Weekly' ? 'week' : c.RentalPeriod === 'Daily' ? 'day' : 'month';
  const ok = (): void => { s.ask({ title: 'Approve this storage request?', text: `${name(c.MemberId)}, ${money(A.cents(q))} each ${per}. Billing is manual.`, yes: 'Approve' }).then(n => (n === undefined ? false : run('a', () => A.approveStorage(s, c, q), 'Approved. Billing is manual.'))).catch(() => undefined); };
  return <Detail name={name(c.MemberId)} title={name(c.MemberId)} sub={c.MemberId} word={<Word t={TONE[st]}>{st}</Word>} keys={[['Storage', c.Item, [c.Portion, c.Quantity && c.Quantity > 1 ? `Quantity ${c.Quantity}` : ''].filter(x => x).join(', ')], ['Rental Period', c.RentalPeriod || 'Monthly'], ['Amount', c.MonthlyCents ? money(c.MonthlyCents) : 'Not set', sheet === undefined ? '' : `Listed rate ${money(sheet)}`]]}
    acts={<>{st === 'Requested' && <><Btn kind="ink" off={!!bad} why={bad} busy={busy === 'a'} onClick={ok}>Approve</Btn><Btn busy={busy === 'd'} onClick={decline}>Decline</Btn></>}{(st === 'Approved' || st === 'Declined') && <Btn busy={busy === 'o'} onClick={reopen}>Re-open</Btn>}</>}>
    {(st === 'Requested' || st === 'Approved') && <Sec title="Amount"><Form onSubmit={() => { if (!bad && st === 'Approved') { run('q', () => A.saveStorageAmount(s, c, q), 'Amount saved.').catch(() => undefined); } }}><Text label={`Amount each ${per} ($)`} hint={st === 'Requested' ? 'Confirm the amount with the member before you approve.' : undefined} type="number" value={q} onChange={setQ} error={q.trim() && bad ? bad : undefined} />{st === 'Approved' && <div className={styles.acts}><Btn submit off={!!bad || A.cents(q) === c.MonthlyCents} why={bad || 'Nothing has changed.'} busy={busy === 'q'}>Save Amount</Btn></div>}</Form></Sec>}
    <Sent notes={c.Notes} />{c.ReservationRequestId && <Sec title="Details"><Facts of={[['With reservation', c.ReservationRequestId]]} /></Sec>}<Trail of={[['Requested', dateTime(c.Created)], [st === 'Requested' ? 'Decided before' : st, dateTime(c.DecidedAt), c.DecidedBy, TONE[st]]]} />
  </Detail>;
}
const Filter = ({ v, set, of, rows }: { v: string; set(x: string): void; of: string[]; rows: { Status?: string | null }[] }): JSX.Element => <Seg label="Show" value={v} onChange={set} options={['All', ...of].map(x => [x, x, x === 'All' ? rows.length : rows.filter(r => r.Status === x).length] as [string, string, number])} />;
export function Events(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const st = useList('AvenueEventCases'); const [v, set] = React.useState<string>('All'); const rank: Record<string, number> = { Requested: 0, Approved: 1, Invoiced: 2 };
  const rows = st.rows.filter(c => v === 'All' || c.Status === v).sort((a, b) => (rank[a.Status || ''] ?? 3) - (rank[b.Status || ''] ?? 3) || Date.parse(a.EventDate || '') - Date.parse(b.EventDate || ''));
  return <Page title="Events"><Split state={st} rows={rows} all={st.rows} id={c => String(c.Id)} base={['events']} open={route[1]} back="Events" find={c => `${name(c.MemberId)} ${c.Package}`} empty="No event requests." tools={<Filter v={v} set={set} rows={st.rows} of={['Requested', 'Approved', 'Invoiced', 'Declined']} />} cols={[{ h: 'Member', w: 'minmax(220px, 1.4fr)', v: c => <Who name={name(c.MemberId)} sub={c.Guests ? `${c.Guests} guests` : undefined} /> }, { h: 'Package', w: 'minmax(120px, 1fr)', v: c => <b>{c.Package}</b> }, { h: 'Event Date', w: '170px', v: c => <Two a={date(c.EventDate)} b={away(c.EventDate)} /> }, { h: 'Requested', w: '140px', v: c => <span className={styles.mute}>{dayLabel(dayOf(c.Created || new Date()))}</span> }, { h: 'Quote', w: '120px', end: true, v: c => (c.QuoteCents ? <b>{money(c.QuoteCents)}</b> : <span className={styles.mute}>Not set</span>) }, { h: 'Status', w: '130px', v: c => <Word t={TONE[c.Status || '']}>{c.Status}</Word> }]} row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: `${c.Package}, ${date(c.EventDate)}`, side: <Word t={TONE[c.Status || '']}>{c.Status}</Word> })} detail={c => <Event c={c} />} /></Page>;
}
export function Storage(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const st0 = useList('AvenueStorageCases'); const asked = useList('AvenueStorageRequests').rows; const [v, set] = React.useState<string>('All'); const rank: Record<string, number> = { Requested: 0, Approved: 1 };
  // The size and rental period are on the member's own request; the case only repeats them when the flow copied them.
  const st = { ...st0, rows: st0.rows.map(c => { const r = c.RentalPeriod ? undefined : asked.filter(x => x.RequestId === c.RequestId)[0]; return r ? { ...c, RentalPeriod: r.RentalPeriod, Portion: r.Portion, ReservationRequestId: r.ReservationRequestId } : c; }) };
  const rows = st.rows.filter(c => v === 'All' || c.Status === v).sort((a, b) => (rank[a.Status || ''] ?? 2) - (rank[b.Status || ''] ?? 2) || (Date.parse(b.DecidedAt || '') || 0) - (Date.parse(a.DecidedAt || '') || 0));
  return <Page title="Storage"><Split state={st} rows={rows} all={st.rows} id={c => String(c.Id)} base={['storage']} open={route[1]} back="Storage" find={c => `${name(c.MemberId)} ${c.Item}`} empty="No storage requests." tools={<Filter v={v} set={set} rows={st.rows} of={['Requested', 'Approved', 'Declined']} />} cols={[{ h: 'Member', w: 'minmax(220px, 1.3fr)', v: c => <Who name={name(c.MemberId)} /> }, { h: 'Storage', w: 'minmax(180px, 1.3fr)', v: c => <Two a={c.Item} b={c.Portion} /> }, { h: 'Rental Period', w: '130px', v: c => c.RentalPeriod || 'Monthly' }, { h: 'Requested', w: '140px', v: c => <span className={styles.mute}>{dayLabel(dayOf(c.Created || new Date()))}</span> }, { h: 'Amount', w: '120px', end: true, v: c => (c.MonthlyCents ? <b>{money(c.MonthlyCents)}</b> : <span className={styles.mute}>Not set</span>) }, { h: 'Status', w: '130px', v: c => <Word t={TONE[c.Status || '']}>{c.Status}</Word> }]} row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: [c.Item, c.Portion].filter(x => x).join(', '), side: <><Word t={TONE[c.Status || '']}>{c.Status}</Word>{c.MonthlyCents ? money(c.MonthlyCents) : ''}</> })} detail={c => <StorageCase key={c.RentalPeriod || ''} c={c} />} /></Page>;
}
