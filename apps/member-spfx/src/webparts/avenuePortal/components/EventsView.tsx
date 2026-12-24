import * as React from 'react';
import s from './Site.module.scss';
import { type EventChecklistKind, type IMyEventChecklist, type IMyEventRequest } from '../../../avenue/contracts';
import { EVENT_QUESTIONS, eventChecklistsOpen, sentEventChecklist } from '../../../avenue/eventChecklist';
import type { IStructuredState } from '../../../avenue/checklistModel';
import SectionChecklist from './SectionChecklist';
import { Sheet } from './Sheet';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { celebrate } from './feedback';
import rx from './Ref.module.scss';
import { ModuleCard } from './RefUi';
import { Skeleton } from './Loaders';
import { Empty, RequestStatus, formatDate, useFresh, useLoad, LoadError } from './ui';
import { PrivateEventForm } from './PrivateEventForm';

export interface IEventsViewProps { source: AvenueReadSource; facilityId: string; timeZone: string }

/** The request's note lines as label and value; the internal reservation id is not for the member. */
const noteRows = (notes: string): string[][] => notes.split('\n').map(l => l.trim()).filter(l => l && l.indexOf('Reservation ID:') !== 0)
  .map(l => { const m: RegExpExecArray | null = /^([^:]{1,40}):\s+(.*)$/.exec(l); return m ? [m[1], m[2]] : ['', l]; });

// Private event request for the entire facility (member rates). Sending this charges nothing: Flavors approves, then invoices the
// deposit and the package. Refund rules are still open with the client (Q8/Q9), so none are shown.
export default function EventsView(props: IEventsViewProps): React.ReactElement {
  const { source, facilityId, timeZone } = props;
  const mine = useLoad<IMyEventRequest[]>(() => source.listMyEventRequests(), [source]);
  useFresh('events', mine.reload);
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
  return (
    <section className={s.nm} aria-label="Event Request">
      <PrivateEventForm source={source} facilityId={facilityId} timeZone={timeZone} onSent={mine.reload} />
      <ModuleCard title="Your Requests">
      <LoadError error={mine.error} what="your event requests" onRetry={mine.reload} />
      {!mine.data && !mine.error && <Skeleton label="Loading your event requests" shape="rows" />}
      {mine.data && mine.data.length === 0 && <Empty>No event requests yet.</Empty>}
      <ul className={s.evList}>
        {(mine.data || []).map(r => (
          <li key={r.id} className={s.evRow}>
            <div className={s.evWho}><strong>{r.pkg}, {formatDate(r.eventDate)}</strong><small>{r.guests} guests</small></div>
            <div className={s.evState}><RequestStatus outcome={r.outcome} reply={r.reply} /></div>
            {r.notes && <details><summary>Details</summary><dl>{noteRows(r.notes).map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl></details>}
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
          <p className={rx['module-lede']}>{cl.req.pkg}, {formatDate(cl.req.eventDate)}, {cl.req.guests} guests</p>
          <SectionChecklist key={`${cl.req.requestId}-${cl.kind}`} kind={cl.kind} questions={EVENT_QUESTIONS.filter(q => q.kind === cl.kind)} onSend={sendChecklist} sending={clBusy} canSend />
          {clError && <p role="alert" className={s.cwErr}>{clError}</p>}
        </Sheet>
      )}
    </section>
  );
}
