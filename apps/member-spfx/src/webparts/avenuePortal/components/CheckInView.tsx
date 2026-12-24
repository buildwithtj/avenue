import * as React from 'react';
import { keepFocus } from './Sheet';
import { celebrate } from './feedback';
import styles from './AvenuePortal.module.scss';
import { type Answer, infoValue, leadCheckIn, reviewAlerts, TEAM_KEY, type IReviewAlert } from '../../../avenue/checkin';
import { checkAction, checkWaitText, currentReservation, defaultBooking, NO_CHECKIN_TEXT, openingKind, progress, recordState, reservationDayLabel, sentChecklistLabel, sentFor, todaysReservations } from '../../../avenue/checklist';
import ChecklistStepper from './ChecklistStepper';
import SectionChecklist from './SectionChecklist';
import type { Photo } from './CheckInPhotos';
import { withFallback } from '../../../avenue/checklistFallback';
import { isStructured, structuredKind, type IStructuredState } from '../../../avenue/checklistModel';
import { checkInSet } from '../../../avenue/checklistFlow';
import WellnessCheck, { CheckedInTeam, ResponsePanel, teamStatus, type TeamStatus } from './WellnessCheck';
import { wellnessNames } from '../../../avenue/team';
import s from './Site.module.scss';
import type { CheckInKind, IChecklistQuestion, IFacility, IMyCheckIn, IMyRequest, IResource } from '../../../avenue/contracts';
import { equipmentChips, equipmentSummary } from '../../../avenue/ui-helpers';
import { displayTimeZone } from '../../../avenue/calendar';
import { dateParts } from '../../../avenue/home';
import { extensionWaiting } from '../../../avenue/booking';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import rx from './Ref.module.scss';
import { ModuleCard, ModuleRow, Segmented } from './RefUi';
import { Empty, ErrorBar, useLoad } from './ui';
import { Skeleton } from './Loaders';
import { KitchenCountdown } from './Liquid';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface ICheckInViewProps {
  source: AvenueReadSource;
  facility: IFacility;
  /** The team roster module is on: prefill the wellness names from it. */
  rosterOn?: boolean;
  /** Catalogue, so bookings show unit names, never ids. */
  resources?: IResource[];
  /** Opened from a booking's details: pre-pick this booking when it can take a checklist. */
  initialBookingId?: string;
  /** Deep link `action=checkin` / `action=checkout`: opens on that tab for the picked reservation. */
  initialKind?: CheckInKind;
  /** CHK-06: from the Check-Out checklist, open this reservation's Extend request (My Reservations) instead of leaving. */
  onExtend?: (bookingId: string) => void;
  /** For the checklist's session information (Member / Business Name). Optional: without it the line is left out. */
  userEmail?: string;
  userName?: string;
  /** Phase B (Part 2 §6.2): the member's permit number and the company's FSMs (name, cert #) from their records. Until those records
   *  exist this is left out and the fields are hidden; nothing is typed in their place. */
  permitNo?: string;
  fsms?: { name: string; certNo: string }[];
  /** The team read for the FSM choices failed. */
  fsmError?: boolean;
}

interface ICheckInData {
  bookings: IMyRequest[];
  questions: IChecklistQuestion[];
  history: IMyCheckIn[];
  /** Active team names for the wellness check; empty when the roster is off or unreadable. */
  roster: string[];
  /** The roster read failed (the wellness step says so). */
  rosterError?: boolean;
  businessName?: string;
}

// Entry and exit checklists (CHK-01). Answers are private to the member and Flavors. The flow records a checklist only
// for the author's own approved booking, whatever this screen sends. A "No" has no automatic consequence (CHK-05): Flavors sees it.
export default function CheckInView(props: ICheckInViewProps): React.ReactElement {
  const { source, facility } = props;
  const tz: string = displayTimeZone(facility);
  const data = useLoad<ICheckInData>(async () => {
    const [bookings, questions, history, roster, membership] = await Promise.all([
      source.listMyRequests(), source.listChecklistQuestions(), source.listMyCheckIns(),
      props.rosterOn && typeof source.listMyTeam === 'function' ? source.listMyTeam().then(wellnessNames).catch((): undefined => undefined) : Promise.resolve<string[]>([]),
      props.userEmail && typeof source.getMyMembership === 'function' ? source.getMyMembership(props.userEmail).catch(() => undefined) : Promise.resolve(undefined)
    ]);
    return { bookings, questions, history, roster: roster || [], rosterError: !roster, businessName: membership ? membership.businessName : undefined };
  }, [source]);
  const [bookingId, setBookingId] = React.useState<string>('');
  const [kind, setKind] = React.useState<CheckInKind | undefined>();
  const [answers, setAnswers] = React.useState<Record<number, Answer>>({});
  const [sending, setSending] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
  const [sentId, setSentId] = React.useState<string | undefined>();
  // Optimistic: what this session just sent counts as pending until the list returns it.
  const [justSent, setJustSent] = React.useState<IMyCheckIn[]>([]);
  const [viewing, setViewing] = React.useState<{ name: string; rows?: { q: string; a: string; v?: string }[]; failed?: boolean } | undefined>();
  // Wellness Check-Ins this session just sent, per reservation, until the list returns them.
  const [teamSent, setTeamSent] = React.useState<Record<string, string[]>>({});
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const [showAllSent, setShowAllSent] = React.useState<boolean>(false);
  const [employee, setEmployee] = React.useState<boolean>(false);
  const [leadSent, setLeadSent] = React.useState<Record<string, boolean>>({});
  // The reservation whose lead Check-In is on screen: a reload (a team member's own Check-In) never throws it away.
  const leadOpen: React.MutableRefObject<string> = React.useRef<string>('');
  const entryIds: React.MutableRefObject<Record<string, string>> = React.useRef<Record<string, string>>({});
  const [review, setReview] = React.useState<'sent' | 'failed' | undefined>();
  const reviewing: React.MutableRefObject<boolean> = React.useRef<boolean>(false);

  // Client 24 Dec 2026: a No, an unwell face, an answer unlike the lead's or no FSM on duty reaches management as a message (the
  // member's support message; the flow opens the case). Worked out from what was sent, so any device retries a failed one, and a
  // message already on the list is never sent twice. "Sent" is shown only once the message is really there.
  React.useEffect(() => {
    const d: ICheckInData | undefined = data.data;
    if (!d || reviewing.current || typeof source.submitSupportMessage !== 'function') { return; }
    const due: IReviewAlert[] = todaysReservations(d.bookings, d.history, facility, Date.now()).reduce((all: IReviewAlert[], b) => {
      const p = dateParts(b.startUtc, b.endUtc, tz);
      return all.concat(reviewAlerts(d.history, b.requestId, `${p.weekday}, ${p.month} ${p.day}, ${p.time}`));
    }, []);
    if (due.length === 0) { return; }
    reviewing.current = true;
    const run = async (): Promise<void> => {
      const have = await source.listMySupportMessages();
      const todo: IReviewAlert[] = due.filter(a => !have.some(x => x.messageId === a.messageId && !/^not accepted/i.test(x.outcome || '')));
      if (todo.length === 0) { return; }
      const cats: string[] = await source.listSupportCategories();
      const category: string = cats.indexOf('Reservation') >= 0 ? 'Reservation' : cats[0];
      for (const a of todo) {
        await source.submitSupportMessage({ facilityId: facility.facilityId, category, subject: a.subject, body: a.body }, a.messageId, undefined, [], cats);
      }
    };
    run().then(() => { reviewing.current = false; setReview('sent'); }, () => { reviewing.current = false; setReview('failed'); });
  }, [data.data]);

  // Pre-pick the booking and the checklist still to do, once the data arrives. The member can change both.
  React.useEffect(() => {
    if (!data.data || bookingId) { return; }
    const eligible: IMyRequest[] = todaysReservations(data.data.bookings, data.data.history, facility, Date.now());
    const asked: IMyRequest | undefined = props.initialBookingId ? eligible.filter(b => b.requestId === props.initialBookingId)[0] : undefined;
    const pick: IMyRequest | undefined = asked || currentReservation(data.data.bookings, data.data.history, facility, Date.now()) || defaultBooking(eligible, Date.now());
    if (pick) {
      setBookingId(pick.requestId);
      // A deep link asks for a kind; if that one is already sent, the one still to do wins (checkAction's rule). Otherwise openingKind:
      // a running reservation with Check-In sent opens on its countdown, an ended one on Check-Out.
      setKind(asked && props.initialKind && !sentFor(data.data.history, pick.requestId, props.initialKind).sent ? props.initialKind : openingKind(pick, data.data.history, Date.now()));
    }
  }, [data.data]);

  // After sending, look for the flow's answer (about two minutes at most).
  React.useEffect(() => {
    if (!sentId) { return; }
    let live: boolean = true;
    let tries: number = 0;
    const timer: { id?: number } = {};
    const poll = (): void => {
      tries += 1;
      data.reload();
      if (live && tries < 12) { timer.id = window.setTimeout(poll, 8000); }
    };
    timer.id = window.setTimeout(poll, 4000);
    return () => { live = false; window.clearTimeout(timer.id); };
  }, [sentId]);

  if (data.error) {
    return (
      <div className={styles.errorPanel} role="alert">
        <strong>We could not load Check-In.</strong><span>{data.error}</span>
        <button type="button" className={rx['secondary-button']} onClick={data.reload}>Try Again</button>
      </div>
    );
  }
  if (!data.data) {
    return <Skeleton label="Loading Check-In" shape="rows" />;
  }

  const now: number = Date.now();
  const eligible: IMyRequest[] = todaysReservations(data.data.bookings, data.data.history, facility, now);
  const byId: Map<string, IMyRequest> = new Map(data.data.bookings.map(b => [b.requestId, b]));
  const activeKind: CheckInKind = kind === 'Exit' ? 'Exit' : 'Entry';
  // Entry and Exit: the list's questions, else the bundled client document (checklistFallback.ts) until the list is loaded.
  // Developer, 7 Dec 2026 (the client's screenshots): Check-In asks the five Check-In Questions, the Wellness Check, then only the critical
  // Part 1 and 2 items (checklistFlow.ts), all inside the one Check-In flow (WellnessCheck). Check-Out is unchanged.
  const fullEntry: IChecklistQuestion[] = activeKind === 'Entry' ? withFallback(data.data.questions, 'Entry') : [];
  const questions: IChecklistQuestion[] = activeKind === 'Entry' ? checkInSet(fullEntry).sent : withFallback(data.data.questions, 'Exit');
  const structured: boolean = isStructured(questions);
  const prog = progress(questions, answers);
  const chosen: IMyRequest | undefined = byId.get(bookingId);
  // CHK-06: at session end the member either completes the exit checklist or asks for more time. Asking never extends the
  // booking by itself: it is a request Flavors approves (BKG-08), and the overdue-exit flow still flags a missing exit.
  const canExtend: boolean = activeKind === 'Exit' && !!chosen && !!props.onExtend && chosen.status === 'Approved'
    && Date.parse(chosen.startUtc) <= now && Date.parse(chosen.endUtc) > now;
  const history: IMyCheckIn[] = data.data.history.concat(justSent.filter(j => !data.data!.history.some(h => h.submissionId === j.submissionId)));
  const found = sentFor(history, bookingId, activeKind);
  // THE rule (checkAction, developer 9 Dec 2026): only the current reservation (the earliest of today not yet checked out) takes a
  // Check-In, at any time that day; Check-Out once its Check-In is sent. Any other reservation on the page waits its turn.
  // 10 Dec 2026: the line shown instead of a form comes from the same rule (checkWaitText).
  const waitText: string | undefined = chosen ? checkWaitText(chosen, activeKind, history, facility, now, data.data.bookings) : undefined;
  const blocked: boolean = !!waitText;
  // The team for this reservation (client 24 Dec 2026): the lead's working team (else My Team) plus everyone who sent their own.
  // A sent person is View Response; the others are Pending, then No Response once Check-In is sent or the reservation has ended.
  const mine: IMyCheckIn[] = history.filter(h => h.bookingId === bookingId && h.kind === 'Wellness' && recordState(h).state !== 'not-recorded');
  const responded: string[] = mine.map(h => h.personName || 'Team member').concat(teamSent[bookingId] || []).filter((n, i, all) => all.indexOf(n) === i);
  const leadItem: IMyCheckIn | undefined = leadCheckIn(history, bookingId);
  const leadDone: boolean = !!leadItem || !!leadSent[bookingId];
  const selected: string = (leadItem && infoValue(leadItem, TEAM_KEY)) || '';
  const working: string[] = selected ? selected.split('; ') : data.data.roster;
  const over: boolean = !!sentFor(history, bookingId, 'Entry').sent || (!!chosen && Date.parse(chosen.endUtc) <= now);
  const teamRows: { name: string; status: TeamStatus }[] = working.concat(responded.filter(n => working.indexOf(n) < 0))
    .map(n => ({ name: n, status: responded.indexOf(n) >= 0 ? 'View Response' : over ? 'No Response' : 'Pending' }));
  // Employee Check-In is open for the current reservation until its Check-Out is sent: before, with or after the lead's.
  const act = chosen ? checkAction(chosen, history, facility, now, data.data.bookings) : 'none';
  const canEmployee: boolean = act === 'checkin' || act === 'checkout';
  const leadFlow: boolean = activeKind === 'Entry' && !found.sent && !waitText && !!bookingId && (!leadDone || leadOpen.current === bookingId);
  if (leadFlow) { leadOpen.current = bookingId; }
  const viewResponse = (name: string): void => { const h: IMyCheckIn | undefined = history.filter(x => x.kind === 'Wellness' && x.bookingId === bookingId && x.personName === name)[0]; setViewing({ name, rows: h && h.answers ? h.answers : undefined, failed: !h || !h.answers }); };
  const teamBlock: React.ReactElement | null = activeKind === 'Entry' && (canEmployee || responded.length > 0)
    ? <><CheckedInTeam rows={teamRows} onView={name => viewResponse(name)} />{viewing && <ResponsePanel {...viewing} onClose={() => setViewing(undefined)} />}</> : null;
  const refusedNow: IMyCheckIn | undefined = !found.sent && found.refused && recordState(found.refused).state === 'not-recorded' ? found.refused : undefined;
  const sentWhen = (h: IMyCheckIn): string => {
    const d: Date = new Date(h.createdUtc || Date.now());
    const fmt = (o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(d);
    const same: boolean = new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(d) === new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return `${same ? 'today' : fmt({ month: 'short', day: 'numeric' })} at ${fmt({ hour: 'numeric', minute: '2-digit' })}`;
  };

  const sentLine = (h: IMyCheckIn): string => {
    const d: Date = new Date(h.createdUtc || Date.now());
    const fmt = (o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(d);
    const same: boolean = new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(d) === new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return `${same ? '' : `${fmt({ month: 'short', day: 'numeric' })} `}${same ? 'at ' : 'at '}${fmt({ hour: 'numeric', minute: '2-digit' })}`.replace(/^at /, 'at ');
  };
  const chooseBooking = (id: string): void => {
    setBookingId(id);
    const b: IMyRequest | undefined = byId.get(id);
    setKind(b ? openingKind(b, data.data!.history, Date.now()) : 'Entry');
    setAnswers({});
    setError(undefined);
    setEmployee(false);
  };

  // Session facts the document asks for and Avenue already knows (times are logged by Avenue when the checklist is sent).
  const today: string = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(now));
  const who: string = [props.userName, data.data.businessName].filter(Boolean).join(' / ');
  const entrySent = sentFor(history, bookingId, 'Entry').sent;
  const business: string = data.data.businessName || props.userName || '';
  const nowTime: string = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(now));
  // Part 2 §6.2: Member Business Name, Date, Check-In Time (and Permit # once the records exist) are pre-filled, read-only.
  const facts: { label: string; value: string }[] = activeKind === 'Exit'
    ? (who ? [{ label: 'Member / Business Name', value: who }] : []).concat([{ label: 'Check-In Time (Avenue)', value: entrySent && entrySent.createdUtc ? sentWhen(entrySent) : 'Not sent yet' }, { label: 'Check-Out Time (Avenue)', value: 'Logged when you send' }])
    : (business ? [{ label: 'Member Business Name', value: business }] : []).concat([{ label: 'Date', value: today }, { label: 'Check-In Time', value: nowTime }]);

  // Part 2 §6.3: photos (Check-Out items 74 to 79, issue photos) are attached to the member's own intake item by the source.
  const send = (st?: IStructuredState, photos: Record<string, Photo[]> = {}): void => {
    if (inFlight.current || sending || !bookingId || (!st && !prog.complete) || blocked) { return; }
    inFlight.current = true;
    setSending(true);
    setError(undefined);
    const id: string = newSubmissionId('chk');
    source.submitCheckIn(st ? { facilityId: facility.facilityId, bookingId, kind: activeKind, answers: st.answers, notes: st.notes, values: st.values, session: st.session } : { facilityId: facility.facilityId, bookingId, kind: activeKind, answers }, st ? questions : data.data!.questions, id, st ? photos : {})
      .then(() => { setSentId(id); setJustSent(prev => prev.concat({ submissionId: id, bookingId, kind: activeKind, createdUtc: new Date().toISOString() })); setAnswers({}); celebrate('Checklist sent'); window.dispatchEvent(new Event('avenue-checkins-changed')); })
      .catch((err: Error) => setError(`${err.message} Your answers are kept; you can send it again.`))
      .then(() => { inFlight.current = false; setSending(false); }, () => { inFlight.current = false; setSending(false); });
  };

  // The Check-In flow sends its Entry (critical items) after the Wellness items, with the same intake, optimistic echo and validation as send().
  const sendEntry = (st: IStructuredState, photos: Record<string, Photo[]>, qs: IChecklistQuestion[], names: string[]): Promise<void> => {
    const again: boolean = !!entryIds.current[bookingId];
    const id: string = entryIds.current[bookingId] || (entryIds.current[bookingId] = newSubmissionId('chk'));
    return Promise.resolve(again ? source.listMyCheckIns().then(all => all.some(h => h.submissionId === id), () => false) : false)
      .then(landed => (landed ? undefined : source.submitCheckIn({ facilityId: facility.facilityId, bookingId, kind: 'Entry', answers: st.answers, notes: st.notes, values: st.values, session: st.session }, qs, id, photos)))
      .then(() => { setSentId(id); setJustSent(prev => prev.concat({ submissionId: id, bookingId, kind: 'Entry', createdUtc: new Date().toISOString() })); setTeamSent(prev => ({ ...prev, [bookingId]: (prev[bookingId] || []).concat(names) })); setLeadSent(prev => ({ ...prev, [bookingId]: true })); leadOpen.current = ''; data.reload(); celebrate('Checklist sent'); window.dispatchEvent(new Event('avenue-checkins-changed')); });
  };
  // Developer, 8 Dec 2026 (option C): once Check-In is sent and the reservation has started, the sent state is the liquid countdown
  // until Check-Out is sent. Its Check-Out button switches to the Check-Out tab; Extend keeps CHK-06's rule (approved, before the end).
  const running: boolean = activeKind === 'Entry' && !!found.sent && !!chosen && Date.parse(chosen.startUtc) <= now && now < Date.parse(chosen.endUtc) && !sentFor(history, bookingId, 'Exit').sent;
  const countdown: React.ReactElement | undefined = running && chosen && found.sent ? (
    <KitchenCountdown reservation={chosen} facility={facility}
      when={`${reservationDayLabel(chosen.startUtc, tz, now)}, ${dateParts(chosen.startUtc, chosen.endUtc, tz).time}`}
      equipment={equipmentSummary(equipmentChips(chosen.space, chosen.equipmentIds, props.resources || [])) || undefined}
      sent={`Check-In sent ${sentLine(found.sent)}`} recorded={recordState(found.sent).state === 'recorded'}
      extend={props.onExtend && chosen.status === 'Approved' && Date.parse(chosen.endUtc) > now ? { waiting: extensionWaiting(chosen.extension), onExtend: () => props.onExtend!(chosen.requestId) } : undefined}
      onCheckOut={() => { setKind('Exit'); setAnswers({}); setError(undefined); }} />
  ) : undefined;
  const showAll: boolean = showAllSent;
  const sentRows: IMyCheckIn[] = data.data.history.slice().reverse().sort((a, b) => (b.createdUtc || '').localeCompare(a.createdUtc || ''));
  const shownRows: IMyCheckIn[] = showAll ? sentRows : sentRows.slice(0, 3);

  return (
    <div className={styles.stack}>
      {eligible.length === 0 ? (
        <Empty>{NO_CHECKIN_TEXT}</Empty>
      ) : !bookingId ? (
        // 10 Dec 2026: until the reservation is picked (the effect above), the skeleton, never a form without a reservation.
        <Skeleton label="Loading Check-In" shape="rows" />
      ) : (
        <ModuleCard ariaLabel="Check-In and Check-Out" focal>
         <div className={s.ciFlow}>
          <fieldset className={s.ciRes}>
            <legend className={s.ciLabel}>Today&apos;s Reservation</legend>
            {eligible.map(b => {
              const p = dateParts(b.startUtc, b.endUtc, tz);
              const eq: string = equipmentSummary(equipmentChips(b.space, b.equipmentIds, props.resources || []));
              return (
                <label key={b.requestId} className={`${s.ciResRow} ${bookingId === b.requestId ? s.ciOn : ''}`}>
                  <input className={s.srOnly} type="radio" name="booking" checked={bookingId === b.requestId} onChange={() => chooseBooking(b.requestId)} />
                  <strong>{`${p.weekday}, ${p.month} ${p.day}, ${p.time}`}</strong>
                  {eq && <span>{eq}</span>}
                </label>
              );
            })}
          </fieldset>

          <div className={s.ciKind}>
            <Segmented<CheckInKind> label="Check-In or Check-Out" value={activeKind} onChange={k => { setKind(k); setAnswers({}); setError(undefined); if (employee) { setEmployee(false); data.reload(); } }}
              items={[{ key: 'Entry', label: 'Check-In' }, { key: 'Exit', label: 'Check-Out' }]} />
            {activeKind === 'Entry' && !found.sent && !blocked && <span className={s.wlChip} role="status">Open until completed</span>}
          </div>

          {canEmployee && !employee && (
            <div className={s.row}><button type="button" className={s.btn} onClick={() => setEmployee(true)}>Employee Check-In</button></div>
          )}
          {employee && canEmployee && (
            <WellnessCheck key={`employee-${bookingId}`} employee responded={responded} roster={teamRows.map(r => r.name).concat(data.data.roster)} rosterError={data.data.rosterError}
              leadName={teamRows.length || data.data.roster.length ? undefined : props.userName} source={source} facilityId={facility.facilityId} timeZone={tz} bookingId={bookingId}
              questions={withFallback(data.data.questions, 'Wellness')} entryRows={withFallback(data.data.questions, 'Entry')}
              onCancel={() => setEmployee(false)}
              onSent={names => setTeamSent(prev => ({ ...prev, [bookingId]: (prev[bookingId] || []).concat(names) }))}
              onDone={() => { setEmployee(false); data.reload(); keepFocus(); }} />
          )}
          {/* Hidden, not removed, during an Employee Check-In: the lead's unsent answers stay. */}
          <div className={s.ciFlow} hidden={employee && canEmployee}>
          {found.sent ? (
            <div className={s.ciFlow} aria-live="polite" aria-label="Checklist already sent">
              {countdown || <p className={s.ciSent}>{activeKind === 'Entry' ? 'Check-In' : 'Check-Out'} sent {sentLine(found.sent)}{' '}
                <b className={recordState(found.sent).state === 'recorded' ? s.ciOk : s.ciWait}>{recordState(found.sent).state === 'recorded' ? 'Recorded' : 'Sent'}</b></p>}
              {teamBlock}
            </div>
          ) : waitText ? (
            <Empty>{waitText}</Empty>
          ) : leadFlow ? (
            <WellnessCheck key={bookingId} roster={data.data.roster} rosterOn={props.rosterOn} rosterError={data.data.rosterError} leadName={props.userName} source={source} facilityId={facility.facilityId} timeZone={tz} bookingId={bookingId}
              questions={withFallback(data.data.questions, 'Wellness')} entryRows={fullEntry}
              entry={{ facts, fromData: { permitNo: props.permitNo, fsms: props.fsms, fsmError: props.fsmError, teamOn: props.rosterOn }, send: sendEntry }}
              responded={responded}
              onDone={names => { setTeamSent(prev => ({ ...prev, [bookingId]: names })); setLeadSent(prev => ({ ...prev, [bookingId]: true })); leadOpen.current = ''; data.reload(); window.dispatchEvent(new Event('avenue-checkins-changed')); keepFocus(); }} />
          ) : questions.length === 0 ? (
            <Empty>{CLIENT_NAME} has not set up the {activeKind === 'Entry' ? 'Check-In' : 'Check-Out'} checklist yet.</Empty>
          ) : (
            <>
              {teamBlock}
              {canExtend && chosen && (extensionWaiting(chosen.extension)
                ? <p className={rx['module-lede']} role="status">Extension requested. Status Updates can be found in My Reservations.</p>
                : <div className={s.row} aria-label="Request an Extension">
                    <span className={rx['module-lede']} style={{ flex: '1 1 200px', minWidth: 0, margin: 0 }}>Need additional time?</span>
                    <button type="button" className={s.btn} onClick={() => props.onExtend!(chosen.requestId)}>Extend</button>
                  </div>)}
              {refusedNow && <p className={rx['module-lede']} role="status">{recordState(refusedNow).text.replace(/[.\s]*$/, '')}. Please send it again.</p>}
              {structured && structuredKind(activeKind)
                ? <SectionChecklist key={`${bookingId}-${activeKind}`} kind={activeKind} questions={questions} onSend={send} sending={sending} canSend={!!bookingId} facts={facts}
                    fromData={activeKind === 'Entry' ? { permitNo: props.permitNo, fsms: props.fsms, fsmError: props.fsmError, teamOn: props.rosterOn } : undefined}
                    prefill={activeKind === 'Exit' && props.userName ? { signedName: props.userName } : undefined} sendLabel={activeKind === 'Entry' ? 'Send Check-In' : 'Send Check-Out'} />
                : <ChecklistStepper key={`${bookingId}-${activeKind}`} questions={questions} answers={answers} onAnswer={(id, a) => setAnswers(prev => ({ ...prev, [id]: a }))} onSend={() => send()} sending={sending} canSend={!!bookingId && prog.complete} />}
            </>
          )}

          </div>

          {review === 'sent' && <p className={rx['module-lede']} role="status">Sent to {CLIENT_NAME} management for review.</p>}
          {review === 'failed' && (
            <div className={s.row} role="alert">
              <span className={rx['module-lede']} style={{ flex: '1 1 200px', minWidth: 0, margin: 0 }}>Your answers are saved, but the message to management was not sent. Tell {CLIENT_NAME} staff.</span>
              <button type="button" className={s.btn} onClick={() => { setReview(undefined); data.reload(); }}>Try Again</button>
            </div>
          )}
          <ErrorBar error={error} onDismiss={() => setError(undefined)} />
         </div>
        </ModuleCard>
      )}

      <ModuleCard title="Sent Checklists" count={`${data.data.history.length}`} className={s.ciSentCard}>
        {data.data.history.length === 0 ? <Empty>None yet.</Empty> : (
          <div className={rx['module-booking-list']}>
            {shownRows.map(h => {
              const r = recordState(h);
              const type: string = h.kind === 'Wellness' ? `Wellness Check-In: ${h.personName || 'Team Member'}` : h.kind === 'Entry' ? 'Check-In' : h.kind === 'Exit' ? 'Check-Out' : `${h.kind} Checklist`;
              const when: string = h.createdUtc && !isNaN(Date.parse(h.createdUtc)) ? new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(h.createdUtc)) : '';
              return (
                <ModuleRow key={h.submissionId} className={s.ciSentRow} title={type} sub={when || undefined}
                  status={r.state === 'recorded' ? 'Recorded' : r.state === 'not-recorded' ? 'Not recorded' : 'Sent'} statusTone={r.state === 'recorded' ? 'ok' : r.state === 'not-recorded' ? 'bad' : 'wait'}
                  extra={<>{r.state === 'not-recorded' && <span>{r.text}</span>}<details className={s.ciMore}><summary>Reservation</summary><span>{sentChecklistLabel(h, byId.get(h.bookingId), tz, props.resources || [])}</span></details></>} />
              );
            })}
            {sentRows.length > 3 && <button type="button" className={s.ciShowAll} aria-expanded={showAll} onClick={() => setShowAllSent(!showAll)}>{showAll ? 'Show Fewer' : `Show All (${sentRows.length})`}</button>}
          </div>
        )}
      </ModuleCard>
    </div>
  );
}
