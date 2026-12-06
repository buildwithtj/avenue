import * as React from 'react';
import s from './Site.module.scss';
import rv from './Reservation.module.scss';
import { WaveLoader } from './Loaders';
import {
  type IAddOnLine, type IAllowance, additionalHoursText, addOnsTotalUsd, allowanceBarText, allowanceFill, hoursText, kitchenChargeUsd, orderTotalUsd
} from '../../../avenue/bookingFlow';
import { money } from '../../../avenue/storageRates';

export interface IReservationSummaryProps {
  /** Reservation type, e.g. "Cook Station". */
  kindTitle: string;
  /** Requested resources; `included` ones (prep tables, the refrigerator) come with the reservation and are tagged, not charged. */
  resources: { id: string; label: string; included?: boolean }[];
  dayText: string;
  timeText: string;
  hours: number;
  /** Time zone lines (device zone, kitchen clock). */
  zone?: React.ReactNode;
  /** Absent until the membership is read. */
  allowance?: IAllowance;
  /** "this month", "in January". */
  monthText?: string;
  extraHourRate?: number;
  addOns: IAddOnLine[];
  /** The type has the Add-Ons step (the Annual Food Safety Inspection does not). */
  addOnsOffered: boolean;
  onEditReservation: () => void;
  onEditAddOns: () => void;
  onBack: () => void;
  onConfirm: () => void;
  sending: boolean;
  canConfirm: boolean;
  /** Notes and problems shown under the cards. */
  children?: React.ReactNode;
}

/**
 * Step 4 "Reservation Summary" (client mock-up, 5 Dec 2026, Part 2 sec. 2.7), our design with the client's fields: the Kitchen
 * Reservation with the Member Hours Allowance (four figures and a bar, all computed), the Kitchen Charge, the Paid Storage Add-Ons
 * table and the Order Summary. Included resources are listed apart from the billable charges.
 */
export function ReservationSummary(props: IReservationSummaryProps): React.ReactElement {
  const a: IAllowance | undefined = props.allowance;
  const kitchenUsd: number | undefined = a ? kitchenChargeUsd(a, props.extraHourRate) : undefined;
  const addOnsUsd: number = addOnsTotalUsd(props.addOns);
  const over: boolean = !!a && a.additional > 0;
  const figures: [string, number][] = a ? [['Total Monthly Allowance', a.allowance], ['Hours Used', a.used], ['This Reservation', a.thisReservation], ['Hours Remaining', a.remaining]] : [];
  return (
    <section aria-label="Reservation Summary" data-testid="reservation-summary" className={rv.step}>
      <div>
        <h2 className={rv.title}>Reservation Summary</h2>
        <p className={rv.lead}>Review your reservation details, selected add-ons and total before confirming.</p>
      </div>
      <div className={rv.summary}>
        <div className={rv.mainCol}>
          <section className={rv.card} aria-label="Kitchen Reservation" data-testid="kitchen-reservation">
            <div className={rv.cardHead}><h3>Kitchen Reservation</h3><button type="button" className={s.linkBtn} onClick={props.onEditReservation}>Edit Reservation</button></div>
            <dl className={rv.facts}>
              <div><dt>Resource</dt><dd>{props.kindTitle}</dd></div>
              <div><dt>Date</dt><dd>{props.dayText}</dd></div>
              <div><dt>Time</dt><dd>{props.timeText}</dd></div>
              <div><dt>Hours</dt><dd>{hoursText(props.hours)}</dd></div>
            </dl>
            {props.zone}
            {props.resources.length > 0 && (
              <ul className={rv.resList} aria-label="Reserved Resources">
                {props.resources.map(x => <li key={x.id}><span>{x.label}</span>{x.included && <em className={rv.tag}>Included</em>}</li>)}
              </ul>
            )}
            {a && (
              <div className={rv.allow} data-testid="allowance">
                <h4>Member Hours Allowance</h4>
                <p className={rv.note}>{`Your monthly kitchen use allowance${props.monthText ? ` (${props.monthText})` : ''}.`}</p>
                <dl className={rv.figs}>{figures.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{hoursText(v)}</dd></div>)}</dl>
                <p className={rv.barText} data-testid="allowance-bar">{allowanceBarText(a)}</p>
                <div className={rv.bar} data-over={over ? '1' : undefined} role="img" aria-label={allowanceBarText(a)}><i style={{ transform: `scaleX(${allowanceFill(a)})` }} /></div>
              </div>
            )}
            {a && !over && <p className={rv.rowLine} data-testid="kitchen-charge"><strong>Kitchen Charge</strong><b>{money(0)}</b></p>}
            {a && over && <p className={rv.rowLine} data-testid="additional-hours"><strong>Additional Hours</strong><span>{additionalHoursText(a, props.extraHourRate)}</span></p>}
          </section>

          {props.addOnsOffered && (
            <section className={rv.card} aria-label="Paid Storage Add-Ons" data-testid="summary-add-ons">
              <div className={rv.cardHead}><h3>Paid Storage Add-Ons</h3><button type="button" className={s.linkBtn} onClick={props.onEditAddOns}>Edit Add-Ons</button></div>
              {props.addOns.length === 0 ? <p className={rv.note}>No paid storage add-ons selected.</p> : (
                <div className={rv.tableWrap}>
                  <table className={rv.addTable}>
                    <thead><tr><th>Resource</th><th>Rental Period</th><th className={rv.num}>Quantity</th><th className={rv.num}>Unit Rate</th><th className={rv.num}>Subtotal</th></tr></thead>
                    <tbody>{props.addOns.map(l => (
                      <tr key={l.rate.id}><td>{l.label}</td><td>{l.period}</td><td className={rv.num}>{l.quantity}</td><td className={rv.num}>{money(l.unitUsd)}</td><td className={rv.num}><b>{money(l.subtotalUsd)}</b></td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {props.children}
        </div>

        <aside className={rv.card} aria-label="Order Summary" data-testid="order-summary">
          <div className={rv.cardHead}><h3>Order Summary</h3></div>
          <div className={rv.order}>
            {kitchenUsd !== undefined && <p className={rv.rowLine}><span>Kitchen Reservation{over ? ' (estimate)' : ''}</span><b>{money(kitchenUsd)}</b></p>}
            {props.addOnsOffered && <p className={rv.rowLine}><span>Paid Storage Add-Ons</span><b>{money(addOnsUsd)}</b></p>}
          </div>
          <p className={rv.total}><span>Total</span><b data-testid="order-total">{money(orderTotalUsd(kitchenUsd, props.addOns))}</b></p>
          {(over || addOnsUsd > 0) && <p className={rv.note}>Charges appear on your monthly invoice.</p>}
          {a && (
            <div className={rv.hoursList}>
              <h4>Member Hours Summary</h4>
              <dl>{figures.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{hoursText(v)}</dd></div>)}</dl>
            </div>
          )}
        </aside>
      </div>
      <div className={rv.actions}>
        <button type="button" className={s.btn} onClick={props.onBack} disabled={props.sending}>Back</button>
        <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={props.onConfirm} disabled={props.sending || !props.canConfirm}>{props.sending ? <><WaveLoader />Sending…</> : 'Confirm Reservation'}</button>
      </div>
    </section>
  );
}
