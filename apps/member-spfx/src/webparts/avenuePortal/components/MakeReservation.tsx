import * as React from 'react';
import s from './Site.module.scss';

/**
 * Calendar day details (client, 5 Dec 2026): after the day's reservations, one "Make a Reservation" button that opens Reservations on this
 * day (device clock). A day that has passed says so instead of offering it. `startMin` is passed only when a time was chosen.
 */
export function MakeReservation(props: { day: string; today: string; label: string; onBook?: (day: string, startMin?: number) => void; startMin?: number }): React.ReactElement | undefined {
  const { day, today, onBook } = props;
  if (day < today) { return <p className={s.muted} role="status">This day has passed.</p>; }
  if (!onBook) { return undefined; }
  return <button type="button" className={`${s.btn} ${s.btnCitrus}`} data-testid="make-reservation" aria-label={`Make a Reservation on ${props.label}`} onClick={() => onBook(day, props.startMin)}>Make a Reservation</button>;
}
