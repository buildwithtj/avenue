import * as React from 'react';
import s from './Site.module.scss';
import rv from './Reservation.module.scss';
import { WaveLoader } from './Loaders';
import { RefIcon } from './RefUi';
import {
  type IAddOnLine, type IAllowance, additionalHoursText, addOnsTotalUsd, allowanceBarText, allowanceFill, hoursText, kitchenChargeUsd, orderTotalUsd
} from '../../../avenue/bookingFlow';
import { money } from '../../../avenue/storageRates';
import type { IResource } from '../../../avenue/contracts';
import { EquipmentArt } from './EquipmentArt';

export interface ISummaryRow { id: string; label: string; included?: boolean; unit?: IResource; hint?: string }
/** A category of the summary and sent screens, laid out like Reservation Details: a clear heading, one row with a photo per item. */
export function SummaryRows(props: { head: string; rows: ISummaryRow[] }): React.ReactElement {
  return props.rows.length === 0 ? <></> : (
    <>
      <h3 className={rv.cat}>{props.head}</h3>
      <ul className={s.mbdEq} aria-label={props.head}>
        {props.rows.map(x => <li key={x.id}><span className={s.mbdEqText}><b>{x.label}</b></span><EquipmentArt unit={x.unit} hint={x.hint || x.id} size="md" /></li>)}
      </ul>
    </>
  );
}

export interface IReservationSummaryProps {
  /** Reservation type, e.g. "Cook Station". */
  kindTitle: string;
  /** Requested resources; `included` ones (prep tables, the refrigerator) come with the reservation and are listed last. */
  resources: ISummaryRow[];
  dayText: string;
  timeText: string;
  hours: number;
  /** The plan or the hours used could not be read: said so, with a retry, and no total. */
  hoursUnknown?: boolean;
  onRetryHours?: () => void;
  /** Absent until the membership is read. */
  allowance?: IAllowance;
  /** "this month", "in January". */
  monthText?: string;
  /** "December 2026": the month of the allowance, shown in the ⓘ beside it. */
  monthLabel?: string;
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
  /** Why Confirm is not available yet, in a few words. */
  why?: string;
  /** Cancellation terms, shown above Confirm. */
  foot?: string;
  /** Notes and problems shown under the cards. */
  children?: React.ReactNode;
}

export interface IFactsProps { kindTitle: string; dayText: string; timeText: string; hours: number }
/** Resource, Date, Time, Hours of this reservation: used by the Summary step and the Add-Ons card. */
export function ReservationFacts(props: IFactsProps): React.ReactElement {
  return (
    <dl className={rv.facts}>
      <div><dt>Resource</dt><dd>{props.kindTitle}</dd></div>
      <div><dt>Date</dt><dd>{props.dayText}</dd></div>
      <div><dt>Time</dt><dd>{props.timeText}</dd></div>
      <div><dt>Hours</dt><dd>{hoursText(props.hours)}</dd></div>
    </dl>
  );
}

export interface IOrderSummaryProps {
  kitchenUsd?: number;
  over: boolean;
  addOns: IAddOnLine[];
  addOnsOffered: boolean;
  /** Member Hours Summary figures (Summary step). */
  figures?: [string, number][];
  /** Add-Ons step: the card is the "Reservation Summary" with the facts above a "Charges" block that lists each add-on. */
  facts?: IFactsProps;
  hoursUnknown?: boolean;
}
/** The right-hand card of the Summary step (Order Summary) and of the Add-Ons step (Reservation Summary with Charges). */
export function OrderSummary(props: IOrderSummaryProps): React.ReactElement {
  const addOnsUsd: number = addOnsTotalUsd(props.addOns);
  const f: IFactsProps | undefined = props.facts;
  const addOnsCard: boolean = !!f;
  return (
    <aside className={rv.card} aria-label={f ? 'Reservation Summary' : 'Order Summary'} data-testid={f ? 'addons-summary' : 'order-summary'}>
      <div className={rv.cardHead}><h3>{f ? 'Reservation Summary' : 'Order Summary'}</h3></div>
      {f && <ReservationFacts {...f} />}
      {f && <h4 className={rv.subHead}>Charges</h4>}
      <div className={rv.order}>
        {props.kitchenUsd !== undefined && <p className={rv.rowLine}><span>Kitchen Reservation{props.over ? ' (estimate)' : ''}</span><b>{money(props.kitchenUsd)}</b></p>}
        {addOnsCard
          ? props.addOns.map(l => <p key={l.rate.id} className={rv.rowLine}><span>{`${l.label}, ${l.period}${l.quantity > 1 ? ` x ${l.quantity}` : ''}`}</span><b>{money(l.subtotalUsd)}</b></p>)
          : props.addOnsOffered && <p className={rv.rowLine}><span>Paid Add-Ons (Optional)</span><b>{money(addOnsUsd)}</b></p>}
      </div>
      {props.hoursUnknown
        ? <p className={rv.note} role="status">The total is not shown: we could not check your plan hours.</p>
        : <p className={rv.total}><span>Total</span><b data-testid="order-total">{money(orderTotalUsd(props.kitchenUsd, props.addOns))}</b></p>}
      {(props.over || addOnsUsd > 0) && <p className={rv.note}>Charges appear on your monthly invoice.</p>}
      {props.figures && props.figures.length > 0 && (
        <div className={rv.hoursList}>
          <h4>Member Hours Summary</h4>
          <dl>{props.figures.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{hoursText(v)}</dd></div>)}</dl>
        </div>
      )}
    </aside>
  );
}

/**
 * Step 4 "Reservation Summary" (client mock-up, 5 Dec 2026, Part 2 sec. 2.7), our design with the client's fields: the Kitchen
 * Reservation with the Member Hours Allowance (four figures and a bar, all computed), the Kitchen Charge, the Paid Storage Add-Ons
 * table and the Order Summary. Included resources are listed apart from the billable charges.
 */
export function ReservationSummary(props: IReservationSummaryProps): React.ReactElement {
  const a: IAllowance | undefined = props.allowance;
  const kitchenUsd: number | undefined = a ? kitchenChargeUsd(a, props.extraHourRate) : undefined;
  const over: boolean = !!a && a.additional > 0;
  const addOnsUsd: number = addOnsTotalUsd(props.addOns);
  // Order (client, 24 Dec 2026): hours, the paid storage fee, Requested Equipment, Paid Add-Ons, Included.
  const card = (head: string, rows: ISummaryRow[]): React.ReactNode => rows.length > 0 && <section className={rv.card}><SummaryRows head={head} rows={rows} /></section>;
  const figures: [string, number][] = a ? [['Total Monthly Allowance', a.allowance], ['Hours Used', a.used], ['This Reservation', a.thisReservation], ['Hours Remaining', a.remaining]] : [];
  return (
    <section aria-label="Reservation Summary" data-testid="reservation-summary" className={rv.step}>
      <div>
        <h2 className={rv.title}>Reservation Summary</h2>
      </div>
      <div className={rv.summary}>
        <div className={rv.mainCol}>
          <section className={rv.card} aria-label="Kitchen Reservation" data-testid="kitchen-reservation">
            <div className={rv.cardHead}><h3>Kitchen Reservation</h3><button type="button" className={s.linkBtn} onClick={props.onEditReservation}>Edit Reservation</button></div>
            {props.hoursUnknown && <p className={rv.note} role="alert">We could not check your plan hours. {props.onRetryHours && <button type="button" className={s.linkBtn} onClick={props.onRetryHours}>Try Again</button>}</p>}
            {a && (
              <div className={rv.allow} data-testid="allowance">
                <h4>Member Hours Allowance</h4>
                <p className={rv.note}>Your monthly kitchen use allowance for this membership.{props.monthLabel || props.monthText ? <span className={rv.info} role="img" aria-label={props.monthLabel || props.monthText} title={props.monthLabel || props.monthText}><RefIcon name="info" size={16} /></span> : null}</p>
                <dl className={rv.figs}>{figures.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{`${Math.round(v * 100) / 100} h`}</dd></div>)}</dl>
                <p className={rv.barText} data-testid="allowance-bar">{allowanceBarText(a)}</p>
                <div className={rv.bar} data-over={over ? '1' : undefined} role="img" aria-label={allowanceBarText(a)}><i style={{ transform: `scaleX(${allowanceFill(a)})` }} /></div>
              </div>
            )}
            {a && !over && <p className={rv.rowLine} data-testid="kitchen-charge"><strong>Kitchen Charge</strong><b>{money(0)}</b></p>}
            {a && over && <p className={rv.rowLine} data-testid="additional-hours"><strong>Additional Hours</strong><span>{additionalHoursText(a, props.extraHourRate)}</span></p>}
            {addOnsUsd > 0 && <p className={rv.fee} data-testid="storage-fee"><span>Paid Storage Fee</span><b>{money(addOnsUsd)}</b></p>}
            <ReservationFacts kindTitle={props.kindTitle} dayText={props.dayText} timeText={props.timeText} hours={props.hours} />
          </section>

          {card('Requested Equipment', props.resources.filter(x => !x.included))}
          {props.addOnsOffered && (
            <section className={rv.card} aria-label="Paid Add-Ons (Optional)" data-testid="summary-add-ons">
              <div className={rv.cardHead}><h3 className={rv.cat}>Paid Add-Ons <em>(Optional)</em></h3><button type="button" className={s.linkBtn} onClick={props.onEditAddOns}>Edit Add-Ons</button></div>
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
          {card('Included', props.resources.filter(x => x.included))}

          {props.children}
        </div>

        <OrderSummary hoursUnknown={props.hoursUnknown} kitchenUsd={kitchenUsd} over={over} addOns={props.addOns} addOnsOffered={props.addOnsOffered} />
      </div>
      <div className={rv.stickyBar} data-testid="step-bar">
        {props.foot && <p className={rv.foot}>{props.foot}</p>}
        {props.why && !props.canConfirm && <p className={rv.why} role="status">{props.why}</p>}
        <div className={rv.actions}>
          <button type="button" className={s.btn} onClick={props.onBack} disabled={props.sending}>Back</button>
          <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={props.onConfirm} disabled={props.sending || !props.canConfirm}>{props.sending ? <><WaveLoader />Sending…</> : 'Confirm Reservation'}</button>
        </div>
      </div>
    </section>
  );
}
