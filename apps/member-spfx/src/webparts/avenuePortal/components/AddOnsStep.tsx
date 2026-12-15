import * as React from 'react';
import s from './Site.module.scss';
import rv from './Reservation.module.scss';
import { RefIcon, Segmented } from './RefUi';
import { Sheet } from './Sheet';
import { OrderSummary, type IFactsProps } from './ReservationSummary';
import { type IAddOnPick, addOnLines } from '../../../avenue/bookingFlow';
import { ADD_ONS_STORAGE_NOTICE } from '../../../avenue/copy';
import { type IStorageRate, type RentalPeriod, RENTAL_PERIODS, STORAGE_RATES, money, rateLabel } from '../../../avenue/storageRates';

type Tab = 'Storage' | 'Equipment' | 'Services';
const TABS: Tab[] = ['Storage', 'Equipment', 'Services'];
const GROUPS: IStorageRate['group'][] = ['Refrigerator', 'Freezer', 'Dry Storage'];
const MAX_QTY: number = 20; // the storage request list accepts 1 to 20 (validateStorage)

export interface IAddOnsStepProps {
  picks: IAddOnPick[];
  onChange: (picks: IAddOnPick[]) => void;
  onBack: () => void;
  onContinue: () => void;
  /** This reservation, shown in the right-hand Reservation Summary card (below on a phone). */
  facts?: IFactsProps;
  /** Kitchen charge of this reservation (0 when inside the allowance). */
  kitchenUsd?: number;
  over?: boolean;
}

/** Short ⓘ text for a storage unit: what it is and how many the facility has. */
export const rateTip = (x: IStorageRate): string => `${x.portion} of a ${x.unit}. The facility has ${x.count}. Monthly ${money(x.usd.Monthly)}, Weekly ${money(x.usd.Weekly)}, Daily ${money(x.usd.Daily)}.`;

/**
 * Step 3 "Add Paid Add-Ons (Optional)" (client mock-up, 5 Dec 2026, Part 2 sec. 2.6): tabs Storage / Equipment / Services; each storage
 * unit with a checkbox, an ⓘ, a Rental Period select showing the price, and a quantity; "View All Add-Ons & Rates" opens the rates.
 * Picking a period ticks the unit; ticking a unit with no period takes Monthly. Nothing is charged here: staff bill by hand.
 */
export function AddOnsStep(props: IAddOnsStepProps): React.ReactElement {
  const { picks, onChange } = props;
  const [tab, setTab] = React.useState<Tab>('Storage');
  const [rates, setRates] = React.useState<boolean>(false);
  const pickOf = (id: string): IAddOnPick | undefined => picks.filter(p => p.rateId === id)[0];
  const put = (id: string, p: IAddOnPick | undefined): void => onChange(picks.filter(x => x.rateId !== id).concat(p ? [p] : []));
  const lines = addOnLines(picks);
  const notice = ADD_ONS_STORAGE_NOTICE;

  const row = (x: IStorageRate): React.ReactElement => {
    const p: IAddOnPick | undefined = pickOf(x.id);
    const label: string = rateLabel(x);
    const cid: string = `ao-${x.id.replace(/[^a-z0-9-]/g, '-')}`;
    return (
      <li key={x.id} className={rv.item} data-rate={x.id}>
        <span className={rv.check}><input id={cid} type="checkbox" checked={!!p} onChange={e => put(x.id, e.target.checked ? { rateId: x.id, period: 'Monthly', quantity: 1 } : undefined)} /></span>
        <span className={rv.itemText}>
          <label htmlFor={cid}>{label}<span className={rv.info} role="img" aria-label={rateTip(x)} title={rateTip(x)}><RefIcon name="info" size={16} /></span></label>
        </span>
        <b className={rv.price}>{p ? money(x.usd[p.period] * p.quantity) : '–'}</b>
        <span className={rv.itemCtl}>
          <select className={rv.select} aria-label={`Rental Period for ${label}`} value={p ? p.period : ''}
            onChange={e => { const v = e.target.value as RentalPeriod | ''; put(x.id, v ? { rateId: x.id, period: v, quantity: p ? p.quantity : 1 } : undefined); }}>
            <option value="">Select Rental Period</option>
            {RENTAL_PERIODS.map(r => <option key={r} value={r}>{`${r} – ${money(x.usd[r])}`}</option>)}
          </select>
          {p && (
            <span className={rv.qty} role="group" aria-label={`Quantity for ${label}`}>
              <span>Quantity</span>
              <button type="button" className={s.iconBtn} aria-label="Fewer" disabled={p.quantity <= 1} onClick={() => put(x.id, { ...p, quantity: p.quantity - 1 })}>−</button>
              <b aria-live="polite">{p.quantity}</b>
              <button type="button" className={s.iconBtn} aria-label="More" disabled={p.quantity >= MAX_QTY} onClick={() => put(x.id, { ...p, quantity: p.quantity + 1 })}>+</button>
            </span>
          )}
        </span>
      </li>
    );
  };

  return (
    <section className={rv.step} aria-label="Add-Ons" data-testid="add-ons">
      <div className={rv.summary}>
      <div className={rv.card}>
        <div className={rv.cardHead}><h2>Add Paid Add-Ons <em>(Optional)</em></h2></div>
        <Segmented<Tab> className={rv.tabs} label="Add-On type" value={tab} onChange={setTab} items={TABS.map(t => ({ key: t, label: t }))} />
        {tab === 'Storage' ? GROUPS.map(g => (
          <div key={g}>
            <p className={rv.group}>{g}</p>
            <ul className={rv.items}>{STORAGE_RATES.filter(x => x.group === g).map(row)}</ul>
          </div>
        )) : <p className={rv.empty}>{tab === 'Equipment' ? 'No paid equipment add-ons are offered yet.' : 'No paid services are offered yet.'}</p>}
        <div className={rv.rateLink}><button type="button" className={s.linkBtn} onClick={() => setRates(true)}>View All Add-Ons & Rates</button></div>
        <section className={rv.notice} aria-label={notice.heading}>
          <h4>{notice.heading}</h4>
          {notice.lines.map((l, i) => <p key={i}>{l}</p>)}
        </section>
      </div>
      {props.facts && <OrderSummary facts={props.facts} kitchenUsd={props.kitchenUsd || 0} over={!!props.over} addOns={lines} addOnsOffered />}
      </div>
      <div className={rv.stickyBar} data-testid="step-bar">
        <div className={rv.actions}>
          <button type="button" className={s.btn} onClick={props.onBack}>Back</button>
          <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={props.onContinue}>Continue to Summary</button>
        </div>
      </div>
      {rates && (
        <Sheet title="All Add-Ons & Rates" side="center" onClose={() => setRates(false)}>
          <div className={rv.ratesWrap}>
            <table className={rv.rates} data-testid="rates">
              <thead><tr><th>Resource</th><th>Portion</th>{RENTAL_PERIODS.map(r => <th key={r} className={rv.num}>{r}</th>)}</tr></thead>
              <tbody>{STORAGE_RATES.map(x => <tr key={x.id}><td>{x.unit}</td><td>{x.portion}</td>{RENTAL_PERIODS.map(r => <td key={r} className={rv.num}>{money(x.usd[r])}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Sheet>
      )}
    </section>
  );
}
