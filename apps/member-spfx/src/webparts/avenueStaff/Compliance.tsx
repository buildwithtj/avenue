import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useList, useMemberName, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Go, Page, Rows, Sec, Select, Split, Text, Word, cx, useForm } from './ui';
import { DocActs } from './docs';
import * as A from '../../staff/actions';
import type { IAvenueComplianceCases, IAvenueComplianceOverrides, IAvenueHaccpAnswers, IAvenueMemberDocuments } from '../../staff/schema.generated';
import { date, dateTime, when } from '../../staff/format';

const useMembers = (): [string, string][] => useList('AvenueMembers').rows.slice().sort((a, b) => (a.BusinessName || '').localeCompare(b.BusinessName || '')).map(m => [m.MemberId || '', m.BusinessName || m.MemberId || '']);
function Doc({ d }: { d: IAvenueMemberDocuments }): JSX.Element {
  const name = useMemberName(); const old = useList('AvenueMemberDocuments').rows.filter(x => x.MemberId === d.MemberId && x.DocType === d.DocType && x.Id !== d.Id);
  return <Detail name={name(d.MemberId)} title={d.DocType} sub={name(d.MemberId)} word={<Word t={d.DocStatus === 'Expired' ? 'bad' : d.DocStatus === 'Expiring' ? 'warn' : 'ok'}>{d.DocStatus}</Word>} acts={<DocActs d={d} />} tone="bad"
    alert={d.DocStatus === 'Expired' && !d.SupersededBy && <p><b>Not renewed. New reservations are blocked for this member.</b></p>}>
    <Facts of={[['Expires', date(d.ExpiryDate) || 'No date'], ['Issued', date(d.IssueDate)], ['Number', d.DocNumber], ['Checked', d.Verified ? `Verified${d.VerifiedBy ? ` by ${d.VerifiedBy}` : ''}` : d.RejectedAt ? 'Rejected' : 'Not yet'], ['Checked on', date(d.VerifiedAt || d.RejectedAt)], ['Reason', d.RejectedReason], ['Uploaded by', d.UploadedBy], ['Received', date(d.Created)], ['Last reminder', date(d.RenewalReminderAt)]]} />
    {!!old.length && <Sec title="Other Versions"><Rows empty="" of={old.map(x => ({ key: x.Id, title: x.ExpiryDate ? `Expires ${date(x.ExpiryDate)}` : 'No expiry date', sub: `Received ${date(x.Created)}`, side: <Word>{x.SupersededBy ? 'Replaced' : x.DocStatus}</Word> }))} /></Sec>}
  </Detail>;
}
function Case({ c }: { c: IAvenueComplianceCases }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName();
  const flag = useList('AvenueComplianceFlags').rows.filter(f => !!f.SubmissionId && f.SubmissionId === c.FlagSubmissionId)[0];
  const act = (to: A.CaseMove, title: string, yes: string, required?: boolean): void => { s.ask({ title, text: 'The member is told within a minute.', yes, bad: to === 'Hold', note: 'Message to the member', required }).then(n => (n === undefined ? false : run(to, () => A.moveCase(s, c, to, n), 'Saved. The member is told within a minute.'))).catch(() => undefined); };
  return <Detail name={name(c.MemberId)} title={name(c.MemberId)} sub={c.MemberId} word={<Word t={c.Status === 'Open' || c.Status === 'Hold' ? 'bad' : c.Status === 'More information' ? 'warn' : 'ok'}>{c.Status}</Word>} tone="bad" alert={c.Active && <p><b>A hold is active. This member cannot reserve.</b></p>}
    acts={s.can('ManageDocuments') && <><Btn kind="ink" busy={busy === 'Cleared'} onClick={() => act('Cleared', 'Clear this case?', 'Clear: No Issue')}>Clear: No Issue</Btn>{c.Active && <Btn busy={busy === 'Released'} onClick={() => act('Released', 'Release the hold?', 'Release Hold')}>Release Hold</Btn>}
      <Btn busy={busy === 'More information'} onClick={() => act('More information', 'Ask for more information?', 'Ask Member', true)}>Ask for More Information</Btn>{c.Active ? <Btn busy={busy === 'Hold'} onClick={() => act('Hold', 'Change the message for this hold?', 'Update Message', true)}>Update Hold Message</Btn> : <Btn kind="bad" busy={busy === 'Hold'} onClick={() => act('Hold', 'Hold reservations for this member?', 'Place Hold', true)}>Reservation Hold</Btn>}</>}>
    <Facts of={[['Document', c.DocType], ['Reason', c.Reason], ['Opened', dateTime(c.Created)], ['Member wrote', flag ? flag.Note : c.FlagSubmissionId ? 'Your account cannot read it' : ''], ['Last message to the member', c.StaffMessage]]} />
  </Detail>;
}
/** One form for the two records staff start themselves: a hold and an override. */
function Start({ hold }: { hold: boolean }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const members = useMembers(); const [f, set] = useForm({ m: '', why: '' }); const why: string = !f.m || !f.why.trim() ? 'Choose the member and write a reason.' : '';
  const save = (): void => { if (!why) { run('s', () => (hold ? A.placeHold(s, f.m, f.why) : A.grantOverride(s, f.m, f.why)).then(() => go('compliance', hold ? 'cases' : 'overrides')), hold ? 'Hold placed. The member is told within a minute.' : 'Override granted.').catch(() => undefined); } };
  return <Detail title={hold ? 'Place a Reservation Hold' : 'Grant an Override'} sub={hold ? 'The member cannot reserve until you release it. They see your reason.' : 'Lets a member with an expired document reserve.'} acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>{hold ? 'Place Hold' : 'Grant Override'}</Btn>}><Form onSubmit={save}><Select label="Member" value={f.m} onChange={set('m')} options={members} /><Text label="Reason" area={3} value={f.why} onChange={set('why')} max={1000} /></Form></Detail>;
}
function Override({ o }: { o: IAvenueComplianceOverrides }): JSX.Element {
  const by: string = ((o as { Author?: { EMail?: string } }).Author || {}).EMail || '';
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName();
  const stop = (): void => { s.ask({ title: 'Revoke this override?', text: 'The member cannot reserve again until the document is renewed.', yes: 'Revoke', bad: true }).then(n => (n === undefined ? false : run('r', () => s.store.update('AvenueComplianceOverrides', o.Id, { Active: false }), 'Override revoked.'))).catch(() => undefined); };
  return <Detail name={name(o.MemberId)} title={name(o.MemberId)} sub={o.MemberId} word={<Word t="warn">Active</Word>} acts={<Btn kind="bad" off={!s.owner} why="Only the owner can revoke." busy={busy === 'r'} onClick={stop}>Revoke</Btn>}><Facts of={[['Reason', o.Reason], ['Granted', dateTime(o.Created)], ['Granted by', by]]} /></Detail>;
}
function Haccp({ h }: { h: IAvenueHaccpAnswers }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName(); const st: string = h.ReviewStatus || 'Submitted';
  const act = (yes: boolean): void => { s.ask({ title: yes ? 'Accept these answers?' : 'Return these answers?', text: yes ? '' : 'The member is not e-mailed from here.', yes: yes ? 'Accept' : 'Return', bad: !yes, note: 'Note', required: !yes }).then(n => (n === undefined ? false : run(yes ? 'a' : 'r', () => A.reviewHaccp(s, h.Id, yes, n), yes ? 'Accepted.' : 'Returned.'))).catch(() => undefined); };
  return <Detail name={name(h.MemberId)} title={name(h.MemberId)} sub={`Sent ${when(h.SubmittedAt)}`} word={<Word t={st === 'Accepted' ? 'ok' : 'warn'}>{st}</Word>} acts={s.can('ManageDocuments') && <><Btn kind="ink" busy={busy === 'a'} onClick={() => act(true)}>Accept</Btn><Btn busy={busy === 'r'} onClick={() => act(false)}>Return</Btn></>}
    tone="mute" alert={h.ReviewedAt && <><p><b>Reviewed by {h.ReviewedBy}, {dateTime(h.ReviewedAt)}</b></p>{h.ReviewNote && <p>{h.ReviewNote}</p>}</>}>
    {([['Menu', h.MenuText], ['Process 1', h.RawP1], ['Process 2', h.RawP2], ['Process 3', h.RawP3], ['Packaging', h.Packaging], ['Shelf Life', h.ShelfLife], ['Storage', h.Storage]] as [string, string][]).map(([k, v]) => <Sec key={k} title={k}><p className={styles.pre}>{v || <span className={styles.mute}>No answer</span>}</p></Sec>)}
  </Detail>;
}
export function Compliance(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const { can } = useStaff(); const T: string[] = ['documents', 'cases', 'overrides', 'haccp']; const tab: string = T.indexOf(route[1]) >= 0 ? route[1] : T[0]; const base: string[] = ['compliance', tab];
  const docs = useList('AvenueMemberDocuments'); const cases = useList('AvenueComplianceCases'); const ov = useList('AvenueComplianceOverrides'); const hc = useList('AvenueHaccpAnswers'); const [show, setShow] = React.useState<string>('todo');
  const live = docs.rows.filter(d => !d.SupersededBy); const F: Record<string, (d: IAvenueMemberDocuments) => boolean> = { todo: d => d.DocStatus !== 'Current' || !d.Verified, Expired: d => d.DocStatus === 'Expired', Expiring: d => d.DocStatus === 'Expiring', verify: d => !d.Verified, all: () => true };
  const list = (show === 'all' ? docs.rows : live).filter(F[show]).sort((a, b) => (Date.parse(a.ExpiryDate || '') || 9e15) - (Date.parse(b.ExpiryDate || '') || 9e15)); const rank: Record<string, number> = { Open: 0, Hold: 1, 'More information': 2 };
  const cs = cases.rows.slice().sort((a, b) => (rank[a.Status || ''] ?? 3) - (rank[b.Status || ''] ?? 3) || b.Id - a.Id); const over = ov.rows.filter(o => o.Active);
  const add = (t: string): JSX.Element => <Go to={[...base, 'new']} className={cx(styles.btn, styles.ink)}>{t}</Go>;
  return <Page title="Compliance" base="compliance" tab={tab} tabs={[{ id: 'documents', label: 'Documents', n: live.filter(F.todo).length }, { id: 'cases', label: 'Cases and Holds', n: cs.filter(c => c.Status === 'Open').length }, { id: 'overrides', label: 'Overrides', n: over.length }, { id: 'haccp', label: 'HACCP Answers', n: hc.rows.filter(h => (h.ReviewStatus || 'Submitted') === 'Submitted').length }]}
    actions={can('ManageDocuments') && (tab === 'cases' ? add('Place a Hold') : tab === 'overrides' ? add('Grant an Override') : undefined)}>
    {tab === 'documents' ? <Split state={docs} rows={list} all={docs.rows} id={d => String(d.Id)} base={base} open={route[2]} back="Documents" find={d => `${name(d.MemberId)} ${d.MemberId} ${d.DocType}`} findLabel="Search member or document" empty="Nothing to check here."
      tools={<select className={styles.pick} aria-label="Show" value={show} onChange={e => setShow(e.target.value)}><option value="todo">Needs Attention</option><option value="Expired">Expired</option><option value="Expiring">Expiring</option><option value="verify">To Verify</option><option value="all">All</option></select>}
      row={d => ({ name: name(d.MemberId), title: name(d.MemberId), sub: <>{d.DocType}<br />{d.ExpiryDate ? `${d.DocStatus === 'Expired' ? 'Expired' : 'Expires'} ${date(d.ExpiryDate)}` : 'No expiry date'}</>, side: <><Word t={d.DocStatus === 'Expired' ? 'bad' : d.DocStatus === 'Expiring' ? 'warn' : 'ok'}>{d.SupersededBy ? 'Replaced' : d.DocStatus}</Word>{!d.Verified && <Word t="warn">To verify</Word>}</> })} detail={d => <Doc d={d} />} />
      : tab === 'cases' ? <Split key="c" state={cases} rows={cs} id={c => String(c.Id)} base={base} open={route[2]} back="Cases and Holds" find={c => `${name(c.MemberId)} ${c.Reason} ${c.DocType}`} empty="No cases." create={<Start key="h" hold />} row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: [c.DocType, c.Reason].filter(x => x).join(', '), side: <Word t={c.Status === 'Open' || c.Active ? 'bad' : c.Status === 'More information' ? 'warn' : 'mute'}>{c.Status}</Word> })} detail={c => <Case c={c} />} />
        : tab === 'overrides' ? <Split key="o" state={ov} rows={over} id={o => String(o.Id)} base={base} open={route[2]} back="Overrides" empty="No override is active." create={<Start key="o" hold={false} />} row={o => ({ name: name(o.MemberId), title: name(o.MemberId), sub: o.Reason, side: date(o.Created) })} detail={o => <Override o={o} />} />
          : <Split key="p" state={hc} rows={hc.rows.slice().sort((a, b) => Date.parse(b.SubmittedAt || '') - Date.parse(a.SubmittedAt || ''))} id={h => String(h.Id)} base={base} open={route[2]} back="HACCP Answers" empty="No answers sent yet." row={h => ({ name: name(h.MemberId), title: name(h.MemberId), sub: when(h.SubmittedAt), side: <Word t={h.ReviewStatus === 'Accepted' ? 'ok' : 'warn'}>{h.ReviewStatus || 'Submitted'}</Word> })} detail={h => <Haccp h={h} />} />}
  </Page>;
}
