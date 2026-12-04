import * as React from 'react';
import { RefIcon } from './RefUi';
import s from './Site.module.scss';
import { addDays, displayTimeZone, groupByDay, localDay, localTime } from '../../../avenue/calendar';
import type { IFacility, IResource } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { equipmentChips } from '../../../avenue/ui-helpers';
import { useCalendarDay } from './ui';
import { Skeleton } from './Loaders';
import { scrollMainTo } from './smoothScroll';
import MonthCalendar from './MonthCalendar';
import { DayWindows } from './DayWindows';

export interface IScheduleCalendarProps { view: 'month' | 'week'; source: AvenueReadSource; facility: IFacility; resources: IResource[]; onBook?: (day: string, startMin: number) => void }

const WEEK: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dow = (ymd: string): number => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const fmt = (ymd: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${ymd}T12:00:00Z`));

/**
 * 1.17.34: the earlier Schedule views, back on the Open calendar page as its "Calendar" mode (developer, 4 Dec): the month grid, or one week as
 * seven day boxes with the chosen day below. Same shared-calendar rule as before (member display name only). Free time in either view opens Reservations.
 */
export default function ScheduleCalendar(props: IScheduleCalendarProps): React.ReactElement {
  const { source, facility, resources, onBook, view } = props;
  const tz: string = displayTimeZone(facility);
  const today: string = localDay(new Date(), tz);
  const [day, setDay] = React.useState<string>(today);
  const weekStart: string = addDays(day, -dow(day));
  const cal = useCalendarDay(source, weekStart, 7);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const range = (ymd: string): string => fmt(ymd, { month: 'short', day: 'numeric' });
  const long = (ymd: string): string => fmt(ymd, { weekday: 'long', month: 'long', day: 'numeric' });
  const gear = (e: { space?: string; equipmentIds: string[] }): string => equipmentChips(e.space || '', e.equipmentIds, resources).join(', ') || 'Reservation';
  const pick = (d: string): void => { setDay(d); window.setTimeout(() => { if (panelRef.current) { scrollMainTo(panelRef.current); } }, 0); };
  const days = groupByDay(cal.entries, tz, weekStart, 7);
  const sel = days.filter(b => b.day === day)[0];

  return (
    <div data-testid="schedule-calendar">
      {view === 'month' && <MonthCalendar source={source} facility={facility} resources={resources} onBook={onBook} />}
      {view === 'week' && (
        <div className={s.pane}>
          <div className={s.dateHead}>
            <button type="button" className={s.roundBtn} aria-label="Previous week" onClick={() => setDay(addDays(day, -7))}><RefIcon name="chevron-left" size={18} /></button>
            <h2 className={s.dateTitle}>{`${range(weekStart)} - ${range(addDays(weekStart, 6))}`}</h2>
            <button type="button" className={s.roundBtn} aria-label="Next week" onClick={() => setDay(addDays(day, 7))}><RefIcon name="chevron-right" size={18} /></button>
            <span className={s.dateTools}>{day !== today && <button type="button" className={s.todayPill} onClick={() => setDay(today)}>Today</button>}</span>
          </div>
          {cal.failed && <div className={s.errorPanel} role="alert"><strong>We could not load the calendar.</strong><button type="button" className={s.btn} onClick={cal.reload}>Try again</button></div>}
          {!cal.ready && <Skeleton label="Loading the calendar" height={260} />}
          {cal.ready && !cal.failed && (
            <>
              <div className={s.wkGrid} role="grid" aria-label="Week calendar">
                {days.map((b, i) => (
                  <div key={b.day} role="gridcell" tabIndex={0} aria-selected={day === b.day}
                    aria-label={`${long(b.day)}, ${b.entries.length} ${b.entries.length === 1 ? 'reservation' : 'reservations'}`}
                    className={`${s.wkBox} ${b.day === today ? s.wkToday : ''} ${day === b.day ? s.wkSel : ''} ${b.day < today ? s.wkPast : ''} ${i === 6 ? s.wkLast : ''}`}
                    onClick={() => pick(b.day)}
                    onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(b.day); } }}>
                    <div className={s.wkHead}><span className={s.wkDow}>{WEEK[i]}</span><b>{Number(b.day.slice(8))}</b>{b.day === today && <em>Today</em>}</div>
                    {b.entries.length === 0 ? <span className={s.wkFree}>Free</span> : b.entries.slice(0, 2).map(e => (
                      <div key={e.bookingId} className={s.wkEntry}><strong>{localTime(e.startUtc, tz)} - {localTime(e.endUtc, tz)}</strong><span>{gear(e)}</span></div>
                    ))}
                    {b.entries.length > 2 && <span className={s.wkMore}>+{b.entries.length - 2} more</span>}
                  </div>
                ))}
              </div>
              <div ref={panelRef} className={s.wkPanel} aria-label="Selected day">
                <h3>{long(day)}{day === today && <em>Today</em>}</h3>
                {!sel || sel.entries.length === 0 ? <p className={s.muted}>Nothing reserved</p> : <ul>{sel.entries.map(e => (
                  <li key={e.bookingId}><strong>{localTime(e.startUtc, tz)} - {localTime(e.endUtc, tz)}</strong><span>{e.memberName}</span><span>{gear(e)}</span></li>
                ))}</ul>}
                <DayWindows entries={cal.entries} resources={resources} facility={facility} day={day} tz={tz} label={long(day)} onBook={onBook} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
