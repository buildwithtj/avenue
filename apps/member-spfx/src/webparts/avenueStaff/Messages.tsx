import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useList, useMemberName, useRoute, useStaff } from './context';
import { Btn, Detail, Form, Page, Rows, Sec, Seg, Select, Split, Text, Two, Who, Word, cx, useForm } from './ui';
import { OpenFile } from './docs';
import * as A from '../../staff/actions';
import type { IAvenueSupportCases } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { dateTime, when } from '../../staff/format';

const TONE: Record<string, Tone> = { Open: 'warn', Answered: 'ok', Closed: 'mute', Archived: 'mute' };
function Case({ c }: { c: IAvenueSupportCases }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const name = useMemberName(); const [text, setText] = React.useState<string>(''); const topics = useList('AvenueSupportCategories').rows.filter(t => t.Active || t.Title === c.Category).map(t => t.Title || '').filter((t, i, a) => a.indexOf(t) === i);
  const thread = useList('AvenueSupportMessages').rows.filter(m => !!c.ThreadId && m.ThreadId === c.ThreadId).sort((a, b) => a.Id - b.Id); const files = useList('AvenueSupportFiles').rows.filter(f => !!c.CaseId && f.CaseId === c.CaseId);
  const [f, set] = useForm({ topic: c.Category || '', status: c.Status || '' }); const shut: boolean = c.Status === 'Closed' || c.Status === 'Archived'; const dirty: boolean = f.topic !== (c.Category || '') || f.status !== c.Status;
  const move = (to: string, done: string): void => { run(to, () => A.setCase(s, c, to).then(() => set('status')(to)), done).catch(() => undefined); };
  const old: boolean = !!c.StaffReply && !thread.some(m => m.Reply === c.StaffReply);
  return <Detail name={name(c.MemberId)} title={c.Subject || 'No subject'} sub={<>{name(c.MemberId)}, {c.Category || 'No topic'}<br />{c.MemberId}{c.Status === 'Archived' && c.ArchivedAt && <><br />Archived by {c.ArchivedBy}, {dateTime(c.ArchivedAt)}</>}</>} word={<Word t={TONE[c.Status || '']}>{c.Status}</Word>}
    acts={<>{shut ? <Btn kind="ink" busy={busy === 'Open'} onClick={() => move('Open', 'Reopened.')}>Reopen</Btn> : <Btn busy={busy === 'Closed'} onClick={() => move('Closed', 'Closed.')}>Close</Btn>}{c.Status !== 'Archived' && <Btn busy={busy === 'Archived'} onClick={() => move('Archived', 'Archived.')}>Archive</Btn>}</>}>
    {(thread.length ? thread.map(m => ({ k: m.Id, t: m.Body, r: m.Reply, d: m.Created })) : [{ k: 0, t: c.LastMessage, r: '', d: c.CreatedAt || c.Created }]).map((m, i, a) => <React.Fragment key={m.k}><div className={styles.bub}><small>{name(c.MemberId)}, {when(m.d)}</small>{m.t}</div>{m.r && !(a[i + 1] && a[i + 1].r === m.r) && <div className={cx(styles.bub, styles.mine)}><small>Staff</small>{m.r}</div>}</React.Fragment>)}
    {old && <div className={cx(styles.bub, styles.mine)}><small>{c.RepliedBy || 'Staff'}, {dateTime(c.RepliedAt)}</small>{c.StaffReply}</div>}
    {!!files.length && <Sec title="Files"><Rows empty="" of={files.map((x, i) => ({ key: x.Id, title: x.Title || `File ${i + 1}`, acts: <OpenFile list="AvenueSupportFiles" match={r => r.Id === x.Id} /> }))} /></Sec>}
    {!shut && <Sec title="Reply"><Form onSubmit={() => { if (text.trim()) { run('r', () => A.replyCase(s, c, text).then(() => { setText(''); set('status')('Answered'); }), 'Reply sent.').catch(() => undefined); } }}><Text label="Your reply" area={4} max={4000} value={text} onChange={setText} /><div className={cx(styles.acts, styles.wide)}><Btn submit kind="ink" off={!text.trim()} why="Write the reply first." busy={busy === 'r'}>Send Reply</Btn></div></Form></Sec>}
    <Sec title="Topic and Status"><Form onSubmit={() => { if (dirty) { run('m', () => A.setCase(s, c, f.status, f.topic), 'Saved.').catch(() => undefined); } }}><Select label="Topic" value={f.topic} onChange={set('topic')} options={topics} /><Select label="Status" value={f.status} onChange={set('status')} options={['Open', 'Answered', 'Closed', 'Archived']} /><div className={cx(styles.acts, styles.wide)}><Btn submit off={!dirty} why="Nothing has changed." busy={busy === 'm'}>Save Topic and Status</Btn></div></Form></Sec>
  </Detail>;
}
export function Messages(): JSX.Element {
  const route = useRoute(); const name = useMemberName(); const st = useList('AvenueSupportCases'); const topics = useList('AvenueSupportCategories').rows.map(t => t.Title || '').filter((t, i, a) => a.indexOf(t) === i); const [show, setShow] = React.useState<string>('All'); const [topic, setTopic] = React.useState<string>('');
  const at = (c: IAvenueSupportCases): number => Date.parse(c.Modified || c.CreatedAt || c.Created || '') || 0;
  const rank: string[] = ['Open', 'Answered', 'Closed', 'Archived'];
  const rows = st.rows.filter(c => (show === 'All' ? c.Status !== 'Archived' : c.Status === show) && (!topic || c.Category === topic)).sort((a, b) => rank.indexOf(a.Status || '') - rank.indexOf(b.Status || '') || at(b) - at(a));
  return <Page title="Messages"><Split state={st} rows={rows} all={st.rows} id={c => String(c.Id)} base={['messages']} open={route[1]} back="Messages" find={c => `${name(c.MemberId)} ${c.Subject} ${c.LastMessage}`} findLabel="Search messages" empty="No messages."
    tools={<><Seg label="Status" value={show} onChange={setShow} options={['All', 'Open', 'Answered', 'Closed', 'Archived'].map(x => [x, x, st.rows.filter(c => (x === 'All' ? c.Status !== 'Archived' : c.Status === x)).length] as [string, string, number])} /><select className={styles.pick} aria-label="Topic" value={topic} onChange={e => setTopic(e.target.value)}><option value="">All Topics</option>{topics.map(t => <option key={t}>{t}</option>)}</select></>}
    cols={[{ h: 'Member', w: 'minmax(200px, 1fr)', v: c => <Who name={name(c.MemberId)} /> }, { h: 'Message', w: 'minmax(260px, 2.2fr)', v: c => <Two a={c.Subject || 'No subject'} b={<span className={styles.one1}>{c.LastMessage}</span>} /> }, { h: 'Topic', w: '150px', v: c => c.Category || <span className={styles.mute}>No topic</span> }, { h: 'Sent', w: '170px', v: c => <span className={styles.mute}>{when(c.CreatedAt || c.Created)}</span> }, { h: 'Status', w: '120px', v: c => <Word t={TONE[c.Status || '']}>{c.Status === 'Open' ? 'Waiting' : c.Status}</Word> }]}
    row={c => ({ name: name(c.MemberId), title: name(c.MemberId), sub: <>{c.Subject}<br />{when(c.CreatedAt || c.Created)}</>, side: <Word t={TONE[c.Status || '']}>{c.Status === 'Open' ? 'Waiting' : c.Status}</Word> })} detail={c => <Case c={c} />} /></Page>;
}
