import * as React from 'react';
import s from './Site.module.scss';
import { EVENT_PACKAGES, type EventChecklistKind, type EventPackage, type IMyEventChecklist, type IMyEventRequest } from '../../../avenue/contracts';
import { EVENT_QUESTIONS, eventChecklistsOpen, sentEventChecklist } from '../../../avenue/eventChecklist';
import type { IStructuredState } from '../../../avenue/checklistModel';
import SectionChecklist from './SectionChecklist';
import { Sheet } from './Sheet';
import { formatCents, formatPrice } from '../../../avenue/billing';
import { addDays, groupByDay, localDay } from '../../../avenue/calendar';
import { DINING_SEATS, EVENT_NOTICE_TEXT, EXTRA_HOUR_CENTS, DEPOSIT_CENTS, PACKAGES, eventQuote, firstEventDay, validateEvent } from '../../../avenue/events';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { toast, celebrate } from './feedback';
import rx from './Ref.module.scss';
import { ModuleCard } from './RefUi';
import { Skeleton, WaveLoader } from './Loaders';
import { Empty, RequestStatus, formatDate, formatDay, useCalendarDay, useLoad, LoadError } from './ui';
import { DateStrip } from './DateStrip';
import ds from './DateSelect.module.scss';

export interface IEventsViewProps { source: AvenueReadSource; facilityId: string; timeZone: string }

// Private event request for the dining room (member rates). Sending this charges nothing: Flavors approves, then invoices the
// deposit and the package. Refund rules are still open with the client (Q8/Q9), so none are shown.
export default function EventsView(props: IEventsViewProps): React.ReactElement {
  const { source, facilityId, timeZone } = props;
  const today: string = localDay(new Date(), timeZone);
  const mine = useLoad<IMyEventRequest[]>(() => source.listMyEventRequests(), [source]);
  // [PROPOSED] arrival and departure checklists for an approved event (client document, 29 Nov 2026).
  const checklists = useLoad<IMyEventChecklist[]>(() => (typeof source.listMyEventChecklists === 'function' ? source.listMyEventChecklists().catch((): IMyEventChecklist[] => []) : Promise.resolve<IMyEventChecklist[]>([])), [source]);
  const [cl, setCl] = React.useState<{ req: IMyEventRequest; kind: EventChecklistKind } | undefined>();
  const [clBusy, setClBusy] = React.useState<boolean>(false);
  const [clError, setClError] = React.useState<string | undefined>();
  const sendChecklist = (st: IStructuredState): void => {
    if (!cl || clBusy) { return; }
    setClBusy(true); setClError(undefined);
    source.submitEventChecklist({ facilityId, bookingId: cl.req.requestId, kind: cl.kind, answers: st.answers, notes: st.notes, values: st.values, session: st.session }, EVENT_QUESTIONS, newSubmissionId('evc'))
      .then(() => { celebrate('Checklist sent'); setCl(undefined); checklists.reload(); })
      .catch((err: Error) => setClError(`${err.message.replace(/^Avenue: /, '')} Your answers are kept; you can send it again.`))
      .then(() => setClBusy(false), () => setClBusy(false));
  };
  const [pkg, setPkg] = React.useState<EventPackage | ''>('');
  // Developer, 9 Dec 2026: the shared date strip, not the browser's dd/mm/yyyy field. 20 Dec 2026: the flow refuses events under
  // 14 days away, so the strip starts tomorrow with those days greyed out (the line under it says why) and the first allowed day chosen.
  const firstDay: string = firstEventDay(today);
  const stripDays: string[] = React.useMemo(() => Array.from({ length: 90 }, (_x, i) => addDays(today, i + 1)), [today]);
  const [date, setDate] = React.useState<string>(firstDay);
  const [guests, setGuests] = React.useState<string>('');
  const [notes, setNotes] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  // Plan F3: tell the member when the chosen day already has approved bookings (informational; Flavors confirms either way).
  const validDate: boolean = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today;
  const day = useCalendarDay(source, validDate ? date : today);
  // Only the chosen day: the calendar query pads a day on each side (audit 8 Dec 2026).
  const dayBooked: number = validDate && day.ready ? groupByDay(day.entries, timeZone, date, 1)[0].entries.length : 0;
  const input = { facilityId, pkg, eventDate: date, guests: Number(guests), notes };
  const quote = pkg && date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= firstDay ? eventQuote(pkg, date, today, Number(guests) || 0) : undefined;

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const errors: string[] = validateEvent(input, today);
    if (errors.length > 0) { setError(errors.join(' ')); return; }
    if (busy) { return; }
    setBusy(true); setError(undefined);
    source.submitEventRequest(input, newSubmissionId('evt'), today)
      .then(() => { toast('Event request sent'); celebrate('Request sent'); setBusy(false); setPkg(''); setDate(firstDay); setGuests(''); setNotes(''); mine.reload(); })
      .catch((err: Error) => { setError(err.message); setBusy(false); });
  };

  return (
    <section className={s.nm} aria-label="Event Request">
      <ModuleCard title="Event Request">
      <form className={s.nmForm} onSubmit={submit}>
        <fieldset className={s.nmPkgs}>
          <legend>Package</legend>
          {EVENT_PACKAGES.map(p => (
            <label key={p} className={s.nmPkg} data-on={pkg === p ? 'true' : 'false'}>
              <input type="radio" name="evt-pkg" value={p} checked={pkg === p} onChange={() => setPkg(p)} />
              <strong>{p}</strong><span>{PACKAGES[p].hours} hours</span><b>{formatPrice(PACKAGES[p].priceCents)}</b>
            </label>
          ))}
        </fieldset>
        <div className={`${s.cwWide} ${s.evDate}`} role="group" aria-labelledby="evt-date-l">
          <span id="evt-date-l">Event Date: {formatDay(date)}</span>
          <DateStrip days={stripDays} value={date} onChange={setDate} label="Event date" today={today} disabled={d => d < firstDay}
            renderDay={d => { const dt: Date = new Date(`${d}T12:00:00Z`); return <><span className={ds.wd}>{new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(dt)}</span><b className={ds.num}>{dt.getUTCDate()}</b></>; }} />
          <span className={s.cwHint}>{EVENT_NOTICE_TEXT}</span>
          {dayBooked > 0 && <span className={s.cwHint} role="status">{`That date already has ${dayBooked === 1 ? 'a reservation' : `${dayBooked} reservations`} in the kitchen. Flavors will confirm whether your event fits.`}</span>}
        </div>
        <label>Guests (dining room seats {DINING_SEATS})<input type="number" inputMode="numeric" min={1} max={60} value={guests} onChange={e => setGuests(e.target.value)} /></label>
        <label className={s.cwWide}>Notes (optional)<textarea rows={3} value={notes} maxLength={1000} onChange={e => setNotes(e.target.value)} /></label>
        <div className={`${s.nmQuote} ${s.cwWide}`} aria-live="polite">
          {quote ? (
            <>
              <p><strong>{formatCents(quote.packageCents)}</strong> for {quote.hours} hours (Additional Hours {formatCents(EXTRA_HOUR_CENTS)} each).</p>
              <p><strong>{formatCents(quote.depositCents)}</strong> refundable deposit, invoiced when Flavors approves.</p>
              <p>Package balance due {quote.balanceDueNow ? 'at once, because the event is less than 30 days away' : `on ${formatDate(quote.balanceDueYmd)}, 30 days before the event`}.</p>
              {quote.overSeats && <p>More than {DINING_SEATS} guests needs extra seating. Flavors will quote it.</p>}
            </>
          ) : <p>Choose a package and a date to see the price and when it is due. A {formatPrice(DEPOSIT_CENTS)} deposit applies to every event.</p>}
        </div>
        {error && <p className={s.cwErr} role="alert">{error}</p>}
        <div className={s.cwActions}><button type="submit" className={s.cwYes} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : 'Send Request'}</button></div>
      </form>
      </ModuleCard>
      <ModuleCard title="Your Requests">
      <LoadError error={mine.error} what="your event requests" onRetry={mine.reload} />
      {!mine.data && !mine.error && <Skeleton label="Loading your event requests" shape="rows" />}
      {mine.data && mine.data.length === 0 && <Empty>No event requests yet.</Empty>}
      <ul className={s.nmList}>
        {(mine.data || []).map(r => (
          <li key={r.id} className={s.nmItem}>
            <strong>{r.pkg}, {formatDate(r.eventDate)}</strong><small>{r.guests} guests{r.notes ? `, ${r.notes}` : ''}</small>
            <RequestStatus outcome={r.outcome} reply={r.reply} />
            {eventChecklistsOpen(r.outcome) && (
              <div className={s.cwActions} style={{ justifyContent: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                {(['EventArrival', 'EventDeparture'] as EventChecklistKind[]).map(k => {
                  const sent: boolean = sentEventChecklist(checklists.data || [], r.requestId, k);
                  return <button key={k} type="button" className={rx['secondary-button']} disabled={sent} onClick={() => { setClError(undefined); setCl({ req: r, kind: k }); }}>{sent ? `${k === 'EventArrival' ? 'Arrival' : 'Departure'} checklist sent` : `${k === 'EventArrival' ? 'Arrival' : 'Departure'} checklist`}</button>;
                })}
              </div>
            )}
          </li>
        ))}
      </ul>
      </ModuleCard>
      {cl && (
        <Sheet title={`${cl.kind === 'EventArrival' ? 'Arrival' : 'Departure'} checklist`} onClose={() => setCl(undefined)}>
          <p className={rx['module-lede']}>{cl.req.pkg}, {formatDate(cl.req.eventDate)}, {cl.req.guests} guests{cl.req.notes ? `, ${cl.req.notes}` : ''}</p>
          <SectionChecklist key={`${cl.req.requestId}-${cl.kind}`} kind={cl.kind} questions={EVENT_QUESTIONS.filter(q => q.kind === cl.kind)} onSend={sendChecklist} sending={clBusy} canSend />
          {clError && <p role="alert" className={s.cwErr}>{clError}</p>}
        </Sheet>
      )}
    </section>
  );
}
