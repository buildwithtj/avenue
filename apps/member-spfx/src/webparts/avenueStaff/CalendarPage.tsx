import * as React from 'react';
import styles from './Staff.module.scss';
import { go, useEquipmentNames, useList, useMemberName, useNow, useRoute, useStaff } from './context';
import { Btn, Empty, Go, IconBtn, Icon, Page, Ready, Seg, Word, cx } from './ui';
import { BookingDetail } from './Reservations';
import { type Booking, approval, ids } from '../../staff/rules';
import { addDays, dayLabel, dayLong, monthLong, range, time, toUtc, today } from '../../staff/format';

const at = (v?: string | null): number => Date.parse(v || '') || 0;
const VIEWS: [string, string][] = [['month', 'Month'], ['week', '7 Days'], ['equipment', 'Equipment']];
const DOW: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const addMonths = (ymd: string, n: number): string => { const d: Date = new Date(`${ymd.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

/** #/calendar/view/day/reservation. Approved and waiting reservations; a waiting one that cannot be approved is a conflict. */
export function CalendarPage(): JSX.Element {
  const route = useRoute(); const { phone } = useStaff(); const now = useNow(); const name = useMemberName(); const names = useEquipmentNames();
  const bk = useList('AvenueBookings'); const eq = useList('AvenueEquipment');
  const view: string = VIEWS.some(v => v[0] === route[1]) ? route[1] : 'month'; const day: string = /^\d{4}-\d\d-\d\d$/.test(route[2] || '') ? route[2] : today();
  const live: Booking[] = React.useMemo(() => bk.rows.filter(b => (b.Status === 'Approved' || b.Status === 'Pending') && b.StartUtc && b.EndUtc).sort((a, b) => at(a.StartUtc) - at(b.StartUtc)), [bk.rows]);
  const clash: Record<number, boolean> = React.useMemo(() => { const m: Record<number, boolean> = {}; live.forEach(b => { if (b.Status === 'Pending' && at(b.StartUtc) > now && !approval(b, bk.rows, eq.rows, now).ok) { m[b.Id] = true; } }); return m; }, [live, eq.rows, now]);
  const tone = (b: Booking): string => (b.Status === 'Approved' ? styles.bA : clash[b.Id] ? styles.bX : styles.bP);
  const word = (b: Booking): JSX.Element => (b.Status === 'Approved' ? <Word t="ok">Approved</Word> : clash[b.Id] ? <Word t="bad">Conflict</Word> : <Word t="warn">Pending</Word>);
  // A reservation past midnight belongs to every day it touches.
  const on = (d: string): Booking[] => { const s: number = Date.parse(toUtc(d, '00:00')); const e: number = Date.parse(toUtc(addDays(d, 1), '00:00')); return live.filter(b => at(b.StartUtc) < e && at(b.EndUtc) > s); };
  const move = (n: number): void => go('calendar', view, view === 'month' ? addMonths(day, n) : addDays(day, view === 'week' ? 7 * n : n));
  const open: Booking | undefined = route[3] ? bk.rows.filter(b => String(b.Id) === route[3])[0] : undefined;

  if (open) {
    return <Page title="Reservation"><div className={styles.one}><Go to={['calendar', view, day]} className={styles.back}><Icon n="l" />Calendar</Go><section className={cx(styles.pn, styles.detail)}><BookingDetail b={open} /></section></div></Page>;
  }
  const first: string = `${day.slice(0, 7)}-01`; const lead: number = new Date(`${first}T12:00:00Z`).getUTCDay(); const start: string = addDays(first, -lead);
  const weeks: number = Math.ceil((lead + Number(addDays(addMonths(day, 1), -1).slice(8))) / 7);
  const list: Booking[] = on(day);
  const month = (): JSX.Element => <div className={styles.calWrap}>
    <section className={cx(styles.pn, styles.cal)} aria-label={monthLong(day)}>{DOW.map(d => <span key={d} className={styles.dow}>{phone ? d.charAt(0) : d}</span>)}
      {Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map(d => { const xs: Booking[] = on(d); const max: number = 3; return <button key={d} type="button" className={cx(styles.cell, d.slice(0, 7) !== day.slice(0, 7) && styles.off, d === today() && styles.tod, d === day && styles.sel)} aria-pressed={d === day} aria-label={`${dayLong(d)}, ${xs.length} reservations`} onClick={() => go('calendar', 'month', d)}>
        <b>{Number(d.slice(8))}</b>{phone ? !!xs.length && <span className={styles.dots}>{xs.slice(0, 3).map(b => <i key={b.Id} className={tone(b)} />)}</span> : <>{xs.slice(0, max).map(b => <span key={b.Id} className={cx(styles.bar, tone(b))}>{time(b.StartUtc).replace(':00', '')} {name(b.MemberId)}</span>)}{xs.length > max && <small>+{xs.length - max} more</small>}</>}
      </button>; })}</section>
    <section className={cx(styles.pn, styles.list)}><div className={styles.dayHd}><h2>{dayLabel(day)}</h2>{dayLabel(day) !== dayLong(day) && <p>{dayLong(day)}</p>}</div><div className={styles.scroll}>{list.length ? <ul>{list.map(b => <li key={b.Id}><Go to={['calendar', 'month', day, b.Id]} className={styles.row}><span className={styles.tx}><b>{name(b.MemberId)}</b><span>{range(b.StartUtc, b.EndUtc)}<br />{names(b)}</span></span><span className={styles.sd}>{word(b)}</span></Go></li>)}</ul> : <Empty>No reservations.</Empty>}</div></section>
  </div>;
  const week = (): JSX.Element => <section className={cx(styles.pn, styles.week)}>{Array.from({ length: 7 }, (_, i) => addDays(day, i)).map(d => { const xs: Booking[] = on(d); return <div key={d}><h3>{dayLabel(d)}</h3><div className={styles.scroll}>{xs.length ? xs.map(b => <Go key={b.Id} to={['calendar', 'week', day, b.Id]} className={cx(styles.ev, tone(b))}><b>{range(b.StartUtc, b.EndUtc)}</b><span>{name(b.MemberId)}</span><span>{names(b)}</span></Go>) : <small>No reservations</small>}</div></div>; })}</section>;
  const lanes = (): JSX.Element => {
    const s: number = Date.parse(toUtc(day, '00:00')); const len: number = Date.parse(toUtc(addDays(day, 1), '00:00')) - s; const pct = (v: number): number => Math.max(0, Math.min(100, (v - s) / len * 100));
    const block = (b: Booking): JSX.Element => <Go key={b.Id} to={['calendar', 'equipment', day, b.Id]} className={cx(styles.blk, tone(b))} aria-label={`${name(b.MemberId)}, ${range(b.StartUtc, b.EndUtc)}`}>{name(b.MemberId)}</Go>;
    const lane = (key: string, label: string, xs: Booking[]): JSX.Element => <div key={key} className={styles.lane}><b>{label}</b><div>{xs.map(b => <span key={b.Id} className={styles.at} style={{ left: `${pct(at(b.StartUtc))}%`, width: `${Math.max(1.5, pct(at(b.EndUtc)) - pct(at(b.StartUtc)))}%` }}>{block(b)}</span>)}</div></div>;
    return <section className={cx(styles.pn, styles.lanes)} ref={el => { if (el && !el.dataset.set) { el.dataset.set = '1'; el.scrollLeft = 240; } }}>
      <div className={cx(styles.lane, styles.hrs)}><b>{dayLabel(day)}</b><div>{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ left: `${i / 12 * 100}%` }}>{i === 0 ? '12 AM' : i === 6 ? '12 PM' : i < 6 ? `${i * 2} AM` : `${i * 2 - 12} PM`}</span>)}</div></div>
      {lane('all', 'Entire facility', list.filter(b => b.Space === 'Whole facility'))}{lane('dining', 'Dining Room', list.filter(b => b.Space === 'Dining'))}
      {eq.rows.filter(e => e.Active).sort((a, b) => (a.SortOrder || 0) - (b.SortOrder || 0)).map(e => lane(String(e.Id), e.Title || '', list.filter(b => b.Space === 'Whole facility' || ids(b).indexOf(e.EquipmentId || '') >= 0)))}</section>;
  };
  return <Page title="Calendar" flow={phone} deep={4} actions={<Seg label="View" options={VIEWS} value={view} onChange={v => go('calendar', v, day)} />}>
    <div className={styles.barRow}><div className={styles.mon}><IconBtn n="l" label={view === 'month' ? 'Previous month' : view === 'week' ? 'Previous 7 days' : 'Previous day'} onClick={() => move(-1)} /><h2>{view === 'month' ? monthLong(day) : view === 'week' ? `${dayLabel(day)} to ${dayLabel(addDays(day, 6))}` : dayLong(day)}</h2><IconBtn n="r" label={view === 'month' ? 'Next month' : view === 'week' ? 'Next 7 days' : 'Next day'} onClick={() => move(1)} />{day !== today() && <Btn onClick={() => go('calendar', view, today())}>Today</Btn>}
      <label className={styles.jump}><span>Go to day</span><input type="date" value={day} onChange={e => { if (e.target.value) { go('calendar', view, e.target.value); } }} /></label></div>
      <div className={styles.key}><span><i className={styles.kA} />Approved</span><span><i className={styles.kP} />Pending</span><span><i className={styles.bX} />Conflict</span><IconBtn n="again" label="Refresh" onClick={() => { bk.refresh().catch(() => undefined); eq.refresh().catch(() => undefined); }} /></div></div>
    <Ready of={[bk, eq]}>{() => (view === 'month' ? month() : view === 'week' ? week() : lanes())}</Ready>
  </Page>;
}
