// Any list, row by row: forms are built from the schema.
import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useList, useStaff } from './context';
import { Btn, Detail, Form, Go, Sec, Select, Split, Switch, Text, Word } from './ui';
import { OpenFile } from './docs';
import { type AnyRow, EDITABLE, LIBRARIES, type RecordForm, canDelete, fieldsOf, formOf, isTest, keyOf, metaOf, nameOf, problemsOf, valuesOf } from '../../staff/records';
import type { ListName } from '../../staff/schema.generated';
import type { IFieldMeta, IListMeta } from '../../staff/types';
import { dateTime } from '../../staff/format';

/** The inputs of some columns of a list, for the record editor and the short set-up forms. */
export function Fields({ list, names, form, set, errors, off }: { list: ListName; names?: string[]; form: RecordForm; set(k: string, v: string | boolean): void; errors?: Record<string, string>; off?: boolean }): JSX.Element {
  const s = useStaff(); const all: IFieldMeta[] = fieldsOf(list); const of: IFieldMeta[] = names ? names.map(n => all.filter(f => f.name === n)[0]).filter(f => f) : all;
  return <>{of.map(f => { const v = form[f.name]; const label: string = f.required ? `${f.label} *` : f.label; const p = { label, error: errors && errors[f.name], hint: f.kind === 'datetime' ? 'Eastern Time' : f.kind === 'bool' ? undefined : f.help, off };
    return f.kind === 'bool' ? <div key={f.name} className={styles.wide}><Switch label={f.label} hint={f.help} value={!!v} off={off} onChange={x => set(f.name, x)} /></div>
      : f.kind === 'choice' ? <Select key={f.name} {...p} value={String(v)} onChange={x => set(f.name, x)} empty="Not set" options={(f.choices || []).filter(c => c !== 'OwnerOverride' || s.owner || v === c).concat(v && (f.choices || []).indexOf(String(v)) < 0 ? [String(v)] : [])} />
        : <Text key={f.name} {...p} value={String(v)} onChange={x => set(f.name, x)} area={f.kind === 'note' ? 4 : undefined} type={f.kind === 'date' ? 'date' : f.kind === 'datetime' ? 'datetime-local' : undefined} />; })}</>;
}
export function useRecord(list: ListName, row: AnyRow | undefined, rows: AnyRow[], start?: RecordForm): { form: RecordForm; set(k: string, v: string | boolean): void; errors: Record<string, string>; dirty: boolean; save(extra?: Record<string, unknown>): Promise<number> } {
  const { store } = useStaff(); const [form, setForm] = React.useState<RecordForm>(() => ({ ...formOf(list, row), ...start })); const errors: Record<string, string> = problemsOf(list, form, rows, row && row.Id); const vals: Record<string, unknown> = valuesOf(list, form, row);
  return { form, errors, dirty: Object.keys(vals).length > 0, set: (k, v) => setForm(x => ({ ...x, [k]: v })),
    save: async extra => { const bad: string = Object.keys(errors).map(k => errors[k])[0]; if (bad) { throw new Error(bad); } const f = { ...vals, ...extra } as never; if (row) { await store.update(list, row.Id, f); return row.Id; } return store.add(list, f); } };
}
/** Deactivate, restore and delete, each asked once, and twice (typing the key) on the critical lists. */
export function RowActs({ list, row, back }: { list: ListName; row: AnyRow; back: (string | number)[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const m: IListMeta = metaOf(list); const key: string = keyOf(list, row); const has: boolean = m.fields.some(f => f.name === 'Active');
  const act = async (del: boolean): Promise<void> => {
    const verb: string = del ? 'Delete' : 'Deactivate';
    if (await s.ask({ title: `${verb} this row?`, text: `${nameOf(list, row)}${m.critical ? '\nThis is critical data: you will be asked once more.' : ''}`, yes: m.critical ? 'Continue' : verb, bad: true }) === undefined) { return; }
    if (m.critical && await s.ask({ title: 'Are you sure?', text: `It affects ${m.impact || 'this record'}.`, yes: verb, bad: true, type: key || verb.toUpperCase() }) === undefined) { return; }
    if (await run('x', async () => { if (del && !canDelete(list, row)) { throw new Error('Only gaptest- or demo- rows can be deleted from this list.'); } await (del ? s.store.recycle(list, row.Id) : s.store.update(list, row.Id, { Active: false } as never)); }, del ? 'Deleted. It is in the site recycle bin.' : 'Deactivated. You can restore it.') && del) { go(...back); }
  };
  return <>{has && (row.Active ? <Btn kind="bad" busy={busy === 'x'} onClick={() => { act(false).catch(() => undefined); }}>Deactivate</Btn> : <Btn busy={busy === 'x'} onClick={() => { run('x', () => s.store.update(list, row.Id, { Active: true } as never), 'Restored.').catch(() => undefined); }}>Restore</Btn>)}
    {canDelete(list, row) && <Btn kind="bad" busy={busy === 'x'} onClick={() => { act(true).catch(() => undefined); }}>{m.critical ? 'Delete Test Row' : 'Delete'}</Btn>}</>;
}
function Editor({ list, row, rows, base }: { list: ListName; row?: AnyRow; rows: AnyRow[]; base: string[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const m: IListMeta = metaOf(list); const ok: boolean = s.can(m.cap || 'owner'); const r = useRecord(list, row, rows); const [tried, setTried] = React.useState<boolean>(false);
  const used: string[] = (m.sections || []).reduce<string[]>((a, x) => a.concat(x.fields), []); const rest: string[] = fieldsOf(list).map(f => f.name).filter(n => used.indexOf(n) < 0); const bad: number = Object.keys(r.errors).length;
  const save = (): void => { setTried(true); if (bad) { s.toast('Fix the fields marked in red.', 'warn'); return; } run('s', () => r.save().then(id => { setTried(false); if (!row) { go(...base, id); } }), 'Saved.').catch(() => undefined); };
  const part = (names: string[]): JSX.Element => <Form onSubmit={save}><Fields list={list} names={names} form={r.form} set={r.set} errors={tried ? r.errors : undefined} off={!ok} /></Form>;
  return <Detail title={row ? nameOf(list, row) : `New: ${m.label}`} sub={row && <>{keyOf(list, row) !== nameOf(list, row) && <>{keyOf(list, row)}<br /></>}{`Changed ${dateTime(row.Modified || row.Created)}`}</>} word={row && isTest(list, row) ? <Word>Test row</Word> : undefined}
    acts={<>{ok && <Btn kind="ink" off={!r.dirty} why="Nothing has changed." busy={busy === 's'} onClick={save}>Save Changes</Btn>}{row && LIBRARIES.indexOf(list) >= 0 && <OpenFile list={list} match={x => x.Id === row.Id} />}{row && ok && <RowActs list={list} row={row} back={base} />}</>}>
    {!ok && <p className={styles.mute}>You can read this. Your account cannot change it.</p>}
    {(m.sections || []).map(x => <Sec key={x.title} title={x.title}><p className={styles.mute}>{x.hint}</p><br />{part(x.fields)}</Sec>)}
    {!!rest.length && (used.length ? <Sec title="Other Details">{part(rest)}</Sec> : part(rest))}
  </Detail>;
}
export function Records({ list, open }: { list: ListName; open?: string }): JSX.Element {
  const s = useStaff(); const st = useList(list); const rows = st.rows as unknown as AnyRow[]; const m: IListMeta = metaOf(list); const base: string[] = ['setup', 'records', list];
  const add: boolean = s.can(m.cap || 'owner') && LIBRARIES.indexOf(list) < 0 && list !== 'AvenueFacilities';
  return <Split state={st} rows={rows} id={r => String(r.Id)} base={base} open={open} back={m.label || ''} find={r => `${nameOf(list, r)} ${keyOf(list, r)} ${String(r.Title || '')} ${String(r.MemberId || '')}`} findLabel={`Search ${(m.label || '').toLowerCase()}`} empty="No rows yet."
    tools={add && <Go to={[...base, 'new']} className={`${styles.btn} ${styles.line}`}>New</Go>} create={add && <Editor list={list} rows={rows} base={base} />}
    row={r => ({ title: nameOf(list, r), sub: keyOf(list, r) !== nameOf(list, r) ? keyOf(list, r) : String(r.MemberId || r.Status || ''), side: m.fields.some(f => f.name === 'Active') ? <Word t={r.Active ? 'ok' : 'mute'}>{r.Active ? 'Active' : 'Inactive'}</Word> : r.Status ? <Word>{String(r.Status)}</Word> : undefined })}
    detail={r => <Editor list={list} row={r} rows={rows} base={base} />} />;
}
export function RecordLists(): JSX.Element {
  const groups: string[] = EDITABLE.map(l => metaOf(l).group || '').filter((g, i, a) => a.indexOf(g) === i);
  return <>{groups.map(g => <Sec key={g} title={g}><ul className={styles.links}>{EDITABLE.filter(l => metaOf(l).group === g).map(l => <li key={l}><Go to={['setup', 'records', l]}>{metaOf(l).label}</Go></li>)}</ul></Sec>)}</>;
}
