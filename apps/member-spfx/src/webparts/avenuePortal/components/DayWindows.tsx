import * as React from 'react';
import { RefIcon } from './RefUi';
import s from './Site.module.scss';
import { buildBusyMap } from '../../../avenue/availability';
import { zonedToUtc } from '../../../avenue/calendar';
import type { ICalendarEntry, IFacility, IResource } from '../../../avenue/contracts';
import { openWindows, type IOpenWindow } from '../../../avenue/ui-view';

/**
 * 1.17.34: one day's windows in words (Free / Busy / Private event), the same list as the Open calendar on a phone. Used under the Month and
 * Week views of the Calendar tab. Free time is a Reserve link that opens Reservations on this day and start (device clock); busy time shows no name.
 */
export function DayWindows(props: { entries: ICalendarEntry[]; resources: IResource[]; facility: IFacility; day: string; tz: string; label: string; onBook?: (day: string, startMin: number) => void }): React.ReactElement {
  const { entries, resources, facility, day, tz, onBook } = props;
  const busy = React.useMemo(() => buildBusyMap(entries, undefined, (facility.earlyEntryMinutes || 0) + (facility.cleanupMinutes || 0)), [entries, facility.earlyEntryMinutes, facility.cleanupMinutes]);
  const ws: IOpenWindow[] = openWindows(resources, busy, day, tz, Date.now()).filter(w => w.state !== 'past');
  if (ws.length === 0) { return <p className={s.muted} role="status">This day has passed.</p>; }
  return (
    <ul className={s.ocList} aria-label={props.label} data-testid="day-windows">
      {ws.map((w, i) => {
        const can: boolean = (w.state === 'free' || w.state === 'part') && !!onBook;
        const lab = `${props.label}: ${w.text}${can ? '. Make a reservation' : ''}`;
        return (
          <li key={i} data-state={w.state}>
            <span className={s.ocDot} aria-hidden="true" />
            <span className={s.ocText}><b>{w.text}</b>{w.detail && <small>{w.detail}</small>}</span>
            {can && <button type="button" className={s.pillarLink} aria-label={lab} onClick={() => onBook && onBook(day, Math.round((w.startMs - Date.parse(zonedToUtc(day, '00:00', tz))) / 60000))}>Reserve<RefIcon name="chevron-right" size={16} /></button>}
          </li>
        );
      })}
    </ul>
  );
}
