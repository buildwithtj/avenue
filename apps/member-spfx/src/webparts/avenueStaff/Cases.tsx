// Event requests and storage requests: the same decisions on two lists.
import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useFacility, useList, useMemberName, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Page, Sec, Split, Text, Word } from './ui';
import { useAnswer } from './Payments';
import * as A from '../../staff/actions';
import { DEPOSIT_CENTS, EVENT_CLEANING_CENTS, PACKAGES } from '../../avenue/events';
import { STORAGE_RATES } from '../../avenue/storageRates';
import type { IAvenueEventCases, IAvenueStorageCases } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { date, dateTime, money } from '../../staff/format';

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
function Event({ c }: { c: IAvenueEventCases }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const { busy, run, decline, reopen } = useCase('AvenueEventCases', c); const pack = PACKAGES[c.Package as keyof typeof PACKAGES]; const sheet: number | undefined = pack && pack.priceCents + EVENT_CLEANING_CENTS;
  const [q, setQ] = React.useState<string>(dollars(c.QuoteCents) || dollars(sheet)); const fac = useFacility();
  // The request that belongs to this event, also after the page was closed: the newest one.
  const id: string = A.caseRequest(c); const last = useList('AvenueHostRequests').rows.filter(r => r.RequestId === id || (r.RequestId || '').indexOf(`${id}.`) === 0).sort((a, b) => b.Id - a.Id)[0]; const ans = useAnswer((last && last.RequestId) || '');
  const bad: string = !q.trim() || !(Number(q) >= 0) ? 'Enter the quote in dollars.' : ''; const past: boolean = !(Date.parse(c.EventDate || '') > Date.now()); const why: string = bad || (past ? 'This event date has passed, so invoices cannot be requested.' : ''); const st: string = c.Status || '';
  const ok = (): void => { s.ask({ title: 'Approve and request the invoices?', text: `${name(c.MemberId)}, ${date(c.EventDate)}\nQuote ${money(A.cents(q))}. ${fac && fac.StripeBillingOn ? 'Stripe creates the deposit and the balance invoice at the sheet price (test mode).' : 'Stripe billing is off in Setup, so no invoice is made now.'}`, yes: 'Approve' }).then(n => (n === undefined ? false : run('a', () => A.approveEvent(s, c, q), 'Approved. The invoices were requested.'))).catch(() => undefined); };
  const again: boolean = !!last && /^(Error|Refused|Try again)/i.test(last.Outcome || '');
  return <Detail name={name(c.MemberId)} title={name(c.MemberId)} sub={`${c.Package} event, ${date(c.EventDate)}`} word={<Word t={TONE[st]}>{st}</Word>} tone="ok" alert={ans && <p><b>{ans.text}</b></p>}
    acts={<>{st === 'Requested' && <><Btn kind="ink" off={!!why} why={why} busy={busy === 'a'} onClick={ok}>Approve and Request Invoices</Btn><Btn busy={busy === 'd'} onClick={decline}>Decline</Btn></>}{st === 'Approved' && again && <Btn off={past} why="This event date has passed." busy={busy === 'g'} onClick={() => { run('g', () => A.caseInvoices(s, c), 'Asked again.').catch(() => undefined); }}>Request Invoices Again</Btn>}{st === 'Approved' && <Btn kind="ink" busy={busy === 'i'} onClick={() => { run('i', () => A.markInvoiced(s, c), 'Marked invoiced.').catch(() => undefined); }}>Mark Invoiced</Btn>}{(st === 'Approved' || st === 'Declined') && <Btn busy={busy === 'o'} onClick={reopen}>Re-open</Btn>}</>}>
    <Facts of={[['Event date', date(c.EventDate)], ['Package', c.Package], ['Guests', c.Guests], ['Quote', c.QuoteCents === null || c.QuoteCents === undefined ? 'Not set' : money(c.QuoteCents)], ['Sheet price with cleaning', sheet ? money(sheet) : ''], ['Deposit', money(DEPOSIT_CENTS)], ['Requested', date(c.Created)], ['Decided', c.DecidedAt ? `${dateTime(c.DecidedAt)}, ${c.DecidedBy || ''}` : '']]} />
    {(st === 'Requested' || st === 'Approved') && <Sec title="Quote"><Form onSubmit={() => { if (!bad && st === 'Approved') { run('q', () => A.saveQuote(s, c, q), 'Quote saved. Invoices already requested keep the sheet price.').catch(() => undefined); } }}><Text label="Quote ($)" type="number" value={q} onChange={setQ} error={q.trim() && bad ? bad : undefined} />{st === 'Approved' && <div className={styles.acts}><Btn submit off={!!bad || A.cents(q) === c.QuoteCents} why={bad || 'Nothing has changed.'} busy={busy === 'q'}>Save Quote</Btn></div>}</Form></Sec>}
    {c.Notes && <Sec title="Request and Notes"><p className={styles.pre}>{c.Notes}</p></Sec>}
  </Detail>;
}
function StorageCase({ c }: { c: IAvenueStorageCases }): JSX.Element {
  const s = useStaff(); const name = useMemberName(); const { busy, run, decline, reopen } = useCase('AvenueStorageCases', c); const sheet: number | undefined = rateOf(c); const [q, setQ] = React.useState<string>(dollars(c.MonthlyCents) || dollars(sheet)); const bad: string = Number(q) > 0 ? '' : 'Enter the amount in dollars.'; const st: string = c.Status || '';
  const per: string = c.RentalPeriod === 'Weekly' ? 'week' : c.RentalPeriod === 'Daily' ? 'day' : 'month';
  const ok = (): void => { s.ask({ title: 'Approve this storage?', text: `${name(c.MemberId)}, ${money(A.cents(q))} each ${per}. Billing is done by hand.`, yes: 'Approve' }).then(n => (n === undefined ? false : run('a', () => A.approveStorage(s, c, q), 'Approved. Billing is done by hand.'))).catch(() => undefined); };
  return <Detail name={name(c.MemberId)} title={name(c.MemberId)} sub={[c.Item, c.Portion].filter(x => x).join(', ')} word={<Word t={TONE[st]}>{st}</Word>}
    acts={<>{st === 'Requested' && <><Btn kind="ink" off={!!bad} why={bad} busy={busy === 'a'} onClick={ok}>Approve</Btn><Btn busy={busy === 'd'} onClick={decline}>Decline</Btn></>}{(st === 'Approved' || st === 'Declined') && <Btn busy={busy === 'o'} onClick={reopen}>Re-open</Btn>}</>}>
    <Facts of={[['Storage', c.Item], ['Part', c.Portion], ['Quantity', c.Quantity], ['Rented by the', per], ['Amount', c.MonthlyCents ? money(c.MonthlyCents) : 'Not set'], ['Rate sheet', sheet === undefined ? '' : money(sheet)], ['Requested', date(c.Created)], ['With reservation', c.ReservationRequestId], ['Decided', c.DecidedAt ? `${dateTime(c.DecidedAt)}, ${c.DecidedBy || ''}` : '']]} />
    {st === 'Requested' && <p className={styles.mute}>Confirm the amount with the member before you approve.</p>}
    {(st === 'Requested' || st === 'Approved') && <Sec title="Amount"><Form onSubmit={() => { if (!bad && st === 'Approved') { run('q', () => A.saveStorageAmount(s, c, q), 'Amount saved.').catch(() => undefined); } }}><Text label={`Amount each ${per} ($)`} type="number" value={q} onChange={setQ} error={q.trim() && bad ? bad : undefined} />{st === 'Approved' && <div className={styles.acts}><Btn submit off={!!bad || A.cents(q) === c.MonthlyCents} why={bad || 'Nothing has changed.'} busy={busy === 'q'}>Save Amount</Btn></div>}</Form></Sec>}
    {c.Notes && <Sec title="Request and Notes"><p className={styles.pre}>{c.Notes}</p></Sec>}
  </Detail>;
}
const Filter = ({ v, set, of }: { v: string; set(x: string): void; of: string[] }): JSX.Element => <select className={styles.pick} aria-label="Show" value={v} onChange={e => set(e.target.value)}>{['All', ...of].map(x => <option key={x}>{x}</option>)}</select>;
export function Events(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const st = useList('AvenueEventCases'); const [v, set] = React.useState<string>('All'); const rank: Record<string, number> = { Requested: 0, Approved: 1, Invoiced: 2 };
  const rows = st.rows.filter(c => v === 'All' || c.Status === v).sort((a, b) => (rank[a.Status || ''] ?? 3) - (rank[b.Status || ''] ?? 3) || Date.parse(a.EventDate || '') - Date.parse(b.EventDate || ''));
  return <Page title="Events" sub="Private event requests"><Split state={st} rows={rows} all={st.rows} id={c => String(c.Id)} base={['events']} open={route[1]} back="Events" find={c => `${name(c.MemberId)} ${c.Package}`} empty="No event requests here." tools={<Filter v={v} set={set} of={['Requested', 'Approved', 'Invoiced', 'Declined']} />} row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: `${c.Package}, ${date(c.EventDate)}`, side: <Word t={TONE[c.Status || '']}>{c.Status}</Word> })} detail={c => <Event c={c} />} /></Page>;
}
export function Storage(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const st = useList('AvenueStorageCases'); const [v, set] = React.useState<string>('All'); const rank: Record<string, number> = { Requested: 0, Approved: 1 };
  const rows = st.rows.filter(c => v === 'All' || c.Status === v).sort((a, b) => (rank[a.Status || ''] ?? 2) - (rank[b.Status || ''] ?? 2) || (Date.parse(b.DecidedAt || '') || 0) - (Date.parse(a.DecidedAt || '') || 0));
  return <Page title="Storage" sub="Paid storage requests"><Split state={st} rows={rows} all={st.rows} id={c => String(c.Id)} base={['storage']} open={route[1]} back="Storage" find={c => `${name(c.MemberId)} ${c.Item}`} empty="No storage requests here." tools={<Filter v={v} set={set} of={['Requested', 'Approved', 'Declined']} />} row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: [c.Item, c.Portion].filter(x => x).join(', '), side: <><Word t={TONE[c.Status || '']}>{c.Status}</Word>{c.MonthlyCents ? money(c.MonthlyCents) : ''}</> })} detail={c => <StorageCase c={c} />} /></Page>;
}
