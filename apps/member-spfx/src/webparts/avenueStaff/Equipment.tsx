// Set-up, Equipment: add on one line, switch on or off, edit and delete, all from the list.
import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useAction, useList, useStaff } from './context';
import { Btn, Detail, Drawer, Empty, Form, Icon, Panel, Ready, Sec, Select, Switch, Text, Word } from './ui';
import { Fields, useRecord } from './Records';
import type { AnyRow } from '../../staff/records';
import { SCHEMA, type IAvenueEquipment } from '../../staff/schema.generated';
import { plural } from '../../staff/format';

const CATEGORIES: string[] = SCHEMA.AvenueEquipment.fields.filter(f => f.name === 'Category')[0].choices || [];
const kindOf = (category: unknown): string => (category === 'Prep table' ? 'Prep table' : 'Equipment');
/** A new unit's ID: the name in plain letters, with a number when it is taken. */
export function unitId(name: string, all: { EquipmentId?: string | null }[]): string {
  const root: string = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unit'; let id: string = root;
  for (let n: number = 2; all.some(x => x.EquipmentId === id); n++) { id = `${root}-${n}`; }
  return id;
}
const PHOTO: RegExp = /\.(jpe?g|png|webp)$/i;
export const photoProblem = (f: { name: string; size: number }): string => (!PHOTO.test(f.name) ? 'Choose a JPEG, PNG or WebP photo.' : !f.size || f.size > 10485760 ? 'The photo must be smaller than 10 MB.' : '');

function Add({ all }: { all: IAvenueEquipment[] }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [n, setN] = React.useState<string>(''); const [c, setC] = React.useState<string>(''); const box = React.useRef<HTMLDivElement>(null);
  const name: string = n.trim(); const twin: boolean = !!name && all.some(x => (x.Title || '').trim().toLowerCase() === name.toLowerCase()); const why: string = !name ? 'Enter the name.' : twin ? 'This name is already in the list.' : !c ? 'Choose a category.' : '';
  const add = (): void => { if (why) { return; }
    run('a', () => s.store.add('AvenueEquipment', { Title: name.slice(0, 255), EquipmentId: unitId(name, all), Kind: kindOf(c), Category: c, SortOrder: all.reduce((m, x) => Math.max(m, x.SortOrder || 0), 0) + 10, BookableByMembers: true, Active: true }), `${name} added. Members can reserve it now.`)
      .then(ok => { if (ok) { setN(''); const el = box.current && box.current.querySelector('input'); if (el) { el.focus(); } } }).catch(() => undefined); };
  return <div ref={box} className={styles.quick}><Panel title="Add Equipment"><Form onSubmit={add}><Text label="Name" value={n} onChange={setN} max={255} error={twin ? why : undefined} /><Select label="Category" value={c} onChange={setC} options={CATEGORIES} /><Btn submit kind="ink" off={!!why} why={why} busy={busy === 'a'}>Add</Btn></Form></Panel></div>;
}
/** Deletes a unit no reservation uses. One that is in a reservation can only be turned off: its reservations need its name. */
function useDelete(): { busy: string; del(u: IAvenueEquipment): void } {
  const s = useStaff(); const { busy, run } = useAction();
  const del = async (u: IAvenueEquipment): Promise<void> => {
    let used: number = 0; const key: string = `d${u.Id}`; const has = (r: { EquipmentIds?: string | null }): boolean => (r.EquipmentIds || '').split(';').map(x => x.trim()).indexOf(u.EquipmentId || '') >= 0;
    if (!await run(key, async () => { const [b, q] = await Promise.all([s.store.fresh('AvenueBookings'), s.store.fresh('AvenueBookingRequests')]); used = b.filter(has).length || q.filter(has).length; })) { return; }
    if (used && !u.Active) { await s.ask({ title: `${u.Title} cannot be deleted`, text: `It is in ${plural(used, 'reservation')}. It is already off, so members do not see it.`, yes: 'OK' }); return; }
    if (await s.ask(used ? { title: `Turn off ${u.Title}?`, text: `It is in ${plural(used, 'reservation')}, so it cannot be deleted. Turned off, members no longer see it and its reservations stay.`, yes: 'Turn Off', bad: true } : { title: `Delete ${u.Title}?`, text: 'Members will no longer see it. It goes to the site recycle bin.', yes: 'Delete', bad: true }) === undefined) { return; }
    if (await run(key, () => (used ? s.store.update('AvenueEquipment', u.Id, { Active: false }) : s.store.recycle('AvenueEquipment', u.Id)), used ? `${u.Title} is off.` : `${u.Title} deleted.`)) { go('setup', 'equipment'); }
  };
  return { busy: busy || '', del: u => { del(u).catch(() => undefined); } };
}
function Photo({ u, url, set, off }: { u: IAvenueEquipment; url: string; set(v: string): void; off: boolean }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const pick = React.useRef<HTMLInputElement>(null);
  const put = (v: string, said: string, first?: () => Promise<string>): void => { run('p', async () => { const to: string = first ? await first() : v; await s.store.update('AvenueEquipment', u.Id, { PhotoUrl: to }); set(to); }, said).catch(() => undefined); };
  const chosen = (f?: File): void => { if (!f) { return; } const bad: string = photoProblem(f); if (bad) { s.toast(bad, 'warn'); return; }
    put('', 'Photo saved.', async () => { const name: string = `photo-${Date.now()}${(PHOTO.exec(f.name) as RegExpExecArray)[0].toLowerCase()}`; await s.store.attach('AvenueEquipment', u.Id, new File([f], name, { type: f.type })); const at = (await s.store.attachments('AvenueEquipment', u.Id)).filter(x => x.name === name)[0]; if (!at) { throw new Error('SharePoint did not keep the photo. Try again.'); } return `${window.location.origin}${encodeURI(at.url)}`; }); };
  return <Sec title="Photo"><div className={styles.photo}>{url ? <img src={url} alt={u.Title || ''} width={160} height={120} /> : <p className={styles.mute}>No photo of its own. Members see the standard picture for its category.</p>}
    {!off && <div className={styles.acts}><input ref={pick} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Photo file" onChange={e => { chosen((e.target.files || [])[0]); e.target.value = ''; }} /><Btn busy={busy === 'p'} onClick={() => { if (pick.current) { pick.current.click(); } }}>{url ? 'Change Photo' : 'Add Photo'}</Btn>{url && <Btn kind="text" off={busy === 'p'} onClick={() => put('', 'Photo removed.')}>Remove Photo</Btn>}</div>}</div></Sec>;
}
function Unit({ u }: { u: IAvenueEquipment }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const d = useDelete(); const r = useRecord('AvenueEquipment', u as unknown as AnyRow, []); const ok: boolean = s.can('ManageEquipment');
  const why: string = !String(r.form.Title).trim() ? 'Enter the name.' : r.errors.SortOrder || (!r.dirty ? 'Nothing has changed.' : '');
  const save = (): void => { if (!why && ok) { run('s', () => r.save({ Kind: kindOf(r.form.Category) }), 'Saved.').then(done => { if (done) { go('setup', 'equipment'); } }).catch(() => undefined); } };
  const part = (names: string[]): JSX.Element => <Form onSubmit={save}><Fields list="AvenueEquipment" names={names} form={r.form} set={r.set} errors={r.errors} off={!ok} /></Form>;
  return <Detail title={u.Title} word={<Word t={u.Active ? 'ok' : 'mute'}>{u.Active ? 'On' : 'Off'}</Word>} acts={ok && <><Btn kind="bad" busy={d.busy === `d${u.Id}`} onClick={() => d.del(u)}>Delete</Btn><Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>Save</Btn></>}>
    {part(['Title', 'Category', 'Description'])}
    <Photo u={u} url={String(r.form.PhotoUrl || '')} set={v => r.set('PhotoUrl', v)} off={!ok} />
    <Sec title="More">{part(['BookableByMembers', 'Location', 'GroupId', 'SortOrder'])}</Sec>
  </Detail>;
}
export function Equipment({ open }: { open?: string }): JSX.Element {
  const s = useStaff(); const st = useList('AvenueEquipment'); const { busy, run } = useAction(); const d = useDelete(); const [q, setQ] = React.useState<string>(''); const ok: boolean = s.can('ManageEquipment');
  const rows: IAvenueEquipment[] = st.rows.filter(u => `${u.Title} ${u.Category}`.toLowerCase().indexOf(q.trim().toLowerCase()) >= 0).sort((a, b) => (a.SortOrder || 0) - (b.SortOrder || 0) || (a.Title || '').localeCompare(b.Title || ''));
  const groups: string[] = rows.map(u => u.Category || 'Other').filter((g, i, a) => a.indexOf(g) === i);
  const cur: IAvenueEquipment | undefined = st.rows.filter(u => String(u.Id) === open)[0];
  const turn = (u: IAvenueEquipment, on: boolean): void => { if (!busy) { run(`t${u.Id}`, () => s.store.update('AvenueEquipment', u.Id, { Active: on }), on ? `${u.Title} is on. Members can see it.` : `${u.Title} is off. Members no longer see it.`).catch(() => undefined); } };
  return <div className={ok ? styles.eq : undefined}>
    {ok && <Add all={st.rows} />}
    <Panel title="Equipment List" actions={<Word>{`${st.rows.filter(u => u.Active).length} on, ${st.rows.filter(u => !u.Active).length} off`}</Word>}>
      <label className={styles.find}><Icon n="find" /><input type="search" aria-label="Search equipment" placeholder="Search equipment" value={q} onChange={e => setQ(e.target.value)} /></label>
      <Ready of={st}>{() => (rows.length ? <>{groups.map(g => <section key={g}><h3>{g}</h3><ul className={styles.rows}>{rows.filter(u => (u.Category || 'Other') === g).map(u => <li key={u.Id}>
        <span className={styles.tx}><b>{u.Title}</b>{(u.Location || u.BookableByMembers === false) && <span>{[u.Location, u.BookableByMembers === false ? 'Staff only' : ''].filter(x => x).join(', ')}</span>}</span>
        {ok ? <span className={styles.unitActs}><Switch label={u.Active ? 'On' : 'Off'} value={!!u.Active} off={busy === `t${u.Id}`} onChange={v => turn(u, v)} name={`${u.Title} on or off`} /><Btn label={`Edit ${u.Title}`} onClick={() => go('setup', 'equipment', u.Id)}>Edit</Btn><Btn kind="bad" label={`Delete ${u.Title}`} busy={d.busy === `d${u.Id}`} onClick={() => d.del(u)}>Delete</Btn></span> : <Word t={u.Active ? 'ok' : 'mute'}>{u.Active ? 'On' : 'Off'}</Word>}
      </li>)}</ul></section>)}</> : <Empty>{q.trim() ? `Nothing matches “${q.trim()}”.` : 'No equipment yet.'}</Empty>)}</Ready>
    </Panel>
    <Drawer open={!!cur} id={cur ? String(cur.Id) : ''} base={['setup', 'equipment']} back="Equipment">{cur && <Unit u={cur} />}</Drawer>
  </div>;
}
