import * as React from 'react';
import s from './Site.module.scss';
import { addDays, displayTimeZone, groupByDay, localDay, timeRange, zoneLabel } from '../../../avenue/calendar';
import type { IFacility, IResource } from '../../../avenue/contracts';
import { facilityDayLabel } from '../../../avenue/home';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { equipmentChips } from '../../../avenue/ui-helpers';
import { useCalendarDay } from './ui';
import { calendarWho } from '../../../avenue/calendarPrivacy';
import { Skeleton } from './Loaders';
import { useSize } from './motion';
import { Sheet } from './Sheet';
import { MakeReservation } from './MakeReservation';

export interface IMonthCalendarProps { source: AvenueReadSource; facility: IFacility; resources: IResource[]; initialDay?: string; onBook?: (day: string, startMin?: number) => void;
  /** The member's own request ids: their entries read "Your reservation" (calendarPrivacy.ts). Undefined while they load. */
  ownIds?: string[] }

/** A day with more reservations than this shows the lines only (client, 24 Dec 2026: the name on the day where it fits). */
const NAMES_FIT: number = 3;
const WEEK: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dow = (ymd: string): number => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const fmt = (ymd: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${ymd}T12:00:00Z`));

/**
 * The shared facility calendar as a month grid: one line per reservation in each day (client, 5 Dec 2026; no Free / Busy wording), with the company name under its line on a wide screen. Other members' entries read their company name (client, 14 Dec 2026), the member's own "Your reservation" (calendarPrivacy.ts). Pick a day to read it in full.
 */
export default function MonthCalendar(props: IMonthCalendarProps): React.ReactElement {
  const { source, facility, resources } = props;
  const tz: string = displayTimeZone(facility);
  const today: string = localDay(new Date(), tz);
  const start: string = props.initialDay || today;
  const [month, setMonth] = React.useState<string>(`${start.slice(0, 7)}-01`);
  const [sel, setSel] = React.useState<string>(start);
  const gridStart: string = addDays(month, -dow(month));
  const cal = useCalendarDay(source, gridStart, 42);
  const days = React.useMemo(() => groupByDay(cal.entries, tz, gridStart, 42), [cal.entries, tz, gridStart]);
  const shift = (n: number): void => {
    const d: Date = new Date(`${month}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n, 1);
    const next: string = d.toISOString().slice(0, 10);
    setMonth(next); setSel(next.slice(0, 7) === today.slice(0, 7) ? today : next);
  };
  const picked = days.filter(d => d.day === sel)[0];
  // Phones and mid widths stack the day panel under the 6-week grid; there a tap on a booked day opens it as a sheet instead.
  const stacked: boolean = useSize() !== 'wide';
  const [sheet, setSheet] = React.useState<boolean>(false);
  const closeSheet = React.useCallback(() => setSheet(false), []);
  const selTitle: string = facilityDayLabel(sel, today) === 'Today' || facilityDayLabel(sel, today) === 'Tomorrow' ? `${facilityDayLabel(sel, today)}, ${fmt(sel, { month: 'long', day: 'numeric' })}` : fmt(sel, { month: 'long', day: 'numeric', year: 'numeric' });
  // 10 Dec 2026: the day's names wait for the member's own ids (undefined while they load); a failed read shows only the error line.
  const ownIds: string[] | undefined = props.ownIds;
  const detail: React.ReactElement = !cal.ready || !ownIds ? <Skeleton label="Loading the calendar" height={120} />
    : cal.failed ? <></>
    : (<>
      {(!picked || picked.entries.length === 0) && <p className={s.muted}>No reservations.</p>}
      {picked && picked.entries.length > 0 && <p className={s.muted}>{`Times in ${zoneLabel(picked.entries[0].startUtc, tz)}`}</p>}
      {picked && picked.entries.length > 0 && <ul className={s.mcList}>
        {picked.entries.map(e => (
          <li key={e.bookingId}>
            <b>{timeRange(e.startUtc, e.endUtc, tz)}</b>
            <strong>{calendarWho(e, ownIds)}</strong>
            <span>{[e.reservationType, equipmentChips(e.space || '', e.equipmentIds, resources).join(', ')].filter(Boolean).join(', ') || 'Reservation'}</span>
          </li>
        ))}
      </ul>}
      <MakeReservation day={sel} today={today} label={fmt(sel, { weekday: 'long', month: 'long', day: 'numeric' })} onBook={props.onBook} />
    </>);

  return (
    <div className={s.mc}>
      <div className={s.mcHead}>
        <h2>{fmt(month, { month: 'long', year: 'numeric' })}</h2>
        <div className={s.row}>
          <button type="button" className={s.iconBtn} aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
          <button type="button" className={`${s.btn} ${s.btnTonal}`} onClick={() => { setMonth(`${today.slice(0, 7)}-01`); setSel(today); }}>Today</button>
          <button type="button" className={s.iconBtn} aria-label="Next month" onClick={() => shift(1)}>›</button>
        </div>
      </div>
      {cal.failed && <div className={s.errorPanel} role="alert"><strong>We could not load the calendar.</strong><button type="button" className={s.btn} onClick={cal.reload}>Try Again</button></div>}
      <div className={s.mcLayout}>
        <div className={s.mcGrid} role="grid" aria-label="Shared facility calendar" aria-busy={!cal.ready}>
          {WEEK.map(w => <div key={w} className={s.mcDow} role="columnheader">{w}</div>)}
          {days.map(d => {
            const inMonth: boolean = d.day.slice(0, 7) === month.slice(0, 7);
            return (
              <button key={d.day} type="button" role="gridcell" aria-selected={sel === d.day} aria-label={`${fmt(d.day, { weekday: 'long', month: 'long', day: 'numeric' })}, ${d.entries.length} ${d.entries.length === 1 ? 'reservation' : 'reservations'}`}
                className={`${s.mcCell} ${inMonth ? '' : s.mcOut} ${d.day === today ? s.mcToday : ''} ${sel === d.day ? s.mcSel : ''}`} onClick={() => { setSel(d.day); if (stacked) { setSheet(true); } }}>
                <b>{Number(d.day.slice(8))}</b>
                {d.entries.length > 0 && <span className={s.mcBars} aria-hidden="true">{d.entries.slice(0, 4).map(e => <React.Fragment key={e.bookingId}><i />{!stacked && ownIds && d.entries.length <= NAMES_FIT && <span>{calendarWho(e, ownIds)}</span>}</React.Fragment>)}{d.entries.length > 4 && <em>+{d.entries.length - 4}</em>}</span>}
              </button>
            );
          })}
        </div>
        <aside className={s.mcSide} aria-label="Selected day">
          <div className={s.eyebrow}>{fmt(sel, { weekday: 'long' })}</div>
          <h3>{selTitle}</h3>
          {detail}
        </aside>
      </div>
      {sheet && stacked && (
        <Sheet peek title={`${fmt(sel, { weekday: 'long' })}, ${selTitle}`} onClose={closeSheet}>
          {detail}
        </Sheet>
      )}
    </div>
  );
}
