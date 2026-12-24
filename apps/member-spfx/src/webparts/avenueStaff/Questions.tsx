// Set-up, Checklist Questions: every checklist as it is asked, section by section. Add, edit, move, turn off and delete from the list.
import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useList, useStaff } from './context';
import { Btn, Detail, Drawer, Empty, Form, Icon, IconBtn, Panel, Ready, Seg, Select, Switch, Text, Word, cx, useForm } from './ui';
import * as A from '../../staff/actions';
import type { IAvenueChecklistQuestions, IAvenueStaffChecklistItems } from '../../staff/schema.generated';
import { FALLBACK_QUESTIONS, FALLBACK_REMINDERS, SEC_QUESTIONS, SEC_REMINDERS, SEC_SIGN, checkInSet } from '../../avenue/checklistFlow';

const KINDS: [string, string][] = [['Entry', 'Check-In'], ['Exit', 'Check-Out'], ['KOS', 'KOS Daily'], ['FoodCompliance', 'Food Compliance']];
const isStaff = (kind: string): boolean => kind === 'KOS' || kind === 'FoodCompliance';
/** The answers staff can choose. The stored value holds the type and, after "+", the reading's unit. */
const MEMBER_TYPES: [string, string][] = [['yn', 'Yes / No'], ['pf', 'Pass / Fail / N/A'], ['tf+°F', 'Temperature (°F)'], ['ack', 'Acknowledge']];
const STAFF_TYPES: [string, string][] = [['YesNo', 'Yes / No / N/A'], ['PassFail', 'Pass / Fail / N/A'], ['Temp', 'Temperature (°F)'], ['CNC', 'Compliant / Not Compliant / Corrected'], ['Text', 'Written answer']];
const typesFor = (kind: string, now?: string): [string, string][] => { const all = isStaff(kind) ? STAFF_TYPES : MEMBER_TYPES; if (!now || all.some(t => t[0] === now)) { return all; } const [t, u] = now.split('+'); return all.concat([[now, `${t === 'pf' ? 'Pass / Fail / N/A' : t === 'yn' ? 'Yes / No' : 'Pass / Fail'}${u ? ` with a reading (${u})` : ''}`]]); };

interface IQ { Id: number; SortOrder: number; on: boolean; text: string; part: string; section: string; type: string; critical: boolean; covers: string; m?: IAvenueChecklistQuestions }
const fromMember = (q: IAvenueChecklistQuestions): IQ => { const p = A.parseQuestion(q); return { Id: q.Id, SortOrder: q.SortOrder || 0, on: !!q.Active, text: p.text, part: p.part, section: p.section, type: p.type + (p.unit ? `+${p.unit}` : ''), critical: p.critical, covers: p.covers, m: q }; };
const fromStaff = (q: IAvenueStaffChecklistItems): IQ => ({ Id: q.Id, SortOrder: q.SortOrder || 0, on: !!q.Active, text: q.Prompt || '', part: '', section: q.Section || '', type: q.Response || 'YesNo', critical: !!q.Critical, covers: '' });
/** The document's capitals, written so they can be read: "1B DRESS CODE & PERSONAL READINESS" is "1B Dress Code & Personal Readiness". */
export const readable = (sec: string): string => (sec !== sec.toUpperCase() ? sec : sec.replace(/[A-Z][A-Z']+/g, w => (/^(HACCP|KOS)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())));

interface IForm { text: string; section: string; name: string; type: string; critical: boolean }
const NEW: string = '+';
/** Saves one question: a new one goes to the end of its section, and so does one that changed section. */
async function save(s: ReturnType<typeof useStaff>, kind: string, all: IQ[], f: IForm, q?: IQ): Promise<void> {
  const section: string = f.section === NEW ? f.name.trim() : f.section; const mates: IQ[] = all.filter(x => x.section === section && (!q || x.Id !== q.Id)); const last: IQ | undefined = mates[mates.length - 1] || all[all.length - 1];
  const next: IQ | undefined = last && all[all.indexOf(last) + 1]; const end: number = last ? last.SortOrder : 0;
  const order: number = q && q.section === section ? q.SortOrder : A.slotBetween(end, next ? next.SortOrder : end + 20) || end + 1;
  if (isStaff(kind)) { const v = { Prompt: f.text.trim(), Section: section, Response: f.type, Critical: f.critical, SortOrder: order }; await (q ? s.store.update('AvenueStaffChecklistItems', q.Id, v) : A.addStaffItem(s, { ...v, ChecklistKey: kind })); return; }
  const [type, unit] = f.type.split('+');
  await A.saveQuestion(s, { kind, order: String(order), part: (mates[0] || q || last || { part: '' }).part || 'PART 1', section, type: type as A.IQuestion['type'], unit: unit || '', covers: q ? q.covers : '', critical: f.critical, text: f.text }, q && q.m);
}
const problem = (f: IForm, all: IQ[]): string => (!f.text.trim() ? 'Write the question.' : !f.section ? 'Choose a section.' : f.section !== NEW ? '' : !f.name.trim() ? 'Name the new section.' : f.name.indexOf('|') >= 0 || f.name.trim().length > 80 ? 'The section name is up to 80 characters, without |.' : all.some(x => x.section.toLowerCase() === f.name.trim().toLowerCase()) ? 'This section is already in the list.' : '');
const Inputs = ({ kind, f, set, secs, now }: { kind: string; f: IForm; set: <K extends keyof IForm>(k: K) => (v: IForm[K]) => void; secs: string[]; now?: string }): JSX.Element => <>
  <Text label="Question" area={3} value={f.text} onChange={set('text')} />
  <Select label="Section" value={f.section} onChange={set('section')} options={secs.map(x => [x, readable(x)] as [string, string]).concat([[NEW, 'New section']])} />
  {f.section === NEW && <Text label="New section name" value={f.name} onChange={set('name')} max={80} />}
  <Select label="Answer" value={f.type} onChange={set('type')} options={typesFor(kind, now)} />
  <div className={styles.wide}><Switch label="Critical" hint="A No or Fail needs a follow-up." value={f.critical} onChange={set('critical')} /></div></>;

function Add({ kind, all, secs }: { kind: string; all: IQ[]; secs: string[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [f, set, all_] = useForm<IForm>({ text: '', section: '', name: '', type: typesFor(kind)[0][0], critical: false }); const why: string = problem(f, all);
  const add = (): void => { if (!why) { run('a', () => save(s, kind, all, f), 'Question added.').then(ok => { if (ok) { all_({ ...f, text: '', critical: false, section: f.section === NEW ? f.name.trim() : f.section, name: '' }); } }).catch(() => undefined); } };
  return <div className={styles.quick}><Panel title="Add a Question"><Form onSubmit={add}><Inputs kind={kind} f={f} set={set} secs={secs} /><Btn submit kind="ink" off={!!why} why={why} busy={busy === 'a'}>Add</Btn></Form></Panel></div>;
}
function Edit({ q, kind, all, secs, del, busyDel }: { q: IQ; kind: string; all: IQ[]; secs: string[]; del(): void; busyDel: boolean }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const init: IForm = { text: q.text, section: q.section, name: '', type: q.type, critical: q.critical }; const [f, set] = useForm<IForm>(init);
  const why: string = problem(f, all) || (JSON.stringify(f) === JSON.stringify(init) ? 'Nothing has changed.' : ''); const put = (): void => { if (!why) { run('s', () => save(s, kind, all, f, q), 'Saved.').then(ok => { if (ok) { go('setup', 'questions', kind); } }).catch(() => undefined); } };
  return <Detail title="Edit Question" sub={readable(q.section)} word={<Word t={q.on ? 'ok' : 'mute'}>{q.on ? 'On' : 'Off'}</Word>} acts={<><Btn kind="bad" busy={busyDel} onClick={del}>Delete</Btn><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={put}>Save</Btn></>}><Form onSubmit={put}><Inputs kind={kind} f={f} set={set} secs={secs} now={q.type} /></Form></Detail>;
}

export function Questions({ kind: k, open }: { kind?: string; open?: string }): JSX.Element {
  const kind: string = KINDS.some(x => x[0] === k) ? k as string : 'Entry';
  return <><Seg label="Checklist" options={KINDS} value={kind} onChange={v => go('setup', 'questions', v)} /><Checklist key={kind} kind={kind} open={open} /></>;
}
function Checklist({ kind, open }: { kind: string; open?: string }): JSX.Element {
  const s = useStaff(); const list: 'AvenueStaffChecklistItems' | 'AvenueChecklistQuestions' = isStaff(kind) ? 'AvenueStaffChecklistItems' : 'AvenueChecklistQuestions'; const mem = useList('AvenueChecklistQuestions'); const own = useList('AvenueStaffChecklistItems'); const st = isStaff(kind) ? own : mem;
  const { busy, run } = useAction(); const [q, setQ] = React.useState<string>(''); const [show, setShow] = React.useState<string>('on'); const ok: boolean = s.can('ManageDocuments');
  const every: IQ[] = (isStaff(kind) ? own.rows.filter(x => x.ChecklistKey === kind).map(fromStaff) : mem.rows.filter(x => x.Kind === kind).map(fromMember)).sort((a, b) => a.SortOrder - b.SortOrder || a.Id - b.Id);
  const live: IQ[] = every.filter(x => x.on); const secs: string[] = live.map(x => x.section).filter((x, i, a) => x && a.indexOf(x) === i);
  // Check-In asks some rows inside its Reminders and leaves the document's other items out: say so on the row.
  const set = kind === 'Entry' ? checkInSet(live.map(x => ({ id: x.Id, kind: 'Entry' as const, order: x.SortOrder, text: (x.m && x.m.Question) || '' }))) : undefined; const own3: string[] = [SEC_QUESTIONS, SEC_REMINDERS, SEC_SIGN].map(x => x.toLowerCase());
  const note = (x: IQ): string => (!set || !x.on || own3.indexOf(x.section.toLowerCase()) >= 0 ? '' : set.covered.some(c => c.id === x.Id) ? 'Asked in Reminders' : set.sent.some(c => c.id === x.Id) ? '' : 'Not asked at Check-In. Mark it Critical to ask it.');
  const std = (kind === 'Entry' ? [[SEC_REMINDERS, FALLBACK_REMINDERS], [SEC_QUESTIONS, FALLBACK_QUESTIONS]] as [string, typeof FALLBACK_REMINDERS][] : []).filter(([n]) => !live.some(x => x.section.toLowerCase() === n.toLowerCase()));
  const hit = (t: string): boolean => t.toLowerCase().indexOf(q.trim().toLowerCase()) >= 0; const rows: IQ[] = every.filter(x => x.on === (show === 'on') && hit(`${x.text} ${x.section}`)); const groups: string[] = rows.map(x => x.section).filter((x, i, a) => a.indexOf(x) === i);
  const cur: IQ | undefined = every.filter(x => String(x.Id) === open)[0]; const base: string[] = ['setup', 'questions', kind];
  const turn = (x: IQ, on: boolean): void => { if (!busy) { run(`t${x.Id}`, () => s.store.update(list, x.Id, { Active: on }), on ? 'The question is on.' : 'The question is off. Find it under Off.').catch(() => undefined); } };
  const del = (x: IQ): void => { s.ask({ title: 'Delete this question?', text: `${x.text}\nIt goes to the site recycle bin. To hide it for a while, turn it off instead.`, yes: 'Delete', bad: true }).then(y => (y === undefined ? undefined : run(`d${x.Id}`, () => s.store.recycle(list, x.Id), 'Question deleted.').then(done => { if (done && open) { go(...base); } }))).catch(() => undefined); };
  const move = (x: IQ, past: IQ, up: boolean): void => { if (!busy) { run(`m${x.Id}`, () => A.moveRow(s, list, every, x.Id, past.Id, up), 'Order changed.').catch(() => undefined); } };
  /** The client's standard wording becomes rows of the list. Off first, on together, so members never see half of them. */
  const own_ = (name: string, of: typeof FALLBACK_REMINDERS): void => { run(`s${name}`, async () => { const ids: number[] = []; for (const x of of) { ids.push(await s.store.add('AvenueChecklistQuestions', { Title: A.parseQuestion({ Question: x.text } as IAvenueChecklistQuestions).text.slice(0, 255), Kind: 'Entry', Question: x.text, SortOrder: x.order, QuestionKey: `ce-${Date.now().toString(36)}-${ids.length}`, Active: false })); } for (const id of ids) { await s.store.update('AvenueChecklistQuestions', id, { Active: true }); } }, `${name} can be edited now.`).catch(() => undefined); };
  const label = (t: string): string => (typesFor(kind, t).filter(x => x[0] === t)[0] || ['', t])[1];
  return <div className={ok ? styles.eq : undefined}>
    {ok && <Add kind={kind} all={every} secs={secs} />}
    <Panel title={KINDS.filter(x => x[0] === kind)[0][1]} actions={<Word>{`${live.length} on, ${every.length - live.length} off`}</Word>} className={styles.qs}>
      <div className={styles.tools}><Seg label="Show" options={[['on', 'On'], ['off', 'Off']]} value={show} onChange={setShow} /><label className={styles.find}><Icon n="find" /><input type="search" aria-label="Search questions" placeholder="Search questions" value={q} onChange={e => setQ(e.target.value)} /></label></div>
      <Ready of={st}>{() => <>
        {show === 'on' && std.map(([name, of]) => { const xs = of.map(x => A.parseQuestion({ Question: x.text } as IAvenueChecklistQuestions)).filter(x => hit(`${x.text} ${name}`)); return !!xs.length && <section key={name}><div className={styles.hd}><h3>{name}</h3>{ok && <Btn label={`Edit ${name}`} busy={busy === `s${name}`} onClick={() => own_(name, of)}>Edit</Btn>}</div><ul className={styles.rows}>{xs.map((x, i) => <li key={x.text}><span className={styles.no}>{i + 1}</span><span className={styles.tx}><b>{x.text}</b><span>{label(x.type)}</span></span></li>)}</ul></section>; })}
        {rows.length ? groups.map(g => <section key={g}><h3>{g ? readable(g) : 'Other'}</h3><ul className={styles.rows}>{rows.filter(x => x.section === g).map((x, i, a) => <li key={x.Id} className={cx(!x.on && styles.off)}>
          <span className={styles.no}>{i + 1}</span><span className={styles.tx}><b>{x.text}</b><span>{label(x.type)}{x.critical && <> <Word t="warn">Critical</Word></>}{note(x) && <> {note(x)}</>}</span></span>
          {ok && <span className={styles.unitActs}><Switch label={x.on ? 'On' : 'Off'} value={x.on} off={busy === `t${x.Id}`} onChange={v => turn(x, v)} name={`${x.text} on or off`} />{x.on && !q.trim() && <><IconBtn n="up" label={`Move up: ${x.text}`} off={!i || !!busy} onClick={() => move(x, a[i - 1], true)} /><IconBtn n="down" label={`Move down: ${x.text}`} off={i === a.length - 1 || !!busy} onClick={() => move(x, a[i + 1], false)} /></>}<Btn label={`Edit ${x.text}`} onClick={() => go(...base, x.Id)}>Edit</Btn><Btn kind="bad" label={`Delete ${x.text}`} busy={busy === `d${x.Id}`} onClick={() => del(x)}>Delete</Btn></span>}
        </li>)}</ul></section>) : <Empty>{q.trim() ? `Nothing matches “${q.trim()}”.` : show === 'on' ? 'No questions yet.' : 'No question is off.'}</Empty>}</>}</Ready>
    </Panel>
    <Drawer open={!!cur && ok} id={cur ? String(cur.Id) : ''} base={base} back="Questions">{cur && <Edit q={cur} kind={kind} all={every} secs={secs} del={() => del(cur)} busyDel={busy === `d${cur.Id}`} />}</Drawer>
  </div>;
}
