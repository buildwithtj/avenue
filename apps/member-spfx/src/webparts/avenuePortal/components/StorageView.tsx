import * as React from 'react';
import s from './Site.module.scss';
import { STORAGE_UNITS, type IMyRequest, type IMyStorageRequest, type StorageUnit } from '../../../avenue/contracts';
import { BUNDLE_NOTE, estimateUsd, itemLabel, portionsFor, STORAGE_CHARGE_NOTE, STORAGE_RULES, validateStorage } from '../../../avenue/storage';
import { RENTAL_PERIODS, money, type RentalPeriod, type StoragePortion } from '../../../avenue/storageRates';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { toast, celebrate } from './feedback';
import rx from './Ref.module.scss';
import { ModuleCard } from './RefUi';
import { Skeleton, WaveLoader } from './Loaders';
import { GuidelinesSheet } from './GuidelinesSheet';
import { useSize } from './motion';
import StorageRates from './StorageRates';
import { Empty, formatWhen, useFresh, useLoad, LoadError } from './ui';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IStorageViewProps { source: AvenueReadSource; facilityId: string; /** The facility's zone (client, 24 Dec 2026: Eastern time). */ timeZone: string }

/**
 * What a request's Notes say to the member (developer, 9 Dec 2026): never a request id. A paid add-on's notes start
 * "Paid add-on for reservation <id>: ..." (bookingFlow.addOnStorageInput, kept for staff); the member sees the reservation's day and
 * time instead ("For a reservation" when it cannot be found), then the add-on line.
 */
export function storageNoteLines(notes: string | undefined, reservations: IMyRequest[], timeZone: string): string[] {
  const n: string = (notes || '').trim();
  const m: RegExpExecArray | null = /^Paid add-on for reservation (\S+?):\s*([\s\S]*)$/.exec(n);
  if (!m) { return n ? [n] : []; }
  const r: IMyRequest | undefined = reservations.filter(x => x.requestId === m[1])[0];
  return [r ? `For your reservation on ${formatWhen(r.startUtc, r.endUtc, timeZone)}` : 'For a reservation'].concat(m[2].trim() ? [m[2].trim()] : []);
}

/** The decision flow always writes a monthly amount; a weekly or daily request says its own period. */
export const storageReply = (r: { reply?: string; rentalPeriod?: string }): string => {
  const per: string | undefined = { Weekly: 'a week', Daily: 'a day' }[r.rentalPeriod || ''];
  return per ? (r.reply || '').replace(/^(Approved at \$[\d.,]+) a month\b/, `$1 ${per}`).replace('Monthly amount:', `${r.rentalPeriod} amount:`) : r.reply || '';
};

/** The flow's Outcome is "Word · explanation": the row keeps the word; the explanation is said once above the list. */
export function storageOutcome(outcome: string | undefined): { word: string; tone: 'ok' | 'wait' | 'bad'; detail?: string } {
  const parts: string[] = (outcome || '').split(' · ').map(x => x.trim()).filter(Boolean);
  const word: string = parts.length ? parts[0].replace(/[.\s]+$/, '') : 'Waiting for Flavors Culinary Hub | Hyattsville';
  const tone = /^(Approved|Confirmed|Booked|Ready)/i.test(word) ? 'ok' as const : /^(Declined|Not |Refused|Cancel)/i.test(word) ? 'bad' as const : 'wait' as const;
  return { word, tone, detail: parts.length > 1 ? parts.slice(1).join(', ').replace(/[.\s]*$/, '.') : undefined };
}

// Storage rental request. Staff confirm availability and bill by hand; rates come from the one table in avenue/storageRates.ts.
export default function StorageView(props: IStorageViewProps): React.ReactElement {
  const { source, facilityId } = props;
  const mine = useLoad<IMyStorageRequest[]>(() => source.listMyStorageRequests(), [source]);
  useFresh('storage', mine.reload);
  // Only to name the reservation an add-on belongs to; a failed read says "For a reservation".
  const reservations = useLoad<IMyRequest[]>(() => typeof source.listMyRequests === 'function' ? source.listMyRequests().catch((): IMyRequest[] => []) : Promise.resolve([]), [source]);
  const tz: string = props.timeZone;
  const [item, setItem] = React.useState<StorageUnit | ''>('');
  const [portion, setPortion] = React.useState<StoragePortion | ''>('');
  const [period, setPeriod] = React.useState<RentalPeriod | ''>('');
  const [qty, setQty] = React.useState<string>('1');
  const [notes, setNotes] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  const [agreeing, setAgreeing] = React.useState<boolean>(false);
  const size = useSize();
  const input = { facilityId, item, portion, rentalPeriod: period, quantity: Number(qty), notes };
  const portions: StoragePortion[] = item ? portionsFor(item) : [];
  const est: number | undefined = estimateUsd(item, portion, period, Number(qty) || 0);
  const pickUnit = (u: StorageUnit | ''): void => { setItem(u); const p: StoragePortion[] = u ? portionsFor(u) : []; setPortion(p.length === 1 ? p[0] : ''); };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const errors: string[] = validateStorage(input);
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    setAgreeing(true);
  };
  /** Only after I Agree (client, 24 Dec 2026). */
  const send = (): void => {
    setAgreeing(false); setBusy(true); setError(undefined);
    source.submitStorageRequest(input, newSubmissionId('sto'))
      .then(() => { toast('Storage request sent.'); celebrate('Request sent'); setBusy(false); pickUnit(''); setPeriod(''); setQty('1'); setNotes(''); mine.reload(); })
      .catch((err: Error) => { setError(err.message); setBusy(false); });
  };

  return (
    <section className={`${s.nm} ${s.stoCols}`} aria-label="Storage request">
      <ModuleCard ariaLabel="New storage request">
        <p className={rx['module-lede']}>{BUNDLE_NOTE} {STORAGE_RULES}</p>
      <form className={s.nmForm} noValidate onChange={() => setError(undefined)} onSubmit={submit}>
        <label>Unit
          <select value={item} onChange={e => pickUnit(e.target.value as StorageUnit | '')}>
            <option value="">Choose</option>
            {STORAGE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label>Portion
          <select value={portion} disabled={!item} onChange={e => setPortion(e.target.value as StoragePortion | '')}>
            <option value="">{item ? 'Choose' : 'Choose a unit first'}</option>
            {portions.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Rental Period
          <select value={period} onChange={e => setPeriod(e.target.value as RentalPeriod | '')}>
            <option value="">Choose</option>
            {RENTAL_PERIODS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Quantity<input type="number" inputMode="numeric" min={1} max={20} value={qty} onChange={e => setQty(e.target.value)} /></label>
        <label className={s.cwWide}>Notes (optional)<textarea rows={2} value={notes} maxLength={1000} onChange={e => setNotes(e.target.value)} /></label>
        <div className={`${s.nmQuote} ${s.cwWide}`} aria-live="polite">
          {est === undefined ? <p>Choose a unit, portion and rental period to see the estimate.</p>
            : <><p><strong>About {money(est)}</strong> {period.toLowerCase()} for {Number(qty) || 0}.</p><p>{STORAGE_CHARGE_NOTE}</p></>}
        </div>
        {error && <p className={s.cwErr} role="alert">{error}</p>}
        <div className={s.cwActions}><button type="submit" className={s.cwYes} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : 'Send Request'}</button></div>
      </form>
      {agreeing && <GuidelinesSheet storage side={size === 'phone' ? 'auto' : 'center'} disabled={busy} onClose={() => setAgreeing(false)} onAgree={send} />}
      </ModuleCard>
      <div className={s.stoSide}>
      <ModuleCard title="Your Requests">
      <LoadError error={mine.error} what="your storage requests" onRetry={mine.reload} />
      {!mine.data && !mine.error && <Skeleton label="Loading your storage requests" shape="rows" />}
      {mine.data && mine.data.length === 0 && <Empty>No storage requests yet.</Empty>}
      {(() => {
        // Developer, 9 Dec 2026: rows split by the hairline; the flow's explanation once above the list, a short status word per row.
        const rows = (mine.data || []).map(r => ({ r, o: storageOutcome(r.outcome) }));
        const details: string[] = rows.map(x => x.o.detail || '').filter((d, i, a) => d && a.indexOf(d) === i);
        return rows.length === 0 ? null : (
          <>
            {details.map(d => <p key={d} className={s.stoNote}>{d}</p>)}
            <ul className={s.stoList}>
              {rows.map(({ r, o }) => (
                <li key={r.id} className={s.stoRow}>
                  <div className={s.stoText}>
                    <strong>{itemLabel(r.item)} × {r.quantity}</strong>
                    {r.portion && r.rentalPeriod && !/^Paid add-on for reservation/.test(r.notes || '') && <span>{r.portion}, {r.rentalPeriod}</span>}
                    {storageNoteLines(r.notes, reservations.data || [], tz).map(l => <span key={l}>{l}</span>)}
                    {r.reply && r.reply.trim() && <blockquote className={s.nmReply}><strong>Reply from {CLIENT_NAME}</strong><span>{storageReply(r)}</span></blockquote>}
                  </div>
                  <span className={s.stoWord} data-tone={o.tone}>{o.word}</span>
                </li>
              ))}
            </ul>
          </>
        );
      })()}
      </ModuleCard>
      </div>
      <div className={s.stoRates}><ModuleCard title="Storage Rates"><StorageRates /></ModuleCard></div>
    </section>
  );
}
