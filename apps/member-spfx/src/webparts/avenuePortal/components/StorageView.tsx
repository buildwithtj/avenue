import * as React from 'react';
import s from './Site.module.scss';
import { STORAGE_UNITS, type IMyStorageRequest, type StorageUnit } from '../../../avenue/contracts';
import { BUNDLE_NOTE, estimateUsd, itemLabel, portionsFor, STORAGE_CHARGE_NOTE, STORAGE_RULES, validateStorage } from '../../../avenue/storage';
import { RENTAL_PERIODS, money, type RentalPeriod, type StoragePortion } from '../../../avenue/storageRates';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { toast, celebrate } from './feedback';
import rx from './Ref.module.scss';
import { ModuleCard } from './RefUi';
import { WaveLoader } from './Loaders';
import StorageRates from './StorageRates';
import { Empty, RequestStatus, useLoad, LoadError } from './ui';

export interface IStorageViewProps { source: AvenueReadSource; facilityId: string }

// Storage rental request. Staff confirm availability and bill by hand; rates come from the one table in avenue/storageRates.ts.
export default function StorageView(props: IStorageViewProps): React.ReactElement {
  const { source, facilityId } = props;
  const mine = useLoad<IMyStorageRequest[]>(() => source.listMyStorageRequests(), [source]);
  const [item, setItem] = React.useState<StorageUnit | ''>('');
  const [portion, setPortion] = React.useState<StoragePortion | ''>('');
  const [period, setPeriod] = React.useState<RentalPeriod | ''>('');
  const [qty, setQty] = React.useState<string>('1');
  const [notes, setNotes] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  const input = { facilityId, item, portion, rentalPeriod: period, quantity: Number(qty), notes };
  const portions: StoragePortion[] = item ? portionsFor(item) : [];
  const est: number | undefined = estimateUsd(item, portion, period, Number(qty) || 0);
  const pickUnit = (u: StorageUnit | ''): void => { setItem(u); const p: StoragePortion[] = u ? portionsFor(u) : []; setPortion(p.length === 1 ? p[0] : ''); };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const errors: string[] = validateStorage(input);
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    setBusy(true); setError(undefined);
    source.submitStorageRequest(input, newSubmissionId('sto'))
      .then(() => { toast('Storage request sent.'); celebrate('Request sent'); setBusy(false); pickUnit(''); setPeriod(''); setQty('1'); setNotes(''); mine.reload(); })
      .catch((err: Error) => { setError(err.message); setBusy(false); });
  };

  return (
    <section className={s.nm} aria-label="Storage request">
      <ModuleCard ariaLabel="New storage request">
        <p className={rx['module-lede']}>{BUNDLE_NOTE} {STORAGE_RULES}</p>
      <form className={s.nmForm} onSubmit={submit}>
        <label>Unit
          <select value={item} onChange={e => pickUnit(e.target.value as StorageUnit | '')}>
            <option value="">Choose…</option>
            {STORAGE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label>Portion
          <select value={portion} disabled={!item} onChange={e => setPortion(e.target.value as StoragePortion | '')}>
            <option value="">{item ? 'Choose…' : 'Choose a unit first'}</option>
            {portions.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Rental Period
          <select value={period} onChange={e => setPeriod(e.target.value as RentalPeriod | '')}>
            <option value="">Choose…</option>
            {RENTAL_PERIODS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Quantity<input type="number" inputMode="numeric" min={1} max={20} value={qty} onChange={e => setQty(e.target.value)} /></label>
        <label className={s.cwWide}>Notes (optional)<textarea rows={3} value={notes} maxLength={1000} onChange={e => setNotes(e.target.value)} /></label>
        <div className={`${s.nmQuote} ${s.cwWide}`} aria-live="polite">
          {est === undefined ? <p>Choose a unit, portion and rental period to see the estimate.</p>
            : <><p><strong>About {money(est)}</strong> {period.toLowerCase()} for {Number(qty) || 0}.</p><p>{STORAGE_CHARGE_NOTE}</p></>}
        </div>
        {error && <p className={s.cwErr} role="alert">{error}</p>}
        <div className={s.cwActions}><button type="submit" className={s.cwYes} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : 'Send Request'}</button></div>
      </form>
      </ModuleCard>
      <ModuleCard title="Storage Rates"><StorageRates /></ModuleCard>
      <ModuleCard title="Your Requests">
      <LoadError error={mine.error} what="your storage requests" onRetry={mine.reload} />
      {mine.data && mine.data.length === 0 && <Empty>No storage requests yet.</Empty>}
      <ul className={s.nmList}>
        {(mine.data || []).map(r => (
          <li key={r.id} className={s.nmItem}>
            <strong>{itemLabel(r.item)} × {r.quantity}</strong>{r.notes && <small>{r.notes}</small>}
            <RequestStatus outcome={r.outcome} reply={r.reply} />
          </li>
        ))}
      </ul>
      </ModuleCard>
    </section>
  );
}
