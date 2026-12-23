import { toast } from './feedback';
import * as React from 'react';
import { scrollMainTo } from './smoothScroll';
import s from './Site.module.scss';
import rf from './Ref.module.scss';
import { canSelfCancel, extensionWaiting, hoursThisMonth, validateExtension } from '../../../avenue/booking';
import { addDays, displayTimeZone, localDay, localTime, timeRange, zonedToUtc } from '../../../avenue/calendar';
import type { CheckInKind, IFacility, IMyCheckIn, IMyRequest, IResource } from '../../../avenue/contracts';
import { sentOutcome } from '../../../avenue/bookingFlow';
import { hoursNote, timeLines } from '../../../avenue/copy';
import { equipmentChips, equipmentSummary, lengthLabel } from '../../../avenue/ui-helpers';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { dateParts, facilityDayLabel } from '../../../avenue/home';
import { tabOn } from '../../../avenue/release';
import ds from './DateSelect.module.scss';
import { DateStrip } from './DateStrip';
import { useSize } from './motion';
import { checkAction, checkedState, type CheckAction } from '../../../avenue/checklist';
import { agendaDayHeader, agendaGroups, blockTimeHeader, buildIcs, icsFileName, monthStrip, phaseView } from '../../../avenue/ui-view';
import { EquipmentArt } from './EquipmentArt';
import { BookingProgress, RefIcon, Segmented } from './RefUi';
import { Sheet } from './Sheet';
import { RESERVATION_GUIDELINES } from '../../../avenue/guidelines';
import { formatWhen, REQUESTS_CHANGED, useLoad } from './ui';
import { Skeleton, WaveLoader } from './Loaders';

export interface IMyBookingsProps {
  source: AvenueReadSource;
  facility: IFacility;
  /** Equipment catalogue, to show names and artwork instead of ids. */
  resources?: IResource[];
  onBook: () => void;
  /** Former member: the list is read-only (no reserve, extend, cancel or check-in; the flows refuse them anyway). */
  readOnly?: boolean;
  /** Opens Check in; with a booking id it pre-picks that booking. */
  onCheckIn?: (bookingId?: string, kind?: CheckInKind) => void;
  /** The member's own check-ins (already read by the portal's alerts); undefined = not read, nothing is offered. */
  checkIns?: IMyCheckIn[];
  /** From ?booking=<id>&action=extend: open this booking's drawer (and its Extend dialog). */
  deepLink?: { bookingId: string; action?: string };
}

// The status is a coloured word, not a pill or stamp (rules: statuses are words; 9 Dec 2026).
const TONE: Record<string, string> = { Approved: 'ok', Pending: 'warn', Declined: 'bad', Cancelled: 'off', 'No-show credited': 'off' };
const stampText = (r: IMyRequest): string => (!r.status || r.status === 'Pending' ? 'Waiting' : r.status === 'No-show credited' ? 'Credited' : r.status);
const lengthOf = (r: IMyRequest): string => lengthLabel(Math.round((Date.parse(r.endUtc) - Date.parse(r.startUtc)) / 60000));
const statusText = (r: IMyRequest): string => (r.status === 'Pending' || !r.status ? 'Waiting for approval' : r.status);

interface IEqItem { key: string; title: string; sub?: string; unit?: IResource; hint: string }
const EQ_LIMIT = 5;
// One card per unit (name left, photo right). Beyond five, the rest sit behind a Show all / Show fewer button.
function EquipmentRows(props: { items: IEqItem[] }): React.ReactElement {
  const [open, setOpen] = React.useState<boolean>(false);
  const id: string = React.useId();
  const more: boolean = props.items.length > EQ_LIMIT;
  const shown: IEqItem[] = more && !open ? props.items.slice(0, EQ_LIMIT) : props.items;
  return (
    <>
      <ul id={id} className={s.mbdEq} data-testid="equipment-rows">
        {shown.map((i, n) => (
          <li key={i.key} className={n >= EQ_LIMIT ? s.mbdEqNew : undefined}>
            <span className={s.mbdEqText}><b>{i.title}</b>{i.sub && <em>{i.sub}</em>}</span>
            <EquipmentArt unit={i.unit} hint={i.hint} size="md" />
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" className={s.mbdToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? 'Show Fewer' : `Show All ${props.items.length} Items`}<RefIcon name="chevron-down" size={16} />
        </button>
      )}
    </>
  );
}

// The member's own requests (they can read only their own). Status is what the flows echo back; display only. Cancelling 24 hours
// or more ahead cancels and returns hours; under 24 hours it messages management (BKG-09).
export default function MyBookings(props: IMyBookingsProps): React.ReactElement {
  const { source, facility, onBook } = props;
  const resources: IResource[] = props.resources || [];
  const tz: string = displayTimeZone(facility);
  const [view, setViewRaw] = React.useState<'upcoming' | 'past'>('upcoming');
  // Which way the panes slide: towards Past = forward, back to Upcoming = back.
  const [pdir, setPdir] = React.useState<'fwd' | 'back'>('fwd');
  const setView = (v: 'upcoming' | 'past'): void => { setPdir(v === 'past' ? 'fwd' : 'back'); setViewRaw(v); };
  const [openId, setOpenId] = React.useState<string | undefined>();
  const requests = useLoad<IMyRequest[]>(() => source.listMyRequests(), [source]);
  // Poll only while something is waiting for an answer; settled bookings do not change by themselves.
  const waiting: React.MutableRefObject<boolean> = React.useRef<boolean>(true);
  waiting.current = !requests.data || requests.data.some(r => !r.status || r.status === 'Pending');
  React.useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible' && waiting.current) { requests.reload(); } }, 15000);
    return () => window.clearInterval(timer);
  }, [source]);
  const [confirm, setConfirm] = React.useState<IMyRequest | undefined>();
  const [cancelMsg, setCancelMsg] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const release = (): void => { inFlight.current = false; setBusy(false); };
  const [error, setError] = React.useState<string | undefined>();
  const [done, setDone] = React.useState<string | undefined>();
  const [extend, setExtend] = React.useState<IMyRequest | undefined>();
  const [newEnd, setNewEnd] = React.useState<string>('');
  const [extendError, setExtendError] = React.useState<string | undefined>();
  const [focusDay, setFocusDay] = React.useState<string | undefined>();
  const size = useSize();

  const now: number = Date.now();
  const all: IMyRequest[] = requests.data || [];
  const groups = agendaGroups(all, tz, now, view);
  const todayYmd: string = localDay(new Date(now), tz);
  const strip = monthStrip(all, todayYmd, tz, 31, view, now);
  // The day the strip opens on: the first upcoming booked day ("Next"), or in Past the most recent booked one.
  const booked = strip.filter(d => d.booked);
  const anchorYmd: string | undefined = view === 'past' ? (booked[booked.length - 1] || { ymd: undefined }).ymd : (booked[0] || { ymd: undefined }).ymd;
  // "3:30p": fits the 58 px day card.
  const shortTime = (iso: string): string => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(':00 ', ' ');
  const STRIP_TONE: Record<string, string> = { Approved: ds.ok, Pending: ds.wait, Mixed: ds.mixed };
  const byDay: Map<string, (typeof strip)[number]> = new Map(strip.map(d => [d.ymd, d] as [string, (typeof strip)[number]]));
  const stripValue: string = focusDay && byDay.has(focusDay) ? focusDay : anchorYmd || todayYmd;
  // Choosing a day (wheel, week bar, month grid, Today) marks it and brings its bookings into view.
  const pickStripDay = (ymd: string): void => { setFocusDay(ymd); const el: HTMLElement | null = document.getElementById(`day-${ymd}`); if (el) { scrollMainTo(el); } };
  const open: IMyRequest | undefined = all.filter(r => r.requestId === openId)[0];
  // Check-Out sent: the member has left, so nothing says "In the kitchen" any more.
  const out = (r: IMyRequest): boolean => checkedState(props.checkIns, r.requestId).exit;
  // THE check-in rule (checkAction): the head pill is for the first reservation with something to do, and says which.
  const actionOf = (r: IMyRequest): CheckAction => checkAction(r, props.checkIns, props.facility, now, all);
  const headFirst: IMyRequest | undefined = all.slice().sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc)).filter(r => actionOf(r) === 'checkin' || actionOf(r) === 'checkout')[0];
  const headAction: { r: IMyRequest; act: CheckAction } | undefined = headFirst ? { r: headFirst, act: actionOf(headFirst) } : undefined;

  // Not approved yet (Pending, or not echoed back): the member withdraws the request rather than cancelling a booking.
  const isPending = (r: IMyRequest): boolean => r.status === 'Pending' || !r.status;
  const cancelLabel = (r: IMyRequest): string => (isPending(r) ? 'Withdraw Request' : canSelfCancel(r.startUtc, Date.now()) ? 'Cancel Reservation' : 'Ask to Cancel');
  const cancellable = (r: IMyRequest): boolean => !props.readOnly && !r.cancelSent && !r.cancelRequested && (r.status === 'Approved' || r.status === 'Pending' || !r.status) && Date.parse(r.startUtc) > now;
  const hhmm = (iso: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  const extendable = (r: IMyRequest): boolean => !props.readOnly && r.status === 'Approved' && Date.parse(r.endUtc) > now && !extensionWaiting(r.extension);
  const openExtend = (r: IMyRequest): void => { setDone(undefined); setExtendError(undefined); setNewEnd(hhmm(new Date(Date.parse(r.endUtc) + 3600000).toISOString())); setExtend(r); };

  // Deep link (the reminder e-mail, Home "View Reservation"): open the booking, and its Extend dialog when asked. Once per link: the page stays
  // mounted, so a second Home link (a new object) must open its own reservation too (20 Dec 2026 test).
  const linked: React.MutableRefObject<unknown> = React.useRef<unknown>(undefined);
  React.useEffect(() => {
    const link = props.deepLink;
    if (!link || linked.current === link || !requests.data) { return; }
    const r: IMyRequest | undefined = requests.data.filter(x => x.requestId === link.bookingId)[0];
    linked.current = link;
    if (!r) { return; }
    setView(Date.parse(r.endUtc) > Date.now() ? 'upcoming' : 'past');
    setOpenId(r.requestId);
    if (link.action === 'extend' && extendable(r)) { openExtend(r); }
  }, [requests.data, props.deepLink]);

  const sendCancel = (): void => {
    if (!confirm || inFlight.current) { return; }
    const self: boolean = canSelfCancel(confirm.startUtc, Date.now());
    const withdraw: boolean = isPending(confirm);
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    // A withdrawal is the same cancel item (the cancellation flow handles Pending bookings too); it carries no message.
    source.submitCancel(confirm.requestId, newSubmissionId('cancel'), self || withdraw ? undefined : cancelMsg)
      .then(() => {
        toast(withdraw ? 'Withdrawal sent' : self ? 'Cancellation sent' : 'Message sent to Flavors');
        setDone(withdraw ? (self ? 'Withdrawal sent. Your request is withdrawn once it is processed.' : 'Withdrawal sent. It starts within 24 hours, so Flavors staff confirm it here.')
          : self ? 'Cancellation sent. Your hours are returned once it is processed.' : 'Request sent. Flavors staff will review it and reply here.');
        setConfirm(undefined); setOpenId(undefined); requests.reload(); window.dispatchEvent(new Event(REQUESTS_CHANGED));
      })
      .catch((e: Error) => { setError(e.message); toast('Could not send', 'bad'); })
      .then(release, release);
  };
  const sendExtend = (): void => {
    if (!extend) { return; }
    let endUtc: string;
    try {
      endUtc = zonedToUtc(localDay(extend.endUtc, tz), newEnd, tz);
      // A new end at or before the old one on the same day means after midnight (11:30 PM + 1 h = 12:30 AM next day).
      // Only within 12 hours, so an earlier time typed by mistake still shows the "after the current end" error.
      if (Date.parse(endUtc) <= Date.parse(extend.endUtc)) {
        const next: string = zonedToUtc(addDays(localDay(extend.endUtc, tz), 1), newEnd, tz);
        if (Date.parse(next) - Date.parse(extend.endUtc) <= 12 * 3600000) { endUtc = next; }
      }
    } catch { setExtendError('Choose a valid end time.'); return; }
    const problems: string[] = validateExtension(extend, endUtc, Date.now());
    if (problems.length > 0) { setExtendError(problems.join(' ')); return; }
    if (inFlight.current) { return; }
    inFlight.current = true;
    setBusy(true);
    source.submitExtension(extend, endUtc, newSubmissionId('ext'), Date.now())
      .then(() => { toast('Extension request sent'); setDone('Request for more time sent. Flavors will reply here.'); setExtend(undefined); requests.reload(); window.dispatchEvent(new Event(REQUESTS_CHANGED)); })
      .catch((e: Error) => { setExtendError(e.message); toast('Could not send', 'bad'); })
      .then(release, release);
  };

  const names = (r: IMyRequest): string[] => (r.equipmentIds || []).map(id => (resources.filter(x => x.resourceId === id)[0] || { title: id }).title);
  const addToCalendar = (r: IMyRequest): void => {
    const lines = timeLines(r, facility);
    const ics: string = buildIcs({
      id: r.requestId, startUtc: r.startUtc, endUtc: r.endUtc,
      summary: `Flavors kitchen: ${equipmentChips(r.space, r.equipmentIds, resources).join(', ')}`,
      description: `${lines.early} ${lines.booked} ${lines.cleaning}`, location: facility.title
    });
    const a: HTMLAnchorElement = document.createElement('a');
    a.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
    a.download = icsFileName(r.startUtc);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const artOf = (id: string): IResource | undefined => resources.filter(x => x.resourceId === id)[0];

  const drawer = (r: IMyRequest): React.ReactElement => {
    const act: CheckAction = actionOf(r);
    const phase = phaseView({ startUtc: r.startUtc, endUtc: r.endUtc, status: r.status }, facility, Date.now());
    const total: number = Date.parse(r.endUtc) - Date.parse(r.startUtc);
    const early: number = (facility.earlyEntryMinutes || 0) * 60000;
    const clean: number = (facility.cleanupMinutes || 0) * 60000;
    const span: number = early + total + clean;
    const at = (ms: number): string => localTime(new Date(ms).toISOString(), tz);
    const dayLabel: string = facilityDayLabel(localDay(r.startUtc, tz), localDay(new Date(), tz));
    const dayHead: string = ['Today', 'Tomorrow'].indexOf(dayLabel) >= 0 ? `${dayLabel}, ${new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(r.startUtc))}` : dayLabel;
    const items: IEqItem[] = r.space === 'Kitchen' && names(r).length > 0
      ? (r.equipmentIds || []).map(id => { const u = artOf(id); return { key: id, title: (u || { title: id }).title, sub: u && u.category, unit: u, hint: id }; })
      : equipmentChips(r.space, r.equipmentIds, resources).map(c => ({ key: c, title: c, hint: c }));
    return (
      <Sheet title="Reservation Details" onClose={() => setOpenId(undefined)}
        footer={(
          <div className={s.mbdActs}>
            {extendable(r) && <button type="button" className={`${s.mbdAct} ${s.mbdPrimary}`} onClick={() => openExtend(r)}>Extend</button>}
            {props.onCheckIn && tabOn('checkin') && (act === 'checkin' || act === 'checkout') && <button type="button" className={`${s.mbdAct} ${extendable(r) ? '' : s.mbdPrimary}`} onClick={() => { setOpenId(undefined); props.onCheckIn!(r.requestId, act === 'checkout' ? 'Exit' : 'Entry'); }}><RefIcon name="clipboard-check" size={17} />{act === 'checkout' ? 'Check-Out' : 'Check-In'}</button>}
            {act === 'done' && <span className={s.ciOk} role="status">Checked out</span>}
            <button type="button" className={s.mbdAct} aria-label="Add to calendar" onClick={() => addToCalendar(r)}><RefIcon name="calendar-plus" size={17} />Calendar</button>
            {cancellable(r) && <button type="button" className={s.mbdAct} onClick={() => { setDone(undefined); setCancelMsg(''); setConfirm(r); }} aria-label={cancelLabel(r)}><RefIcon name="x-circle" size={17} />{cancelLabel(r)}</button>}
          </div>
        )}>
        <div className={s.mbd}>
          <div className={s.mbdHead}>
            <span className={s.mbStatus} data-tone={TONE[r.status || 'Pending']}>{stampText(r)}</span>
            <h3>{dayHead}</h3>
            <p className={s.mbdTime}>{timeRange(r.startUtc, r.endUtc, tz)}<em>{lengthOf(r)}</em></p>
            {r.status === 'Approved' && phase.tone !== 'done' && !out(r) && <p className={s.drawerPhase}>{phase.headline}</p>}
          </div>
          {span > 0 && (
            <div className={s.mbdCard} aria-label="Entry, reserved and cleaning times" role="group">
              <div className={s.mbdTrack} aria-hidden="true">
                {early > 0 && <span className={s.mbdEarly} style={{ flexGrow: early }} />}<span className={s.mbdBooked} style={{ flexGrow: total }} />{clean > 0 && <span className={s.mbdClean} style={{ flexGrow: clean }} />}
              </div>
              <dl className={s.mbdStops}>
                {early > 0 && <div><dt><i className={s.mbdEarly} />Entry</dt><dd>{at(Date.parse(r.startUtc) - early)}</dd></div>}
                <div><dt><i className={s.mbdBooked} />Start</dt><dd>{localTime(r.startUtc, tz)}</dd></div>
                <div><dt><i className={s.mbdBooked} />End</dt><dd>{localTime(r.endUtc, tz)}</dd></div>
                {clean > 0 && <div><dt><i className={s.mbdClean} />Clean-up until</dt><dd>{at(Date.parse(r.endUtc) + clean)}</dd></div>}
              </dl>
              <p className={s.mbdFoot}>{hoursNote(facility)}</p>
            </div>
          )}
          {r.reservationType && <section><h4 className={s.mbdLabel}>Reservation Type</h4><p>{r.reservationType}</p></section>}
          <section>
            <h4 className={s.mbdLabel}>{r.space === 'Kitchen' ? 'Equipment' : 'Space'}</h4>
            <EquipmentRows key={r.requestId} items={items} />
          </section>
          <section>
            <h4 className={s.mbdLabel}>Message from Flavors</h4>
            <div className={s.mbdMsg}>
              <span className={s.mbdAvatar} aria-hidden="true"><RefIcon name="message-square" size={16} /></span>
              <p>{r.note || sentOutcome(r).detail || 'No message yet.'}</p>
            </div>
            {r.cancelRequested && r.status !== 'Cancelled' && <p className={s.muted}>Cancellation requested. Flavors will reply here.</p>}
            {r.hoursKept && <p className={s.muted}>Cancelled by Flavors. The hours for this reservation were not returned.</p>}
            {r.extension && <p className={s.muted}>Additional Hours until {localTime(r.extension.endUtc, tz)}: {r.extension.outcome || 'sent, waiting for Flavors'}</p>}
          </section>
          <details className={s.mbdMore}>
            <summary>Reservation Guidelines<RefIcon name="chevron-down" size={16} /></summary>
            <div className={s.mbdGl}>
              {RESERVATION_GUIDELINES.map(g => (
                <section key={g.heading}>
                  <h4><RefIcon name={g.icon} size={16} />{g.heading}</h4>
                  {g.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                </section>
              ))}
            </div>
          </details>
        </div>
      </Sheet>
    );
  };

  const upcoming: IMyRequest[] = all.filter(r => Date.parse(r.endUtc) > now && r.status !== 'Cancelled' && r.status !== 'Declined').sort((x, y) => Date.parse(x.startUtc) - Date.parse(y.startUtc));
  const liveNow: IMyRequest | undefined = upcoming.filter(r => r.status === 'Approved' && Date.parse(r.startUtc) <= now && !out(r))[0];
  const nextUp: IMyRequest | undefined = upcoming.filter(r => Date.parse(r.startUtc) > now && !out(r))[0] || upcoming.filter(r => !out(r))[0];
  const nextOne: IMyRequest | undefined = liveNow || nextUp;
  const nextYmd: string | undefined = nextOne && localDay(nextOne.startUtc, tz); // the "Next" tag on the strip: never a checked-out one
  const waitingCount: number = upcoming.filter(r => !r.status || r.status === 'Pending').length;
  const monthHours: number = Math.round(hoursThisMonth(all, facility.timeZone, new Date(now)) * 10) / 10;

  return (
    <section aria-label="My Reservations" className={s.mb}>
      <div className={s.pageHead}>
        <div className={`${s.container} ${s.headRow}`}>
          <div className={rf['head-copy']}><h1 className={s.pageTitle}>My Reservations</h1>
            {/* 10 Dec 2026: the figures wait for the first load (skeleton), so "Nothing reserved", 0 and 0 h never flash; none on an error. */}
            {!requests.data && !requests.error && <Skeleton label="Loading your reservation figures" shape="stats" />}
            {requests.data && <dl className={s.factRow}>
              <div><dt>{liveNow ? 'Now' : 'Next'}</dt><dd>{liveNow ? `In the kitchen until ${localTime(liveNow.endUtc, tz)}` : nextUp ? `${facilityDayLabel(localDay(nextUp.startUtc, tz), todayYmd)}, ${localTime(nextUp.startUtc, tz)}` : 'Nothing reserved'}</dd></div>
              <div><dt>Waiting</dt><dd>{waitingCount}</dd></div>
              <div><dt>This Month</dt><dd>{monthHours} h</dd></div>
            </dl>}
          </div>
          <div className={s.row}>
            <Segmented<'upcoming' | 'past'> label="Show" value={view} onChange={setView} items={[{ key: 'upcoming', label: 'Upcoming' }, { key: 'past', label: 'Reservation History' }]} />
            {props.onCheckIn && tabOn('checkin') && headAction && <button type="button" className={`${s.btn} ${s.btnTonal}`} onClick={() => props.onCheckIn!(headAction.r.requestId, headAction.act === 'checkout' ? 'Exit' : 'Entry')}><RefIcon name="clipboard-check" size={17} />{headAction.act === 'checkout' ? 'Check-Out' : 'Check-In'}</button>}
          </div>
        </div>
      </div>
      <div className={s.container}>
        {done && <div className={s.okBar} role="status">{done}<button type="button" className={s.linkBtn} onClick={() => setDone(undefined)}>Dismiss</button></div>}
        {error && <div className={s.errorPanel} role="alert">{error}</div>}
        {requests.error && <div className={s.errorPanel} role="alert">{`Could not load your reservations. ${requests.error}`}</div>}

        <div key={view} className={s.pane} data-dir={pdir}>
        {(() => {
          const stripLabel: string = view === 'past' ? 'Last 31 days, reserved days marked' : 'Next 31 days, reserved days marked';
          const lead: string[] = view === 'upcoming' ? Array.from({ length: 14 }, (_, i) => addDays(todayYmd, i - 14)) : [];
          const days: string[] = lead.concat(strip.map(d => d.ymd));
          const past = view === 'upcoming' ? (ymd: string): boolean => ymd < todayYmd : undefined;
          const marker = (ymd: string): string | undefined => { const d = byDay.get(ymd); return d && d.booked ? STRIP_TONE[d.status || ''] : undefined; };
          const describe = (ymd: string): string => {
            const d = byDay.get(ymd);
            const what: string = !d || !d.booked ? '' : d.status === 'Approved' ? 'approved' : d.status === 'Pending' ? 'waiting for approval' : 'approved and waiting';
            return `${d && d.booked ? `, ${d.count} ${d.count === 1 ? 'reservation' : 'reservations'} ${what}${d.firstStartUtc ? ` from ${localTime(d.firstStartUtc, tz)}` : ', continues overnight'}` : ''}${view === 'upcoming' && ymd === nextYmd ? ', next reservation' : ''}`;
          };
          const cell = (ymd: string): React.ReactNode => {
            const d = byDay.get(ymd);
            const dt = new Date(`${ymd}T12:00:00Z`);
            return (
              <>
                {view === 'upcoming' && ymd === nextYmd && <em className={ds.tag} aria-hidden="true">Next</em>}
                <span className={ds.wd}>{new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(dt)}</span><b className={ds.num}>{dt.getUTCDate()}</b>
                {d && d.booked && <small className={ds.time} aria-hidden="true">{d.firstStartUtc ? shortTime(d.firstStartUtc) : 'cont.'}</small>}
              </>
            );
          };
          // One date picker at every size (7 Dec 2026): the same flat strip as Reservations, on phones too.
          return <DateStrip days={days} value={stripValue} onChange={pickStripDay} renderDay={cell} markers={marker} describe={describe} label={stripLabel} today={todayYmd} disabled={past} horizonDays={view === 'past' ? 0 : 365} showToday />;
        })()}

        {!requests.data && !requests.error && <Skeleton label="Loading your reservations" shape="rows" />}
        {requests.data && groups.length === 0 && (
          <div className={s.mbEmpty}><EquipmentArt hint="Stove" size="md" /><div><strong>{view === 'upcoming' ? 'No upcoming reservations' : 'No past reservations yet'}</strong><p>{view === 'upcoming' ? 'Pick a day and your hours.' : 'Finished reservations appear here.'}</p></div>{view === 'upcoming' && !props.readOnly && <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={onBook}>Make a Reservation</button>}</div>
        )}
        {/* 1.17.15: one card per date (device clock); inside it each booking is a block under its time, split by hairlines. */}
        <div className={`${s.mbList} ${s.mbDays}`}>
          {groups.slice(0, view === 'past' ? 20 : 60).map(g => {
            return (
              <section key={g.day} id={`day-${g.day}`} className={s.mbDay} aria-label={facilityDayLabel(g.day, todayYmd)} data-testid="booking-day">
                <h2 className={s.mbDayHead}><b>{agendaDayHeader(g.day, todayYmd)}</b>{g.requests.length > 1 && <em className={s.mbDayCount}>{g.requests.length} reservations</em>}</h2>
                <ul className={s.mbTickets}>
                  {g.requests.map(r => {
                    const st: number = Date.parse(r.startUtc); const en: number = Date.parse(r.endUtc);
                    const live: boolean = r.status === 'Approved' && now >= st && now < en && !out(r);
                    const units: IResource[] = (r.equipmentIds || []).map(artOf).filter((u): u is IResource => !!u && u.category !== 'Prep table');
                    const chips: string[] = equipmentChips(r.space, r.equipmentIds, resources);
                    const named: boolean = !!r.reservationType && chips.length === 1 && chips[0] === r.space; // no piece named: the type is the name, not a bare space
                    return (
                      <li key={r.requestId} data-booking={r.requestId} className={`${live ? s.mbLive : ''} ${view === 'past' || r.status === 'Cancelled' || r.status === 'Declined' ? s.mbPast : ''}`}>
                        <div className={s.mbBlockMain}>
                        <button type="button" className={s.mbTicket} onClick={() => setOpenId(r.requestId)} aria-label={`${dateParts(r.startUtc, r.endUtc, tz).time}, ${statusText(r)}. Open details`}>
                          <span className={s.mbWhen}><b>{blockTimeHeader(r.startUtc, r.endUtc, tz)}</b><em>{lengthOf(r)}</em></span>
                          <span className={s.mbBody}>
                            {live && <span className={s.mbNow}><i aria-hidden="true" />In the kitchen until {localTime(r.endUtc, tz)}</span>}
                            {r.reservationType && !named && equipmentSummary(chips).toLowerCase() !== r.reservationType.toLowerCase() && <small className={s.muted}>{r.reservationType}</small>}
                            <strong className={s.kitChips} data-testid="row-equipment">{named ? r.reservationType : equipmentSummary(chips) || r.reservationType || r.space}</strong>
                            {r.note && <em className={s.mbNote}>{r.note}</em>}
                          </span>
                          {(r.status === 'Cancelled' || r.status === 'Declined') && <span className={s.mbStatus} data-tone={TONE[r.status]} data-testid="row-status">{stampText(r)}</span>}
                        </button>
                        {r.status !== 'Cancelled' && r.status !== 'Declined' && <BookingProgress status={r.status} live={live} past={view === 'past'} checkedIn={checkedState(props.checkIns, r.requestId).entry} checkedOut={checkedState(props.checkIns, r.requestId).exit} />}
                        </div>
                        {/* 1.17.16: a fixed 96 x 72 thumbnail beside the block (not on phone, as before); the "+N" chip already counts the rest. */}
                        {size !== 'phone' && units.length > 0 && <EquipmentArt unit={units[0]} size="md" />}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        </div>
      </div>

      {open && drawer(open)}
      {confirm && (
        <Sheet title={isPending(confirm) ? 'Withdraw This Request?' : canSelfCancel(confirm.startUtc, now) ? 'Cancel This Reservation?' : 'Ask Flavors to Cancel?'} side="center" onClose={() => !busy && setConfirm(undefined)}
          footer={<div className={s.row}><button type="button" className={`${s.btn} ${s.btnInk}`} onClick={sendCancel} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : isPending(confirm) ? 'Yes, Withdraw' : 'Yes, Send'}</button><button type="button" className={s.btn} onClick={() => setConfirm(undefined)} disabled={busy}>{isPending(confirm) ? 'Keep Request' : 'Keep Reservation'}</button></div>}>
          <p>{`${confirm.space}, ${formatWhen(confirm.startUtc, confirm.endUtc, tz)}. `}{isPending(confirm)
            ? (canSelfCancel(confirm.startUtc, now) ? 'Flavors has not approved it yet. It will be withdrawn.' : 'Flavors has not approved it yet. It starts in less than 24 hours, so Flavors staff confirm the withdrawal.')
            : canSelfCancel(confirm.startUtc, now) ? 'It is 24 hours or more away, so it will be cancelled and your hours returned.' : 'It is less than 24 hours away, so Flavors staff review it. They decide whether to cancel it and whether your hours are returned.'}</p>
          {!isPending(confirm) && !canSelfCancel(confirm.startUtc, now) && (
            <label className={s.inline}><span>Message to Flavors (optional)</span>
              <textarea value={cancelMsg} maxLength={500} rows={3} placeholder="For example: a supplier delivery fell through" onChange={e => setCancelMsg(e.target.value)} />
            </label>
          )}
        </Sheet>
      )}
      {extend && (
        <Sheet title="Extend Your Reservation" side="center" onClose={() => !busy && setExtend(undefined)}
          footer={<div className={s.row}><button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={sendExtend} disabled={busy}>{busy ? <><WaveLoader />Sending…</> : 'Send Request'}</button><button type="button" className={s.btn} onClick={() => setExtend(undefined)} disabled={busy}>Close</button></div>}>
          <p>{`${extend.space}, ${formatWhen(extend.startUtc, extend.endUtc, tz)}.`}</p>
          <label className={s.inline}><span>{`New end time (${tz})`}</span><input type="time" value={newEnd} onChange={e => setNewEnd(e.target.value)} required /></label>
          {extendError && <p className={s.problems} role="alert">{extendError}</p>}
        </Sheet>
      )}
    </section>
  );
}
