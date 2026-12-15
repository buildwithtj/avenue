import * as React from 'react';
import { PageHead, Segmented } from './RefUi';
import s from './Site.module.scss';
import type { IFacility, IResource } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import ScheduleCalendar from './ScheduleCalendar';

export interface ICalendarViewProps {
  source: AvenueReadSource;
  facility: IFacility;
  resources: IResource[];
  /** Day to open on (YYYY-MM-DD, device clock), e.g. a Home "This week" tile. */
  initialDay?: string;
  /** Opens Reservations on this day (and start, minutes after midnight, when one was chosen). Absent: no Make a Reservation button. */
  onBook?: (day: string, startMin?: number) => void;
}

/**
 * Calendar (client, 5 Dec 2026): Month and Week only. The Availability view is gone (it repeated the week view); a day's details show only its
 * reservations and a Make a Reservation button. The last Month / Week choice is not remembered: Month is the client's favourite.
 */
export default function CalendarView(props: ICalendarViewProps): React.ReactElement {
  const [calView, setCalView] = React.useState<'month' | 'week'>('month');
  return (
    <section aria-label="Calendar">
      <PageHead eyebrow={props.facility.title} title="Calendar" />
      <div className={s.container}>
        <div className={`${s.row} ${s.ocToggle}`}>
          <Segmented<'month' | 'week'> label="Calendar view" value={calView} onChange={setCalView} items={[{ key: 'month', label: 'Month' }, { key: 'week', label: 'Week' }]} />
        </div>
        <ScheduleCalendar view={calView} source={props.source} facility={props.facility} resources={props.resources} initialDay={props.initialDay} onBook={props.onBook} />
      </div>
    </section>
  );
}
