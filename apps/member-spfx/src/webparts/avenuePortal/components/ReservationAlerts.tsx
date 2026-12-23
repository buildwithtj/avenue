import * as React from 'react';
import s from './Site.module.scss';
import type { AlertAction, IReservationAlert } from '../../../avenue/reservationAlerts';
import { RefIcon } from './RefUi';

export interface IReservationAlertsProps {
  alerts: IReservationAlert[];
  /** Runs the in-portal route for a button. */
  onAction: (alert: IReservationAlert, action: AlertAction) => void;
}

/** The reservation alerts as notices: one flat list, the client's wording, the same buttons as the e-mail (P2-172).
 *  Compact (developer, 8 Dec 2026): the title and the first paragraph show; the rest of the client's wording sits under Details, nothing removed. */
export function ReservationAlerts(props: IReservationAlertsProps): React.ReactElement {
  if (props.alerts.length === 0) { return <></>; }
  return (
    <section aria-label="Reservation alerts" className={s.resAlerts} data-testid="reservation-alerts">
      {props.alerts.map(a => (
        <article key={a.key} className={s.resAlert} data-alert={a.kind}>
          <i aria-hidden="true"><RefIcon name="bell" size={20} /></i>
          <div className={s.resAlertText}>
            <h3>{a.title}</h3>
            {a.paragraphs.length > 0 && <p>{a.paragraphs[0]}</p>}
            {a.paragraphs.length > 1 && (
              <details className={s.resAlertMore}>
                <summary>Details</summary>
                {a.paragraphs.slice(1).map((p, i) => <p key={i}>{p}</p>)}
              </details>
            )}
          </div>
          {a.actions.length > 0 && <div className={s.resAlertActs}>{a.actions.map(x => <button key={x.action} type="button" className={s.btn} onClick={() => props.onAction(a, x.action)}>{x.label}</button>)}</div>}
        </article>
      ))}
    </section>
  );
}
