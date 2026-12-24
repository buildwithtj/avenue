import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useFacility, useList, useMemberName, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Go, Page, Select, Split, Switch, Text, Word, cx, useForm } from './ui';
import * as A from '../../staff/actions';
import type { IAvenueNoticeDrafts, IAvenueNotices, IAvenueStaffMessages } from '../../staff/schema.generated';
import { dateTime, plural, when } from '../../staff/format';

const CATS: string[] = ['General', 'Maintenance', 'Schedule', 'Urgent'];
function Editor({ d }: { d?: IAvenueNoticeDrafts }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction();
  const [f, set] = useForm<A.INotice>({ title: (d && d.Title) || '', body: (d && d.Body) || '', category: (d && d.Category) || 'General', pinned: !!(d && d.Pinned), hours: d ? A.draftHours(d) : '24' });
  const why: string = A.noticeProblem(f);
  const save = (pub: boolean): void => { if (why) { return; }
    (pub ? s.ask({ title: 'Publish this notice?', text: `Every member sees it in the portal${f.hours.trim() ? ` for ${plural(Number(f.hours), 'hour')}` : ' until you withdraw it'}.`, yes: 'Publish' }) : Promise.resolve('')).then(n => (n === undefined ? false : run(pub ? 'p' : 'd', () => (pub ? A.publishNotice(s, f, d && d.Id).then(x => s.toast(x || 'Published.', x ? 'warn' : 'ok')) : A.saveNoticeDraft(s, f, d && d.Id)), pub ? undefined : 'Draft saved. Members cannot see it.'))).then(k => { if (k) { go('notices', pub ? 'published' : 'drafts'); } }).catch(() => undefined); };
  const drop = (): void => { s.ask({ title: 'Delete this draft?', yes: 'Delete', bad: true }).then(n => (n === undefined || !d ? false : run('x', () => s.store.recycle('AvenueNoticeDrafts', d.Id), 'Draft deleted.'))).catch(() => undefined); };
  return <Detail title={d ? 'Edit Draft' : 'New Notice'} sub="Members read notices in the portal." acts={<><Btn kind="ink" off={!!why} why={why} busy={busy === 'p'} onClick={() => save(true)}>Publish</Btn><Btn off={!!why} why={why} busy={busy === 'd'} onClick={() => save(false)}>Save as Draft</Btn>{d && <Btn kind="bad" busy={busy === 'x'} onClick={drop}>Delete</Btn>}</>}>
    <Form><Text wide label="Heading" value={f.title} max={255} onChange={set('title')} /><Text label="Text" area={7} value={f.body} onChange={set('body')} /><Select label="Category" value={f.category} onChange={set('category')} options={CATS} /><Text label="Hide after (hours)" hint="Empty keeps it until you withdraw it" type="number" value={f.hours} onChange={set('hours')} /><div className={styles.wide}><Switch label="Keep at the top" value={f.pinned} onChange={set('pinned')} /></div></Form>
  </Detail>;
}
function Published({ n }: { n: IAvenueNotices }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction();
  const act = (edit: boolean): void => { s.ask({ title: edit ? 'Take this notice down to edit it?' : 'Withdraw this notice?', text: edit ? 'Members stop seeing it until you publish it again.' : 'Members can no longer read it. A copy stays on record.', yes: edit ? 'Edit' : 'Withdraw', bad: !edit }).then(x => (x === undefined ? false : run(edit ? 'e' : 'w', () => A.withdrawNotice(s, n, edit).then(id => { if (id) { go('notices', 'drafts', id); } }), edit ? 'Taken down. Change it and publish it again.' : 'Withdrawn.'))).catch(() => undefined); };
  const over: boolean = !!n.ExpiresAt && Date.parse(n.ExpiresAt) < Date.now();
  return <Detail title={n.Title} sub={`Published ${when(n.PublishedAt)}`} word={<Word t={over ? 'mute' : 'ok'}>{over ? 'Hidden' : 'Showing'}</Word>} acts={s.can('PostNotices') && <><Btn busy={busy === 'e'} onClick={() => act(true)}>Edit</Btn><Btn kind="bad" busy={busy === 'w'} onClick={() => act(false)}>Withdraw</Btn></>}>
    <p className={styles.pre}>{n.Body}</p><br /><Facts of={[['Category', n.Category || 'General'], ['Hides', n.ExpiresAt ? dateTime(n.ExpiresAt) : 'When you withdraw it'], ['Kept at the top', n.Pinned ? 'Yes' : 'No']]} /></Detail>;
}
function Draft({ d }: { d: IAvenueNoticeDrafts }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ok: boolean = s.can('PostNotices');
  if (d.State === 'Draft' && ok) { return <Editor d={d} />; }
  const again = (): void => { s.ask({ title: 'Publish this notice again?', text: d.ExpiresAt ? 'Every member sees it for the time it had left when it was withdrawn.' : 'Every member sees it until you withdraw it.', yes: 'Publish' }).then(n => (n === undefined ? false : run('p', () => A.republish(s, d).then(x => { s.toast(x || 'Published.', x ? 'warn' : 'ok'); go('notices', 'published'); })))).catch(() => undefined); };
  if (d.State === 'Draft') { return <Detail title={d.Title} sub={`Saved ${when(d.Modified || d.Created)}`} word={<Word t="warn">Draft</Word>}><p className={styles.pre}>{d.Body}</p></Detail>; }
  return <Detail acts={ok && <Btn kind="ink" busy={busy === 'p'} onClick={again}>Publish Again</Btn>}  title={d.Title} sub={`Withdrawn ${when(d.WithdrawnAt)} by ${d.WithdrawnBy || ''}`} word={<Word>Withdrawn</Word>}><p className={styles.pre}>{d.Body}</p><br /><Facts of={[['Published', dateTime(d.PublishedAt)], ['Category', d.Category]]} /><p className={styles.mute}>Withdrawn notices are kept as a record.</p></Detail>;
}
function Mail({ m }: { m?: IAvenueStaffMessages }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const all = useList('AvenueMembers').rows; const active = all.filter(x => x.Status === 'Active'); const biz: string[] = active.reduce<string[]>((a, x) => (x.BusinessName && a.indexOf(x.BusinessName) < 0 ? a.concat(x.BusinessName) : a), []).sort();
  const [f, set] = useForm<A.IMail>({ audience: (m && m.Audience) || A.AUDIENCES[0], business: (m && m.TargetBusiness) || '', memberId: (m && m.TargetMemberId) || '', heading: (m && (m.Heading || m.Title)) || '', message: (m && m.Message) || '' });
  const fac = useFacility(); const why: string = A.mailProblem(f, all); const to = A.mailTo(f, all); const thin: string = !f.heading.trim() || !f.message.trim() ? 'Enter a heading and the message.' : '';
  const save = (send: boolean): void => { (send ? s.ask({ title: `Send to ${plural(to.length, 'member')}?`, text: `${to.length === 1 ? to[0].MemberId : f.audience}\nAn e-mail cannot be taken back.`, yes: 'Send' }) : Promise.resolve('')).then(n => (n === undefined ? false : run(send ? 's' : 'd', () => A.saveMail(s, f, send, m && m.Id), send ? 'Sending. The result appears in the list.' : 'Draft saved.'))).then(k => { if (k && !m) { go('notices', 'emails'); } }).catch(() => undefined); };
  const drop = (): void => { s.ask({ title: 'Delete this draft?', yes: 'Delete', bad: true }).then(n => (n === undefined || !m ? false : run('x', () => s.store.recycle('AvenueStaffMessages', m.Id), 'Draft deleted.'))).catch(() => undefined); };
  return <Detail title={m ? 'Edit E-mail' : 'New E-mail'} sub="No payment, compliance or health details in an e-mail." alert={fac && fac.MemberEmailsOn === false && <p><b>Member e-mails is off in Setup.</b> Nothing reaches a member until it is on.</p>} acts={<><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={() => save(true)}>Send</Btn><Btn off={!!thin} why={thin} busy={busy === 'd'} onClick={() => save(false)}>Save Draft</Btn>{m && <Btn kind="bad" busy={busy === 'x'} onClick={drop}>Delete</Btn>}</>}>
    <Form><Select label="Send to" hint={plural(to.length, 'active member')} value={f.audience} onChange={set('audience')} options={A.AUDIENCES} />
      {f.audience === A.AUDIENCES[1] && <Select label="Business" value={f.business} onChange={set('business')} options={biz} />}{f.audience === A.AUDIENCES[2] && <Select label="Member" value={f.memberId} onChange={set('memberId')} options={active.map(x => [x.MemberId || '', `${x.BusinessName || ''} (${x.MemberId})`])} />}
      <Text wide label="Heading" max={120} value={f.heading} onChange={set('heading')} /><Text label="Message" area={8} max={4000} value={f.message} onChange={set('message')} /></Form></Detail>;
}
function Sent({ m }: { m: IAvenueStaffMessages }): JSX.Element {
  const s = useStaff(); if (m.State === 'Draft' && s.can('PostNotices')) { return <Mail m={m} />; }
  return <Detail title={m.Heading || m.Title} sub={m.Audience} word={<Word t={m.State === 'Failed' ? 'bad' : m.State === 'Sent' ? 'ok' : 'warn'}>{m.State === 'Send' ? 'Sending' : m.State}</Word>}><p className={styles.pre}>{m.Message}</p><br /><Facts of={[['Result', m.Outcome], ['Sent', dateTime(m.SentAt)], ['Members', m.RecipientCount], ['Business', m.TargetBusiness], ['Member', m.TargetMemberId]]} /></Detail>;
}
export function Notices(): JSX.Element {
  const route = useRoute(); const { can } = useStaff(); const name = useMemberName(); const no = useList('AvenueNotices'); const dr = useList('AvenueNoticeDrafts'); const ma = useList('AvenueStaffMessages');
  const T: string[] = ['published', 'drafts', 'emails']; const tab: string = T.indexOf(route[1]) >= 0 ? route[1] : T[0]; const base: string[] = ['notices', tab]; const ok: boolean = can('PostNotices');
  const pub = no.rows.filter(n => n.Active).sort((a, b) => Number(!!b.Pinned) - Number(!!a.Pinned) || Date.parse(b.PublishedAt || '') - Date.parse(a.PublishedAt || '')); const drafts = dr.rows.slice().sort((a, b) => Number(b.State === 'Draft') - Number(a.State === 'Draft') || b.Id - a.Id);
  return <Page title="Notices" base="notices" tab={tab} tabs={[{ id: 'published', label: 'Published' }, { id: 'drafts', label: 'Drafts and Withdrawn', n: drafts.filter(d => d.State === 'Draft').length }, { id: 'emails', label: 'E-mail' }]} actions={ok && <Go to={['notices', tab === 'emails' ? 'emails' : 'published', 'new']} className={cx(styles.btn, styles.ink)}>{tab === 'emails' ? 'New E-mail' : 'New Notice'}</Go>}>
    {tab === 'published' ? <Split key="p" state={no} rows={pub} id={n => String(n.Id)} base={base} open={route[2]} back="Published" empty="No notices are published." create={ok && <Editor />} row={n => ({ title: n.Title, sub: when(n.PublishedAt), side: <>{n.Category && n.Category !== 'General' && <Word t={n.Category === 'Urgent' ? 'bad' : 'mute'}>{n.Category}</Word>}{n.Pinned && <Word>At the top</Word>}</> })} detail={n => <Published n={n} />} />
      : tab === 'drafts' ? <Split key="d" state={dr} rows={drafts} id={d => String(d.Id)} base={base} open={route[2]} back="Drafts and Withdrawn" empty="No drafts." row={d => ({ title: d.Title, sub: when(d.WithdrawnAt || d.Modified || d.Created), side: <Word t={d.State === 'Draft' ? 'warn' : 'mute'}>{d.State}</Word> })} detail={d => <Draft d={d} />} />
        : <Split key="e" state={ma} rows={ma.rows.slice().sort((a, b) => b.Id - a.Id)} id={m => String(m.Id)} base={base} open={route[2]} back="E-mail" empty="No e-mails yet." create={ok && <Mail />} row={m => ({ title: m.Heading || m.Title, sub: <>{m.TargetMemberId ? name(m.TargetMemberId) : m.TargetBusiness || m.Audience}<br />{when(m.SentAt || m.Created)}</>, side: <Word t={m.State === 'Failed' ? 'bad' : m.State === 'Sent' ? 'ok' : 'warn'}>{m.State === 'Send' ? 'Sending' : m.State}</Word> })} detail={m => <Sent m={m} />} />}
  </Page>;
}
