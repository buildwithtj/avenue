import * as React from 'react';
import styles from './Staff.module.scss';
import { useAction, useList, useNow, useRoute, useStaff } from './context';
import { Btn, Detail, Facts, Form, Page, Panel, Ready, Rows, Sec, Split, Switch, Text, Two, Word, useForm } from './ui';
import * as A from '../../staff/actions';
import type { IAvenueSensorLatest, IAvenueSensors, IAvenueTempExcursions } from '../../staff/schema.generated';
import type { Tone } from '../../staff/rules';
import { date, dateTime, dayOf, time, today, when } from '../../staff/format';

/** Older than 2 hours: offline. Older than 30 minutes: stale. Then in or out of range. */
export function sensorState(u: { MinF?: number | null; MaxF?: number | null }, r: { ReadAt?: string | null; ValueF?: number | null } | undefined, now: number): { word: string; tone: Tone } {
  const age: number = r && r.ReadAt ? (now - Date.parse(r.ReadAt)) / 60000 : 99999; const v: number | null | undefined = r && r.ValueF;
  return v === null || v === undefined || age > 120 ? { word: 'Offline', tone: 'bad' } : age > 30 ? { word: 'No recent reading', tone: 'warn' } : v < (u.MinF ?? -999) || v > (u.MaxF ?? 999) ? { word: 'Out of range', tone: 'bad' } : { word: 'Normal', tone: 'ok' };
}
const deg = (n?: number | null): string => (n === null || n === undefined ? 'No reading' : `${Math.round(n * 10) / 10} °F`);
const since = (h: number): string => new Date(Math.floor(Date.now() / 3600000) * 3600000 - h * 3600000).toISOString();
function Unit({ u, r }: { u: IAvenueSensors; r?: IAvenueSensorLatest }): JSX.Element {
  const now = useNow(); const [from] = React.useState<string>(() => since(24)); const hr = useList('AvenueSensorHourly', `HourUtc ge datetime'${from}'`); const ex = useList('AvenueTempExcursions').rows.filter(e => e.SensorId === u.SensorId && e.State === 'Open'); const st = sensorState(u, r, now);
  return <Detail title={u.UnitName || u.SensorId} sub={`${u.UnitType || ''}, ${u.Room || ''}`} word={<Word t={st.tone}>{st.word}</Word>} keys={[['Now', deg(r && r.ValueF)], ['Allowed', `${u.MinF} to ${u.MaxF} °F`], ['Last reading', when(r && r.ReadAt) || 'Never']]} tone="bad" alert={!!ex.length && ex.map(e => <p key={e.Id}><b>Out of range since {when(e.StartedAt)}</b>, peak {deg(e.PeakF)}</p>)}>
    <Facts of={[['Battery', r && r.Battery ? `${r.Battery}%` : ''], ['Sensor', u.SensorId]]} />
    <Sec title="Last 24 Hours"><Ready of={hr}>{() => <Rows empty="No readings in the last 24 hours." of={hr.rows.filter(h => h.SensorId === u.SensorId).sort((a, b) => Date.parse(b.HourUtc || '') - Date.parse(a.HourUtc || '')).map(h => ({ key: h.Id, title: when(h.HourUtc), sub: `Lowest ${deg(h.MinF)}, highest ${deg(h.MaxF)}`, side: <>{!!h.OutOfRangeCount && <Word t="bad">{h.OutOfRangeCount} out of range</Word>}<b>{deg(h.AvgF)}</b></> }))} />}</Ready></Sec>
  </Detail>;
}
function Excursion({ e, unit }: { e: IAvenueTempExcursions; unit: string }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const ack = (): void => { s.ask({ title: 'Acknowledge this out-of-range reading?', yes: 'Acknowledge', note: 'Corrective action', required: true }).then(n => (n === undefined ? false : run('a', () => A.acknowledge(s, e.Id, n), 'Acknowledged.'))).catch(() => undefined); };
  return <Detail title={unit} sub={`Started ${when(e.StartedAt)}`} word={<Word t={e.State === 'Open' ? 'bad' : 'mute'}>{e.State}</Word>} acts={e.State !== 'Acknowledged' && <Btn kind="ink" busy={busy === 'a'} onClick={ack}>Acknowledge</Btn>} keys={[['Peak', deg(e.PeakF)], ['Lasted', e.Minutes ? `${e.Minutes} min` : 'Still open'], ['Started', when(e.StartedAt)]]}><Facts of={[['Ended', dateTime(e.EndedAt)], ['Corrective action', e.CorrectiveAction], ['Acknowledged', e.AcknowledgedAt ? `${e.AcknowledgedBy}, ${dateTime(e.AcknowledgedAt)}` : '']]} /></Detail>;
}
function UnitForm({ u }: { u: IAvenueSensors }): JSX.Element {
  const s = useStaff(); const { busy, run } = useAction(); const [f, set] = useForm({ n: u.UnitName || '', lo: String(u.MinF ?? ''), hi: String(u.MaxF ?? ''), on: !!u.Active });
  const num = (x: string): boolean => x.trim() !== '' && !isNaN(Number(x)); const why: string = !s.owner ? 'Only the owner can change units.' : !f.n.trim() ? 'Enter the name.' : !num(f.lo) || !num(f.hi) ? 'Enter both temperatures.' : Number(f.lo) >= Number(f.hi) ? 'The lowest must be below the highest.' : '';
  const save = (): void => { if (!why) { run('s', () => s.store.update('AvenueSensors', u.Id, { UnitName: f.n.trim(), MinF: Number(f.lo), MaxF: Number(f.hi), Active: f.on }), 'Saved. The new range applies within the hour.').catch(() => undefined); } };
  return <Detail title={u.UnitName || u.SensorId} sub={`${u.UnitType || ''}, ${u.Room || ''}, ${u.SensorId}`} acts={<Btn kind="ink" off={!!why} why={why} busy={busy === 's'} onClick={save}>Save Unit</Btn>}><Form onSubmit={save}><Text wide label="Name" value={f.n} onChange={set('n')} off={!s.owner} max={255} /><Text label="Lowest °F" value={f.lo} onChange={set('lo')} off={!s.owner} /><Text label="Highest °F" value={f.hi} onChange={set('hi')} off={!s.owner} /><div className={styles.wide}><Switch label="Active" value={f.on} onChange={set('on')} off={!s.owner} /></div>{!s.owner && <p className={styles.mute}>{why}</p>}</Form></Detail>;
}
/** One day of hourly readings, unit by unit. */
function Log({ units }: { units: IAvenueSensors[] }): JSX.Element {
  const [day, setDay] = React.useState<string>(today()); const [sel, setSel] = React.useState<string>(''); const noon: number = Date.parse(`${day}T12:00:00Z`);
  const st = useList('AvenueSensorHourly', `HourUtc ge datetime'${new Date(noon - 86400000).toISOString()}' and HourUtc lt datetime'${new Date(noon + 86400000 * 1.5).toISOString()}'`); const cur: string = sel || (units[0] && units[0].SensorId) || '';
  const unit = (id?: string | null): string => (units.filter(u => u.SensorId === id)[0] || ({} as IAvenueSensors)).UnitName || id || '';
  const rows = st.rows.filter(h => h.HourUtc && dayOf(h.HourUtc) === day && (cur === 'all' || h.SensorId === cur)).sort((a, b) => Date.parse(a.HourUtc || '') - Date.parse(b.HourUtc || '') || unit(a.SensorId).localeCompare(unit(b.SensorId)));
  return <Panel title="Daily Log" actions={<div className={styles.acts}><input className={styles.pick} type="date" aria-label="Day" max={today()} value={day} onChange={e => { if (e.target.value) { setDay(e.target.value); } }} /><select className={styles.pick} aria-label="Unit" value={cur} onChange={e => setSel(e.target.value)}><option value="all">All Units</option>{units.map(u => <option key={u.Id} value={u.SensorId || ''}>{u.UnitName}{u.Active ? '' : ' (off)'}</option>)}</select></div>}>
    <Ready of={st}>{() => (rows.length ? <ul className={styles.log}>{rows.map(h => <li key={h.Id}><b>{time(h.HourUtc)}</b>{cur === 'all' && <small>{unit(h.SensorId)}</small>}<span>{deg(h.AvgF)}</span><small>{deg(h.MinF)} to {deg(h.MaxF)}</small>{!!h.OutOfRangeCount && <Word t="bad">{h.OutOfRangeCount} out of range</Word>}</li>)}</ul> : <p className={styles.empty}>No readings on {date(day)}.</p>)}</Ready></Panel>;
}
export function Sensors(): JSX.Element {
  const route = useRoute(); const now = useNow(); const { can } = useStaff(); const T: string[] = ['units', 'excursions', 'log', 'settings']; const tab: string = T.indexOf(route[1]) >= 0 ? route[1] : T[0]; const base: string[] = ['sensors', tab];
  const un = useList('AvenueSensors'); const la = useList('AvenueSensorLatest'); const ex = useList('AvenueTempExcursions'); const all = un.rows.slice().sort((a, b) => (a.Room || '').localeCompare(b.Room || '') || (a.UnitName || '').localeCompare(b.UnitName || '')); const live = all.filter(u => u.Active);
  const read = (u: IAvenueSensors): IAvenueSensorLatest | undefined => la.rows.filter(r => r.SensorId === u.SensorId)[0]; const unit = (id?: string | null): string => (all.filter(u => u.SensorId === id)[0] || ({} as IAvenueSensors)).UnitName || id || '';
  const exs = ex.rows.slice().sort((a, b) => Number(b.State === 'Open') - Number(a.State === 'Open') || Date.parse(b.StartedAt || '') - Date.parse(a.StartedAt || ''));
  if (!can('ViewEnvironment')) { return <Page title="Sensors"><p className={styles.empty}>Your account does not show sensors. The owner can turn this on in Setup, Staff Access.</p></Page>; }
  return <Page title="Sensors" base="sensors" tab={tab} tabs={[{ id: 'units', label: 'Units' }, { id: 'excursions', label: 'Out of Range', n: exs.filter(e => e.State === 'Open').length }, { id: 'log', label: 'Daily Log' }, { id: 'settings', label: 'Unit Settings' }]}>
    {tab === 'units' ? <Split key="u" state={[un, la]} rows={live} id={u => String(u.Id)} base={base} open={route[2]} back="Units" empty="No sensors are set up." cols={[{ h: 'Unit', w: 'minmax(220px, 1.4fr)', v: u => <Two a={u.UnitName} b={u.Room} /> }, { h: 'Now', w: '150px', v: u => <strong className={styles.big}>{deg((read(u) || {}).ValueF)}</strong> }, { h: 'Allowed', w: '170px', v: u => `${u.MinF} to ${u.MaxF} °F` }, { h: 'Last Reading', w: '180px', v: u => <span className={styles.mute}>{when((read(u) || {}).ReadAt) || 'Never'}</span> }, { h: 'Status', w: '170px', v: u => { const s = sensorState(u, read(u), now); return <Word t={s.tone}>{s.word}</Word>; } }]} row={u => { const r = read(u); const s = sensorState(u, r, now); return { title: u.UnitName, sub: `${u.Room || ''}, ${u.MinF} to ${u.MaxF} °F`, side: <><b>{deg(r && r.ValueF)}</b><Word t={s.tone}>{s.word}</Word></> }; }} detail={u => <Unit u={u} r={read(u)} />} />
      : tab === 'excursions' ? <Split key="x" state={ex} rows={exs} id={e => String(e.Id)} base={base} open={route[2]} back="Out of Range" empty="No out-of-range readings." cols={[{ h: 'Unit', w: 'minmax(200px, 1.4fr)', v: e => <b>{unit(e.SensorId)}</b> }, { h: 'Started', w: '180px', v: e => when(e.StartedAt) }, { h: 'Peak', w: '130px', v: e => <strong className={styles.big}>{deg(e.PeakF)}</strong> }, { h: 'Lasted', w: '130px', v: e => (e.Minutes ? `${e.Minutes} min` : 'Still open') }, { h: 'Status', w: '150px', v: e => <Word t={e.State === 'Open' ? 'bad' : 'mute'}>{e.State}</Word> }]} row={e => ({ title: unit(e.SensorId), sub: when(e.StartedAt), side: <><Word t={e.State === 'Open' ? 'bad' : 'mute'}>{e.State}</Word>{deg(e.PeakF)}</> })} detail={e => <Excursion e={e} unit={unit(e.SensorId)} />} />
        : tab === 'log' ? <Ready of={un}>{() => <Log units={live.concat(all.filter(u => !u.Active))} />}</Ready> : <Split key="s" state={un} rows={all} id={u => String(u.Id)} base={base} open={route[2]} back="Unit Settings" empty="No sensors are set up." row={u => ({ title: u.UnitName, sub: `${u.MinF} to ${u.MaxF} °F`, side: <Word t={u.Active ? 'ok' : 'mute'}>{u.Active ? 'Active' : 'Off'}</Word> })} detail={u => <UnitForm u={u} />} />}
  </Page>;
}
