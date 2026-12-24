import * as React from 'react';
import { RefIcon } from './RefUi';
import s from './Site.module.scss';
import { addDays, displayTimeZone, groupByDay, localDay, RANGE_DASH, timeRange, zoneLabel } from '../../../avenue/calendar';
import type { ICalendarEntry, IFacility, IResource } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { equipmentChips, equipmentSummary } from '../../../avenue/ui-helpers';
import { useCalendarDay, useLoad } from './ui';
import { calendarWho } from '../../../avenue/calendarPrivacy';
import { Skeleton } from './Loaders';
import { scrollMainTo } from './smoothScroll';
import MonthCalendar from './MonthCalendar';
import { MakeReservation } from './MakeReservation';

export interface IScheduleCalendarProps { view: 'month' | 'week'; source: AvenueReadSource; facility: IFacility; resources: IResource[]; initialDay?: string; onBook?: (day: string, startMin?: number) => void }

const WEEK: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dow = (ymd: string): number => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const fmt = (ymd: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${ymd}T12:00:00Z`));

/**
 * Calendar (client, 5 Dec 2026): the month grid, or one week as seven day boxes with the chosen day below. Same shared-calendar rule as before
 * (calendarPrivacy.ts: other members' company names, the member's own "Your reservation"; client, 14 Dec 2026). The chosen day lists its reservations and offers Make a Reservation; there is no Free / Busy wording (client, 5 Dec 2026).
 */
export default function ScheduleCalendar(props: IScheduleCalendarProps): React.ReactElement {
  const { source, facility, resources, onBook, view } = props;
  const tz: string = displayTimeZone(facility);
  const today: string = localDay(new Date(), tz);
  const [day, setDay] = React.useState<string>(props.initialDay || today);
  const weekStart: string = addDays(day, -dow(day));
  const cal = useCalendarDay(source, weekStart, 7);
  // Q-P10 (client, 14 Dec 2026): others show their company; the member's own reservations (their request ids) read "Your reservation", so the ids always load.
  const own = useLoad<string[]>(() => Promise.resolve().then(() => source.listMyRequests()).then(rs => rs.map(r => r.requestId))
    .catch((): string[] => []), [source]);
  const ownIds: string[] = own.data || [];
  // 10 Dec 2026: names wait for the member's own ids too, so their entries never flash under their company name first.
  const ready: boolean = cal.ready && own.data !== undefined;
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const range = (ymd: string): string => fmt(ymd, { month: 'short', day: 'numeric' });
  const long = (ymd: string): string => fmt(ymd, { weekday: 'long', month: 'long', day: 'numeric' });
  const gear = (e: { space?: string; equipmentIds: string[] }): string => equipmentSummary(equipmentChips(e.space || '', e.equipmentIds, resources)) || 'Reservation';
  // Week view (client, 5 Dec): company, time and reservation type. Until the flow copies the type, the equipment stands in for it.
  // The chosen day lists every piece of equipment (client, 24 Dec 2026).
  const gearList = (e: { space?: string; equipmentIds: string[] }): string => equipmentChips(e.space || '', e.equipmentIds, resources).join(', ');
  const kind = (e: ICalendarEntry): string => e.reservationType || gear(e);
  const pick = (d: string): void => { setDay(d); window.setTimeout(() => { if (panelRef.current) { scrollMainTo(panelRef.current); } }, 0); };
  const days = groupByDay(cal.entries, tz, weekStart, 7);
  const sel = days.filter(b => b.day === day)[0];

  return (
    <div data-testid="schedule-calendar">
      {view === 'month' && <MonthCalendar source={source} facility={facility} resources={resources} initialDay={props.initialDay} onBook={onBook} ownIds={own.data} />}
      {view === 'week' && (
        <div className={s.pane}>
          <div className={s.dateHead}>
            <button type="button" className={s.roundBtn} aria-label="Previous week" onClick={() => setDay(addDays(day, -7))}><RefIcon name="chevron-left" size={18} /></button>
            <h2 className={s.dateTitle}>{`${range(weekStart)}${RANGE_DASH}${range(addDays(weekStart, 6))}`}</h2>
            <button type="button" className={s.roundBtn} aria-label="Next week" onClick={() => setDay(addDays(day, 7))}><RefIcon name="chevron-right" size={18} /></button>
            <span className={s.dateTools}>{day !== today && <button type="button" className={s.todayPill} onClick={() => setDay(today)}>Today</button>}</span>
          </div>
          {cal.failed && <div className={s.errorPanel} role="alert"><strong>We could not load the calendar.</strong><button type="button" className={s.btn} onClick={cal.reload}>Try Again</button></div>}
          {!ready && <Skeleton label="Loading the calendar" height={260} />}
          {ready && !cal.failed && (
            <>
              <div className={s.wkGrid} role="grid" aria-label="Week calendar">
                {days.map((b, i) => (
                  <div key={b.day} role="gridcell" tabIndex={0} aria-selected={day === b.day}
                    aria-label={`${long(b.day)}, ${b.entries.length} ${b.entries.length === 1 ? 'reservation' : 'reservations'}`}
                    className={`${s.wkBox} ${b.day === today ? s.wkToday : ''} ${day === b.day ? s.wkSel : ''} ${b.day < today ? s.wkPast : ''} ${i === 6 ? s.wkLast : ''}`}
                    onClick={() => pick(b.day)}
                    onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(b.day); } }}>
                    <div className={s.wkHead}><span className={s.wkDow}>{WEEK[i]}</span><b>{Number(b.day.slice(8))}</b>{b.day === today && <em>Today</em>}</div>
                    {b.entries.slice(0, 2).map(e => (
                      <div key={e.bookingId} className={s.wkEntry}><strong>{timeRange(e.startUtc, e.endUtc, tz)}</strong><span>{calendarWho(e, ownIds)}, {kind(e)}</span></div>
                    ))}
                    {b.entries.length > 2 && <span className={s.wkMore}>+{b.entries.length - 2} more</span>}
                  </div>
                ))}
              </div>
              <div ref={panelRef} className={s.wkPanel} aria-label="Selected day">
                <h3>{long(day)}{day === today && <em>Today</em>}</h3>
                {sel && sel.entries.length > 0 && <p className={s.muted}>{`Times in ${zoneLabel(sel.entries[0].startUtc, tz)}`}</p>}
                {!sel || sel.entries.length === 0 ? <p className={s.muted}>No reservations.</p> : <ul>{sel.entries.map(e => (
                  <li key={e.bookingId}><strong>{timeRange(e.startUtc, e.endUtc, tz)}</strong><span>{calendarWho(e, ownIds)}</span>{e.reservationType && <span>{e.reservationType}</span>}<span>{gearList(e) || 'Reservation'}</span></li>
                ))}</ul>}
                <MakeReservation day={day} today={today} label={long(day)} onBook={onBook} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
