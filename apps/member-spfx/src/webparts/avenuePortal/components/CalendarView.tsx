import * as React from 'react';
import { PageHead, RefIcon } from './RefUi';
import s from './Site.module.scss';
import ds from './DateSelect.module.scss';
import { buildBusyMap, cookingUnits } from '../../../avenue/availability';
import { addDays, displayTimeZone, localDay, zoneOffsetLabel, zonedToUtc } from '../../../avenue/calendar';
import type { IFacility, IResource } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { openWindows, type IOpenWindow } from '../../../avenue/ui-view';
import { useCalendarDay } from './ui';
import { Skeleton } from './Loaders';
import { useSize } from './motion';
import { DateStrip } from './DateStrip';
import ScheduleCalendar from './ScheduleCalendar';

export interface ICalendarViewProps {
  source: AvenueReadSource;
  facility: IFacility;
  resources: IResource[];
  /** Day to open on (YYYY-MM-DD, device clock), e.g. a Home "This week" tile. */
  initialDay?: string;
  /** Opens Reservations on this day with this start (minutes after midnight, device clock). Absent: free time is not a link. */
  onBook?: (day: string, startMin: number) => void;
}

const fmt = (ymd: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${ymd}T12:00:00Z`));
const HOURS: number[] = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (h: number): string => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
const canReserve = (w: IOpenWindow): boolean => w.state === 'free' || w.state === 'part';

/**
 * Open calendar (client, 3 Dec 2026; developer, 4 Dec: replaces the Schedule): when a reservation is possible, in words, from the
 * same windows as Home's "This week" tiles (`openWindows`). Desktop and tablet: one week, a column per day over 24 hours; phone: the
 * shared date strip and the chosen day's windows as a list. Free time opens Reservations on that day and start. Device time zone.
 */
function AvailabilityPane(props: ICalendarViewProps): React.ReactElement {
  const { source, facility, resources, onBook } = props;
  const size = useSize();
  const tz: string = displayTimeZone(facility);
  const today: string = localDay(new Date(), tz);
  const phone: boolean = size === 'phone';
  // The week starts today (a Sunday start left most columns in the past); a day picked further out starts its own week.
  const [day, setDay] = React.useState<string>(props.initialDay || today);
  const [weekStart, setWeekStart] = React.useState<string>(props.initialDay && (props.initialDay < today || props.initialDay > addDays(today, 6)) ? props.initialDay : today);
  const cal = useCalendarDay(source, phone ? day : weekStart, phone ? 1 : 7);
  // Phone: the shared date strip carries the week paging and Today; desktop and tablet page a week here.
  const move = (k: number): void => setWeekStart(addDays(weekStart, k));
  const toToday = (): void => { setDay(today); setWeekStart(today); };
  // Same quiet gap around each reservation as Reservations uses, so a free block here is free there too.
  const busy = React.useMemo(() => buildBusyMap(cal.entries, undefined, (facility.earlyEntryMinutes || 0) + (facility.cleanupMinutes || 0)), [cal.entries, facility.earlyEntryMinutes, facility.cleanupMinutes]);
  const nowMs: number = Date.now();
  const week: string[] = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const windowsOf = (d: string): IOpenWindow[] => openWindows(resources, busy, d, tz, nowMs);
  const long = (d: string): string => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
  const reserve = (d: string, w: IOpenWindow): void => { if (onBook) { onBook(d, Math.round((w.startMs - Date.parse(zonedToUtc(d, '00:00', tz))) / 60000)); } };
  const label = (d: string, w: IOpenWindow): string => `${long(d)}: ${w.text}${w.detail ? `, ${w.detail.toLowerCase()}` : ''}${canReserve(w) && onBook ? '. Make a reservation' : ''}`;
  const noUnits: boolean = cookingUnits(resources).length === 0;

  const block = (d: string, w: IOpenWindow, i: number): React.ReactElement => {
    const body = <><b>{w.text}</b>{w.detail && <small>{w.detail}</small>}</>;
    const style: React.CSSProperties = { flexGrow: (w.endMs - w.startMs) / 60000 };
    const short: true | undefined = w.endMs - w.startMs < 90 * 60000 || undefined; // 4 Dec: a 30-minute block is ~23 px; one line, the rest in title / aria-label
    return canReserve(w) && onBook
      ? <button key={i} type="button" className={s.ocWin} data-state={w.state} data-short={short} style={style} title={w.detail ? `${w.text}. ${w.detail}` : w.text} aria-label={label(d, w)} onClick={() => reserve(d, w)}>{body}</button>
      : <div key={i} className={s.ocWin} data-state={w.state} data-short={short} style={style} title={w.detail ? `${w.text}. ${w.detail}` : w.text} aria-label={label(d, w)}>{w.state !== 'past' && body}</div>;
  };

  return (
    <div data-testid="open-calendar">
        {!phone && (
          <div className={s.dateHead}>
            <button type="button" className={s.roundBtn} aria-label="Previous week" onClick={() => move(-7)}><RefIcon name="chevron-left" size={18} /></button>
            <h2 className={s.dateTitle}>{`${fmt(weekStart, { month: 'short', day: 'numeric' })} – ${fmt(addDays(weekStart, 6), { month: 'short', day: 'numeric' })}`}</h2>
            <button type="button" className={s.roundBtn} aria-label="Next week" onClick={() => move(7)}><RefIcon name="chevron-right" size={18} /></button>
            <span className={s.dateTools}>
              <button type="button" className={s.todayPill} disabled={weekStart === today} onClick={toToday}>Today</button>
            </span>
          </div>
        )}
        <p className={s.ocZone} data-testid="zone-line">When a reservation is possible. Times are in your time zone ({zoneOffsetLabel(tz)}).</p>

        {cal.failed && <div className={s.errorPanel} role="alert"><strong>We could not load the calendar.</strong><button type="button" className={s.btn} onClick={cal.reload}>Try again</button></div>}
        {!cal.failed && !cal.ready && <Skeleton label="Loading the calendar" height={320} />}
        {!cal.failed && cal.ready && noUnits && <p className={s.muted} role="status">No equipment is open for reservations yet.</p>}

        {!cal.failed && cal.ready && !noUnits && phone && (
          <>
            <DateStrip days={Array.from({ length: 21 }, (_, i) => addDays(today, i - 7))} value={day} onChange={setDay} label="Pick a day" today={today} showToday
              renderDay={d => <><span className={ds.wd}>{fmt(d, { weekday: 'short' })}</span><b className={ds.num}>{fmt(d, { day: 'numeric' })}</b></>} />
            {(() => {
              const ws: IOpenWindow[] = windowsOf(day).filter(w => w.state !== 'past');
              if (ws.length === 0) { return <p className={s.muted} role="status">This day has passed.</p>; }
              return (
                <ul className={s.ocList} aria-label={long(day)} data-testid="open-day">
                  {ws.map((w, i) => (
                    <li key={i} data-state={w.state}>
                      <span className={s.ocDot} aria-hidden="true" />
                      <span className={s.ocText}><b>{w.text}</b>{w.detail && <small>{w.detail}</small>}</span>
                      {canReserve(w) && onBook && <button type="button" className={s.pillarLink} aria-label={label(day, w)} onClick={() => reserve(day, w)}>Reserve<RefIcon name="chevron-right" size={16} /></button>}
                    </li>
                  ))}
                </ul>
              );
            })()}
          </>
        )}

        {!cal.failed && cal.ready && !noUnits && !phone && (
          <div className={s.ocWeek} data-testid="open-week">
            <span className={s.ocCorner} aria-hidden="true" />
            {week.map(d => (
              <div key={d} className={s.ocHead} data-today={d === today ? 'on' : undefined} data-sel={d === day ? 'on' : undefined}>
                <small>{d === today ? 'TODAY' : fmt(d, { weekday: 'short' }).toUpperCase()}</small><b>{fmt(d, { day: 'numeric' })}</b>
              </div>
            ))}
            <div className={s.ocAxis} aria-hidden="true">{HOURS.map(h => <span key={h}>{h % 3 === 0 ? hourLabel(h) : ''}</span>)}</div>
            {week.map(d => <div key={d} className={s.ocCol} role="group" aria-label={long(d)}>{windowsOf(d).map((w, i) => block(d, w, i))}</div>)}
          </div>
        )}
    </div>
  );
}

type CalMode = 'availability' | 'calendar';
const MODE_KEY = 'avenue-opencal-mode';
const readMode = (): CalMode => { try { return window.localStorage.getItem(MODE_KEY) === 'calendar' ? 'calendar' : 'availability'; } catch { return 'availability'; } };

/** 1.17.34 (developer, 4 Dec): the page has two modes, one toggle at the top: Availability (free and busy in words) and Calendar (the earlier Month and Week views). The last choice is remembered on this device. */
export default function CalendarView(props: ICalendarViewProps): React.ReactElement {
  const [calView, setCalView] = React.useState<'month' | 'week'>('month');
  const [mode, setModeRaw] = React.useState<CalMode>(readMode);
  const setMode = (m: CalMode): void => { setModeRaw(m); try { window.localStorage.setItem(MODE_KEY, m); } catch { /* private mode: not remembered */ } };
  return (
    <section aria-label="Open calendar">
      <PageHead eyebrow={props.facility.title} title="Open calendar" />
      <div className={s.container}>
        <div className={`${s.row} ${s.ocToggle}`}>
          <div className={s.segmented} role="group" aria-label="Open calendar mode" data-testid="cal-mode">
            <button type="button" aria-pressed={mode === 'availability'} onClick={() => setMode('availability')}>Availability</button>
            <button type="button" aria-pressed={mode === 'calendar'} onClick={() => setMode('calendar')}>Calendar</button>
          </div>
          {mode === 'calendar' && (
            <div className={s.segmented} role="group" aria-label="Calendar view">
              <button type="button" aria-pressed={calView === 'month'} onClick={() => setCalView('month')}>Month</button>
              <button type="button" aria-pressed={calView === 'week'} onClick={() => setCalView('week')}>Week</button>
            </div>
          )}
        </div>
        {mode === 'availability' ? <AvailabilityPane {...props} /> : <ScheduleCalendar view={calView} source={props.source} facility={props.facility} resources={props.resources} onBook={props.onBook} />}
      </div>
    </section>
  );
}
