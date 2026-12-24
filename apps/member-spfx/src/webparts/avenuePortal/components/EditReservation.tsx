import * as React from 'react';
import s from './Site.module.scss';
import { cookingUnits, prepTables, unitStatus, DEFAULT_MIN_PREP_TABLES } from '../../../avenue/availability';
import { localDay, localTime, zoneLabel } from '../../../avenue/calendar';
import type { IFacility, IMyRequest, IResource } from '../../../avenue/contracts';
import { editBusy, editForm, editedTimes, hasEquipment, planEdit, type IEditForm, type IEditPlan } from '../../../avenue/reservationEdit';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { STORAGE_CHARGE_NOTE, type IStorageInput } from '../../../avenue/storage';
import { money, RENTAL_PERIODS, STORAGE_RATES, rateLabel, type RentalPeriod } from '../../../avenue/storageRates';
import { CLIENT_NAME } from '../../../avenue/copy';
import { Sheet } from './Sheet';
import { WaveLoader } from './Loaders';
import { formatWhen, useCalendarDay } from './ui';

interface IPart { label: string; send: () => Promise<void>; done: boolean }

export interface IEditReservationProps {
  source: AvenueReadSource; facility: IFacility; tz: string; resources: IResource[];
  reservation: IMyRequest; all: IMyRequest[]; changeWaiting: boolean;
  onClose: () => void;
  /** Everything chosen was sent: what to tell the member. */
  onSent: (text: string) => void;
  /** Something was sent (also on a partial send): re-read the lists. */
  onChanged: () => void;
}

/** One sheet for date, time, equipment and storage. Every change is a request: the reservation stays as it is until staff act. */
export function EditReservation(props: IEditReservationProps): React.ReactElement {
  const { source, facility, tz, resources, reservation: r, onClose } = props;
  const [form, setForm] = React.useState<IEditForm>(() => editForm(r, resources, tz));
  const [tried, setTried] = React.useState<boolean>(false);
  const set = (p: Partial<IEditForm>): void => { setTried(false); setForm(f => ({ ...f, ...p })); };
  const [busy, setBusy] = React.useState<boolean>(false);
  const [failed, setFailed] = React.useState<string>('');
  // Built once on the first send and kept, so a retry resends only what failed, under the same ids.
  const parts: React.MutableRefObject<IPart[] | undefined> = React.useRef<IPart[] | undefined>(undefined);
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const cal = useCalendarDay(source, form.day || localDay(r.startUtc, tz), 2);
  const context = { r, all: props.all, facility, tz, resources, nowMs: Date.now(), entries: cal.entries, changeWaiting: props.changeWaiting };
  const plan: IEditPlan = planEdit(context, form);
  const times = editedTimes(r, form, tz);
  const started: boolean = Date.parse(r.startUtc) <= Date.now();
  const locked: boolean = busy || !!failed;
  const needsCalendar: boolean = !!(plan.change || plan.extendTo);

  // Another reservation holds this unit at the chosen time.
  const busyMap = editBusy(context, cal.entries);
  const takenUntil = (id: string): string | undefined => {
    if (!times || !cal.ready) { return undefined; }
    const st = unitStatus(id, times.startUtc, times.endUtc, busyMap);
    return st.free ? undefined : st.takenUntilUtc;
  };

  const buildParts = (): IPart[] => {
    const out: IPart[] = [];
    if (plan.extendTo) {
      const to: string = plan.extendTo, id: string = newSubmissionId('ext');
      out.push({ label: `extension until ${localTime(to, tz)} ${zoneLabel(to, tz)}`, done: false, send: () => source.submitExtension(r, to, id, Date.now()) });
    }
    if (plan.change) {
      const m = plan.change, id: string = newSubmissionId('msg');
      out.push({ label: 'date, time or equipment change', done: false, send: () => source.submitSupportMessage({ facilityId: facility.facilityId, category: 'Reservation', subject: m.subject, body: m.body }, id, undefined, [], ['Reservation']) });
    }
    if (plan.storage) {
      const st = plan.storage, id: string = newSubmissionId('sto');
      out.push({ label: `storage (${st.line.label}, ${st.line.period} x${st.line.quantity})`, done: false, send: () => source.submitStorageRequest(st.input as unknown as IStorageInput, id) });
    }
    return out;
  };

  const send = (): void => {
    if (inFlight.current) { return; }
    if (!parts.current) {
      setTried(true);
      if (plan.problems.length > 0 || (needsCalendar && (!cal.ready || cal.failed))) { return; }
      parts.current = buildParts();
    }
    inFlight.current = true;
    setBusy(true);
    setFailed('');
    const errors: string[] = [];
    parts.current.filter(p => !p.done).reduce((chain: Promise<void>, p) => chain.then(() => Promise.resolve().then(p.send)
      .then(() => { p.done = true; }, (e: Error) => { errors.push(`Not sent: ${p.label}. ${e.message}`); })), Promise.resolve())
      .then(() => {
        inFlight.current = false;
        setBusy(false);
        const sent: string = (parts.current as IPart[]).filter(p => p.done).map(p => p.label).join('; ');
        if (sent) { props.onChanged(); }
        if (errors.length === 0) { props.onSent(`Sent to ${CLIENT_NAME} for approval: ${sent}. Your reservation stays as it is until they approve.`); return; }
        setFailed(`${sent ? `Sent: ${sent}. ` : ''}${errors.join(' ')}`);
      })
      .catch(() => { inFlight.current = false; setBusy(false); });
  };

  const cooking: IResource[] = cookingUnits(resources);
  const tables: number = prepTables(resources).length;
  const zone: string = zoneLabel(times ? times.startUtc : r.startUtc, tz);
  const storageLine = plan.storage && plan.storage.line;

  return (
    <Sheet title="Edit Reservation" onClose={() => !busy && onClose()}
      footer={<div className={s.row}>
        <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={send} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : failed ? 'Try Again' : 'Send for Approval'}</button>
        <button type="button" className={s.btn} onClick={onClose} disabled={busy}>Close</button>
      </div>}>
      <div className={s.editForm}>
        <p>{`${r.reservationType || r.space}, ${formatWhen(r.startUtc, r.endUtc, tz)} ${zoneLabel(r.startUtc, tz)}.`}</p>
        <p className={s.muted}>Management approves every change. Shorter or moved times need 24 hours&rsquo; notice.</p>
        <fieldset disabled={locked}>
          <label className={s.inline}><span>Date</span><input type="date" name="day" value={form.day} min={localDay(new Date(), tz)} disabled={started} onChange={e => set({ day: e.target.value })} /></label>
          <label className={s.inline}><span>{`Start (${zone})`}</span><input type="time" name="start" value={form.start} disabled={started} onChange={e => set({ start: e.target.value })} /></label>
          <label className={s.inline}><span>{`End (${zone})`}</span><input type="time" name="end" value={form.end} onChange={e => set({ end: e.target.value })} /></label>
        </fieldset>
        {hasEquipment(r) && (
          <fieldset disabled={locked}>
            <legend>Equipment</legend>
            {cooking.map(u => {
              const on: boolean = form.picks.indexOf(u.resourceId) >= 0;
              const until: string | undefined = takenUntil(u.resourceId);
              return (
                <label key={u.resourceId} className={s.editPick}>
                  <input type="checkbox" value={u.resourceId} checked={on} disabled={!on && !!until} onChange={() => set({ picks: on ? form.picks.filter(x => x !== u.resourceId) : form.picks.concat(u.resourceId) })} />
                  <span>{u.title}{until && <em>{`Reserved until ${localTime(until, tz)}`}</em>}</span>
                </label>
              );
            })}
            {tables > 0 && <label className={s.inline}><span>Prep Tables</span><input type="number" name="tables" min={facility.minPrepTables === undefined ? DEFAULT_MIN_PREP_TABLES : facility.minPrepTables} max={tables} value={form.tables} onChange={e => set({ tables: Number(e.target.value) })} /></label>}
          </fieldset>
        )}
        <fieldset disabled={locked}>
          <label className={s.inline}><span>Add Storage</span>
            <select name="rate" value={form.rateId} onChange={e => set({ rateId: e.target.value })}>
              <option value="">None</option>
              {STORAGE_RATES.map(x => <option key={x.id} value={x.id}>{rateLabel(x)}</option>)}
            </select>
          </label>
          {form.rateId && <>
            <label className={s.inline}><span>Rental Period</span><select name="period" value={form.period} onChange={e => set({ period: e.target.value as RentalPeriod })}>{RENTAL_PERIODS.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
            <label className={s.inline}><span>Quantity</span><input type="number" name="quantity" min={1} max={20} value={form.quantity} onChange={e => set({ quantity: Number(e.target.value) })} /></label>
            {storageLine && <p><b>{money(storageLine.subtotalUsd)}</b> <span className={s.muted}>{STORAGE_CHARGE_NOTE}</span></p>}
          </>}
        </fieldset>
        {plan.note && <p role="status">{plan.note}</p>}
        {needsCalendar && cal.failed && <p className={s.problems} role="alert">We could not load the calendar. Close and try again.</p>}
        {needsCalendar && !cal.ready && <p className={s.muted} role="status">Checking the calendar.</p>}
        {tried && !failed && plan.problems.length > 0 && <p className={s.problems} role="alert">{plan.problems.join(' ')}</p>}
        {failed && <p className={s.problems} role="alert">{failed}</p>}
      </div>
    </Sheet>
  );
}
