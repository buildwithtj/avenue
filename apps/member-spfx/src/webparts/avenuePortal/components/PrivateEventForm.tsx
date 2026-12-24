import * as React from 'react';
import s from './Site.module.scss';
import rv from './Reservation.module.scss';
import ds from './DateSelect.module.scss';
import {
  DEPOSIT_CENTS, DINING_SEATS, EVENT_ADD_ONS, EVENT_CLEANING_CENTS, EVENT_NOTICE_TEXT, EXTRA_HOUR_CENTS, MAX_GUESTS, PACKAGES, QUOTED_TEXT,
  type EventAddOnGroup, type IEventAddOn, type IEventInput, type IEventPick, eventNotes, eventPicks, eventQuote, eventTotalCents, firstEventDay, validateEvent
} from '../../../avenue/events';
import { EVENT_PACKAGES, type EventPackage, type IMyRequest, type IResource } from '../../../avenue/contracts';
import { SENT_LINES, acceptedLine, ownOverlap, ownOverlapText, selectionToRequest } from '../../../avenue/bookingFlow';
import { addDays, groupByDay, localDay, localTime, zoneLabel, zonedToUtc } from '../../../avenue/calendar';
import { cookingUnits, prepTables } from '../../../avenue/availability';
import { formatCents, formatPrice } from '../../../avenue/billing';
import { CLIENT_NAME } from '../../../avenue/copy';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { DateArc } from './DateArc';
import { DateStrip } from './DateStrip';
import { EquipmentArt } from './EquipmentArt';
import { GuidelinesSheet } from './GuidelinesSheet';
import { SummaryRows, type ISummaryRow } from './ReservationSummary';
import { Sheet } from './Sheet';
import { SentStack } from './Liquid';
import { WaveLoader } from './Loaders';

import { useSize } from './motion';
import { buzz, celebrate, chime } from './feedback';
import { formatDate, formatDay, formatWhen, useCalendarDay, useLoad } from './ui';

export interface IPrivateEventFormProps {
  source: AvenueReadSource;
  facilityId: string;
  timeZone: string;
  /** The equipment catalogue; read from the source when the caller has none (Events page). */
  resources?: IResource[];
  /** Why a request cannot be sent (membership not active). */
  blocked?: string;
  /** Make a Reservation shows the locked date wheel on a phone. */
  wheel?: boolean;
  day?: string;
  onSent?: () => void;
}

const MAX_EXTRA_HOURS: number = 12;
const MAX_ITEM_QTY: number = 200;
/** Half-hour start times of one day, "HH:MM". */
const STARTS: string[] = Array.from({ length: 48 }, (_x, i) => `${i < 20 ? '0' : ''}${Math.floor(i / 2)}:${i % 2 ? '30' : '00'}`);

/**
 * The one private event request (client, 24 Dec 2026): package and hours, date and start, guests, decor, paid equipment and services,
 * the kitchen equipment needed, and a clear total. Used by Make a Reservation and Events. It sends the Whole facility reservation, which
 * holds the time on the calendar once approved, then one event request whose Notes carry the details as readable lines. Nothing is charged here.
 */
export function PrivateEventForm(props: IPrivateEventFormProps): React.ReactElement {
  const { source, facilityId, timeZone } = props;
  const size = useSize();
  const today: string = localDay(new Date(), timeZone);
  const firstDay: string = firstEventDay(today);
  const days: string[] = React.useMemo(() => Array.from({ length: 90 }, (_x, i) => addDays(today, i + 1)), [today]);
  const loaded = useLoad<IResource[]>(() => (!props.resources && typeof source.listResources === 'function' ? source.listResources().catch((): IResource[] => []) : Promise.resolve<IResource[]>([])), [source]);
  const all: IResource[] = props.resources || loaded.data || [];
  const eventItems = useLoad<IEventAddOn[]>(() => (typeof source.listEventItems === 'function' ? source.listEventItems() : Promise.resolve(EVENT_ADD_ONS)), [source]);
  const catalogue: IEventAddOn[] = eventItems.data || [];
  const kitchen: IResource[] = cookingUnits(all).concat(prepTables(all));

  const [pkg, setPkg] = React.useState<EventPackage | ''>('');
  const [extra, setExtra] = React.useState<number>(0);
  const [date, setDate] = React.useState<string>(props.day && props.day >= firstDay ? props.day : firstDay);
  const [picked, setStart] = React.useState<string>('');
  const [guests, setGuests] = React.useState<string>('');
  const [decor, setDecor] = React.useState<string>('');
  const [notes, setNotes] = React.useState<string>('');
  const [picks, setPicks] = React.useState<IEventPick[]>([]);
  const [units, setUnits] = React.useState<string[]>([]);
  const [agreeing, setAgreeing] = React.useState<boolean>(false);
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  const [sent, setSent] = React.useState<{ resource: string; when: string; equipment: ISummaryRow[]; items: ISummaryRow[]; total: number; quoted: boolean } | undefined>();
  const inFlight = React.useRef<boolean>(false);
  const mine = useLoad<IMyRequest[]>(() => (typeof source.listMyRequests === 'function' ? source.listMyRequests().catch((): IMyRequest[] => []) : Promise.resolve<IMyRequest[]>([])), [source]);
  /** The time was requested but the details were not: they are sent again as they were, never a second reservation. */
  const [unsent, setUnsent] = React.useState<{ input: IEventInput; id: string; done: NonNullable<typeof sent> } | undefined>();
  const day = useCalendarDay(source, date);
  const dayBooked: number = day.ready ? groupByDay(day.entries, timeZone, date, 1)[0].entries.length : 0;

  const zone: string = zoneLabel(`${date}T17:00:00Z`, timeZone);
  const clock = (hm: string): string => localTime(zonedToUtc(date, hm, timeZone), timeZone);
  // The hour that does not exist on the spring clock change would show as a second 3:00 AM.
  const starts: string[] = React.useMemo(() => { const at: string[] = STARTS.map(t => zonedToUtc(date, t, timeZone)); return STARTS.filter((_t, i) => at.lastIndexOf(at[i]) === i); }, [date, timeZone]);
  const start: string = starts.indexOf(picked) >= 0 ? picked : '';   // a time the chosen day does not have is no time
  const quote = pkg && date >= firstDay ? eventQuote(pkg, date, today, Number(guests) || 0) : undefined;
  const total: number | undefined = pkg ? eventTotalCents(pkg, extra, picks, catalogue) : undefined;
  const chosen = eventPicks(picks, catalogue);
  const equipment: IResource[] = kitchen.filter(u => units.indexOf(u.resourceId) >= 0);
  const qtyOf = (id: string): number => (picks.filter(p => p.id === id)[0] || { quantity: 0 }).quantity;
  const put = (id: string, quantity: number): void => setPicks(picks.filter(p => p.id !== id).concat(quantity > 0 ? [{ id, quantity: Math.min(MAX_ITEM_QTY, quantity) }] : []));

  const input = (accepted: string): IEventInput => ({
    facilityId, pkg, eventDate: date, guests: Number(guests), extraHours: extra,
    notes: pkg ? eventNotes({ pkg, extraHours: extra, start: start ? `${clock(start)} ${zone}` : '', decor, picks, equipment: equipment.map(u => u.title), notes, accepted }, catalogue) : notes
  });
  const span = (): { startUtc: string; endUtc: string } | undefined => {
    if (!pkg || !start) { return undefined; }
    const startUtc: string = zonedToUtc(date, start, timeZone);
    return { startUtc, endUtc: new Date(Date.parse(startUtc) + (PACKAGES[pkg].hours + extra) * 3600000).toISOString() };
  };
  const problems = (): string[] => {
    const e: string[] = validateEvent(input(''), today).concat(start ? [] : ['Choose a start time.']);
    const at = span();
    const own: IMyRequest | undefined = at && ownOverlap(mine.data || [], at.startUtc, at.endUtc);
    return own ? e.concat(ownOverlapText(own, formatWhen(own.startUtc, own.endUtc, timeZone))) : e;
  };
  const run = (work: () => Promise<void>): void => {
    if (inFlight.current) { return; }
    inFlight.current = true; setBusy(true); setError(undefined);
    work().catch((err: Error) => setError(err.message)).then(() => { inFlight.current = false; setBusy(false); }, () => { inFlight.current = false; setBusy(false); });
  };
  const sendDetails = (d: NonNullable<typeof unsent>): Promise<void> => source.submitEventRequest(d.input, d.id, today).then(() => {
    setUnsent(undefined); setSent(d.done); mine.reload();
    setPkg(''); setExtra(0); setDate(firstDay); setStart(''); setGuests(''); setDecor(''); setNotes(''); setPicks([]); setUnits([]);
    buzz('success'); chime('ok'); celebrate('Request sent');
    if (props.onSent) { props.onSent(); }
  }, (err: Error) => { setUnsent(d); throw new Error(`Your time was requested, but the event details were not sent. ${err.message}`); });
  const review = (e: React.FormEvent): void => {
    e.preventDefault();
    if (props.blocked) { setError(props.blocked); return; }
    if (unsent) { run(() => sendDetails(unsent)); return; }
    const errors: string[] = problems();
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    setError(undefined); setAgreeing(true);
  };
  const send = (): void => {
    setAgreeing(false);
    const at = span();
    if (!pkg || !at) { return; }
    const accepted: string = acceptedLine(Date.now(), timeZone);
    const requestId: string = newSubmissionId('req');
    const body = { ...input(accepted) };
    body.notes = `${body.notes}\nReservation ID: ${requestId}`;
    const details: NonNullable<typeof unsent> = {
      input: body, id: newSubmissionId('evt'),
      done: {
        resource: `Private Event, ${pkg}`, when: `${formatWhen(at.startUtc, at.endUtc, timeZone)} ${zoneLabel(at.startUtc, timeZone)}`, total: eventTotalCents(pkg, extra, picks, catalogue), quoted: chosen.some(x => x.item.feeCents === undefined),
        equipment: equipment.map(u => ({ id: u.resourceId, label: u.title, unit: u })),
        items: chosen.map(x => ({ id: x.item.id, label: `${x.item.title}${x.item.quantity ? ` x ${x.quantity}` : ''}`, hint: 'dining' }))
      }
    };
    const reservation = { ...selectionToRequest({ kind: 'private-event', facilityId, resolvedUnitIds: [], ...at }), message: accepted };
    run(() => source.submitRequest(reservation, requestId, { equipmentIds: [], timeZone }, Date.now()).then(() => sendDetails(details)));
  };

  const fmt = (d: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`));
  const cell = (d: string): React.ReactNode => <><span className={ds.wd}>{fmt(d, { weekday: 'short' })}</span><b className={ds.num}>{fmt(d, { day: 'numeric' })}</b></>;
  const stepper = (label: string, value: number, set: (n: number) => void, max: number): React.ReactElement => (
    <span className={rv.qty} role="group" aria-label={label}>
      <button type="button" className={s.iconBtn} aria-label={`Fewer ${label}`} disabled={value <= 0} onClick={() => set(value - 1)}>−</button>
      <b aria-live="polite">{value}</b>
      <button type="button" className={s.iconBtn} aria-label={`More ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>+</button>
    </span>
  );
  const items = (group: EventAddOnGroup): React.ReactElement | undefined => (catalogue.every(x => x.group !== group) ? undefined :
    <div>
      <p className={rv.group}>{group}</p>
      <ul className={rv.items}>{catalogue.filter(x => x.group === group).map(x => (
        <li key={x.id} className={rv.item} data-item={x.id}>
          <span className={rv.check}><input id={`ev-${x.id}`} type="checkbox" checked={qtyOf(x.id) > 0} onChange={e => put(x.id, e.target.checked ? 1 : 0)} /></span>
          <span className={rv.itemText}><label htmlFor={`ev-${x.id}`}>{x.title}</label><small>{x.feeCents === undefined ? QUOTED_TEXT : `${formatCents(x.feeCents)} each`}</small></span>
          {x.quantity && qtyOf(x.id) > 0 ? stepper(x.title, qtyOf(x.id), n => put(x.id, n), MAX_ITEM_QTY) : <span />}
        </li>
      ))}</ul>
    </div>
  );
  const line = (label: string, value: string): React.ReactElement => <p className={rv.rowLine}><span>{label}</span><b>{value}</b></p>;

  return (
    <form className={`${rv.step} ${rv.eventForm}`} noValidate onChange={() => setError(undefined)} onSubmit={review} data-testid="private-event">
      <div className={s.evWrap}><div className={s.evCols}>
      <div className={s.evMain}>
      <section className={rv.card}>
        <h2 className={rv.cat}>Private Event</h2>
        <p className={rv.lead}>Reserves the entire facility.</p>
        <div className={s.nmForm}>
          <fieldset className={s.nmPkgs}>
            <legend>Package</legend>
            {EVENT_PACKAGES.map(p => (
              <label key={p} className={s.nmPkg} data-on={pkg === p ? 'true' : 'false'}>
                <input type="radio" name="evt-pkg" value={p} checked={pkg === p} onChange={() => setPkg(p)} />
                <strong>{p}</strong><span>{PACKAGES[p].hours} hours</span><b>{formatPrice(PACKAGES[p].priceCents)}</b>
              </label>
            ))}
          </fieldset>
          <div className={`${s.cwWide} ${rv.qty}`}><span>{`Additional Hours, ${formatPrice(EXTRA_HOUR_CENTS)} each`}</span>{stepper('Additional Hours', extra, setExtra, MAX_EXTRA_HOURS)}</div>
          <div className={`${s.cwWide} ${s.evDate}`} role="group" aria-labelledby="evt-date-l">
            <span id="evt-date-l">Event Date: {formatDay(date)}</span>
            {props.wheel && size === 'phone'
              ? <div className={s.bkDateCard}><DateArc days={days} value={date} onChange={setDate} renderDay={cell} label="Event date" today={today} disabled={d => d < firstDay} /></div>
              : <DateStrip days={days} value={date} onChange={setDate} label="Event date" today={today} disabled={d => d < firstDay} renderDay={cell} />}
            <span className={s.cwHelp}>{EVENT_NOTICE_TEXT}</span>
            {dayBooked > 0 && <span className={s.cwHint} role="status">{`That date already has ${dayBooked === 1 ? 'a reservation' : `${dayBooked} reservations`} in the kitchen. ${CLIENT_NAME} will confirm whether your event fits.`}</span>}
          </div>
          <label>{`Start Time (${zone})`}<select value={start} onChange={e => setStart(e.target.value)}><option value="">Choose</option>{starts.map(t => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
          <label>{`Guests (up to ${MAX_GUESTS})`}<input type="number" inputMode="numeric" min={1} max={MAX_GUESTS} value={guests} onChange={e => setGuests(e.target.value)} /></label>
          <label className={s.cwWide}>Decor Request (optional)<textarea rows={2} value={decor} maxLength={500} onChange={e => setDecor(e.target.value)} /></label>
          <label className={s.cwWide}>Notes (optional)<textarea rows={2} value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} /></label>
        </div>
      </section>

      {kitchen.length > 0 && (
        <section className={rv.card} aria-label="Kitchen Equipment">
          <h2 className={rv.cat}>Kitchen Equipment</h2>
          <ul className={rv.items}>{kitchen.map(u => (
            <li key={u.resourceId} className={rv.item} data-unit-row={u.resourceId}>
              <span className={rv.check}><input id={`ev-u-${u.resourceId}`} type="checkbox" checked={units.indexOf(u.resourceId) >= 0} onChange={e => setUnits(e.target.checked ? units.concat(u.resourceId) : units.filter(x => x !== u.resourceId))} /></span>
              <span className={rv.itemText}><label htmlFor={`ev-u-${u.resourceId}`}>{u.title}</label></span>
              <EquipmentArt unit={u} size="sm" />
            </li>
          ))}</ul>
        </section>
      )}

      {catalogue.length > 0 && <section className={rv.card} aria-label="Paid Add-Ons (Optional)">
        <div className={rv.cardHead}><h2>Paid Add-Ons <em>(Optional)</em></h2></div>
        {items('Equipment')}
        {items('Services')}
      </section>}

      </div>

      <div className={s.evSum}>
      <section className={rv.card} aria-label="Event Total" aria-live="polite">
        <h2 className={rv.cat}>Event Total</h2>
        {line('Event Date', formatDay(date))}
        {line('Start Time', start ? `${clock(start)} ${zone}` : 'Choose')}
        {pkg && line('Hours', String(PACKAGES[pkg].hours + extra))}
        {line('Guests', guests || '0')}
        {pkg ? line(`${pkg}, ${PACKAGES[pkg].hours} hours`, formatCents(PACKAGES[pkg].priceCents)) : <p className={rv.note}>Choose a package to see the total.</p>}
        {extra > 0 && line(`Additional Hours, ${extra} × ${formatPrice(EXTRA_HOUR_CENTS)}`, formatCents(extra * EXTRA_HOUR_CENTS))}
        {line('Event Cleaning', formatCents(EVENT_CLEANING_CENTS))}
        {chosen.map(x => <React.Fragment key={x.item.id}>{line(`${x.item.title}${x.item.quantity ? ` x ${x.quantity}` : ''}`, x.item.feeCents === undefined ? 'Quoted' : formatCents(x.item.feeCents * x.quantity))}</React.Fragment>)}
        {total !== undefined && <p className={rv.total}><span>{chosen.some(x => x.item.feeCents === undefined) ? 'Total, before quoted items' : 'Total'}</span><b data-testid="event-total">{formatCents(total)}</b></p>}
        {line('Refundable Deposit, separate', formatCents(DEPOSIT_CENTS))}
        {quote && quote.overSeats && <p className={rv.note}>More than {DINING_SEATS} guests needs extra seating. {CLIENT_NAME} will quote it.</p>}
        {quote && <p className={rv.note}>Balance due {quote.balanceDueNow ? 'at once, because the event is less than 30 days away' : `on ${formatDate(quote.balanceDueYmd)}, 30 days before the event`}.</p>}
      </section>

      {props.blocked && <p className={rv.why} role="status">{props.blocked}</p>}
      {error && <p className={s.cwErr} role="alert">{error}</p>}
      {unsent && !error && <p className={s.cwHint} role="status">Your time is requested. The event details are sent as you first confirmed them; write to {CLIENT_NAME} in Messages to change them.</p>}
      <div className={rv.actions}><button type="submit" className={`${s.btn} ${s.btnCitrus}`} disabled={busy || !!props.blocked}>{busy ? <><WaveLoader />Sending…</> : unsent ? 'Send Event Details Again' : 'Confirm Reservation'}</button></div>
      </div>
      </div></div>

      {agreeing && <GuidelinesSheet side={size === 'phone' ? 'auto' : 'center'} disabled={busy} onClose={() => setAgreeing(false)} onAgree={send} />}
      {sent && (
        <Sheet title="Reservation Sent" side={size === 'phone' ? 'auto' : 'center'} onClose={() => setSent(undefined)}
          footer={<div className={s.row}><button type="button" className={`${s.btn} ${s.btnInk}`} onClick={() => setSent(undefined)}>Done</button></div>}>
          <div className={s.bk7Review}>
            <section className={s.bk7Sent} aria-live="polite" aria-label="Reservation request result">
              <SentStack kind="float" resource={sent.resource} when={sent.when} />
              <h3>Reservation Request Sent</h3>
              {SENT_LINES.map(l => <p key={l}>{l}</p>)}
            </section>
            <SummaryRows head="Requested Equipment" rows={sent.equipment} />
            <SummaryRows head="Paid Add-Ons (Optional)" rows={sent.items} />
            <p className={rv.total}><span>{sent.quoted ? 'Total, before quoted items' : 'Total'}</span><b>{formatCents(sent.total)}</b></p>
          </div>
        </Sheet>
      )}
    </form>
  );
}
