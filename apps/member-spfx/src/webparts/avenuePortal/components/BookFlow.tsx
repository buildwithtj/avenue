import * as React from 'react';
import { PageHead, RefIcon, shortSite } from './RefUi';
import s from './Site.module.scss';
import {
  type BookingMode, type ISelectionInput, type ISelectionResult, DEFAULT_MIN_PREP_TABLES, DINING_KEY,
  buildBusyMap, cookingUnits, dayTimeline, hoursPreview, prepTables, unitStatus, validateSelection
} from '../../../avenue/availability';
import { formatPrice } from '../../../avenue/billing';
import { hoursUsed, monthPhrase } from '../../../avenue/booking';
import { type ReservationKind, RESERVATION_TYPES, assistanceMessage, equipmentClash, reservationType, selectionToRequest, sentOutcome } from '../../../avenue/bookingFlow';
import { addDays, displayTimeZone, localDay, localTime, sameClock, zoneOffsetLabel } from '../../../avenue/calendar';
import type { IBookingRequestInput, IDiningTable, IFacility, IMyMembership, IMyRequest, IResource } from '../../../avenue/contracts';
import { CANCEL_NOTICE_HOURS } from '../../../avenue/copy';
import { bookingWindows } from '../../../avenue/windows';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { hoursLabel, lengthBounds, lengthLabel, minuteToUtc } from '../../../avenue/ui-helpers';
import { categoryGroups } from '../../../avenue/ui-view';
import { EquipmentArt } from './EquipmentArt';
import { EquipmentList } from './EquipmentList';
import { formatWhen, useCalendarDay, useLoad } from './ui';
import { Skeleton, WaveLoader } from './Loaders';
import { buzz, celebrate, toast } from './feedback';
import { ClockPicker } from './ClockPicker';
import { Sheet } from './Sheet';
import ds from './DateSelect.module.scss';
import { DateStrip } from './DateStrip';
import { useSize } from './motion';
import { popIn, useFlipList, useSheetMotion } from './gsapMotion';

export interface IBookFlowProps {
  source: AvenueReadSource;
  facility: IFacility;
  resources: IResource[];
  tables: IDiningTable[];
  onSent: () => void;
  userEmail?: string;
  /** Equipment picked elsewhere in the portal: starts the request with this piece ticked. */
  preselectUnit?: string;
  /** Reservation type chosen before opening (e.g. from Home). */
  preselectKind?: ReservationKind;
  /** Day picked on Home or the Open calendar (YYYY-MM-DD, device clock). */
  preselectDay?: string;
  /** Start picked on the Open calendar: minutes after midnight of preselectDay, device clock. */
  preselectStart?: number;
  /** Opens another portal tab ("How booking works" goes to Policies and help). */
  onNavigate?: (tab: 'policies') => void;
}

const KIND_ICON: Record<ReservationKind, string> = { 'cook-station': 'cooking-pot', 'private-event': 'sparkles', 'client-tasting': 'utensils', inspection: 'clipboard-check' };

type MarkState = 'sending' | 'checking' | 'approved' | 'waiting' | 'declined' | 'cancelled';
/** Loader ring while sending, then the ring draws closed and a tick draws in; gold burst on approval, shake on decline. */
function SendMark(props: { state: MarkState }): React.ReactElement {
  const st: MarkState = props.state;
  const bad: boolean = st === 'declined' || st === 'cancelled';
  return (
    <div className={`${s.sendMark} ${st === 'sending' ? s.smSpin : ''} ${st === 'approved' ? s.smGold : ''} ${bad ? s.smBad : ''}`} aria-hidden="true" data-state={st}>
      <svg viewBox="0 0 64 64">
        <circle className={s.smTrack} cx="32" cy="32" r="28" />
        <circle className={s.smRing} cx="32" cy="32" r="28" />
        {st !== 'sending' && !bad && <path className={s.smTick} d="M20 33l8 8 16-17" />}
        {bad && <path className={s.smTick} d="M32 19v17M32 44v1" />}
      </svg>
      {st === 'approved' && <span className={s.smBurst}>{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <i key={i} style={{ transform: `rotate(${i * 45}deg)` }} />)}</span>}
    </div>
  );
}

/**
 * BOOK: left column picks the window (what, day, start time, then end time); right column lists the equipment with its
 * availability for that window right under each piece. Taken pieces offer the next start time they are free.
 * The request always goes to Flavors; nothing is booked until it is approved.
 */
export default function BookFlow(props: IBookFlowProps): React.ReactElement {
  const { source, facility, resources, tables, userEmail } = props;
  const tz: string = displayTimeZone(facility);
  const baseBounds = lengthBounds(facility);
  const minPrep: number = facility.minPrepTables === undefined ? DEFAULT_MIN_PREP_TABLES : facility.minPrepTables;
  const cooking: IResource[] = cookingUnits(resources);
  const prep: IResource[] = prepTables(resources);
  const maxPrep: number = Math.max(prep.length, minPrep);
  const totalSeats: number | undefined = tables.length > 0 ? tables.reduce((a, t) => a + t.seats, 0) : undefined;
  const catalog: { equipmentIds: string[]; totalSeats?: number } = { equipmentIds: resources.map(r => r.resourceId), totalSeats };
  const today: string = localDay(new Date(), tz);

  const pre: boolean = !!props.preselectUnit && cooking.some(u => u.resourceId === props.preselectUnit);
  const [reviewOpen, setReviewOpen] = React.useState<boolean>(false);
  const size = useSize();
  const reviewRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const cartRef: React.RefObject<HTMLUListElement> = React.useRef<HTMLUListElement>(null);
  const closeSheet = useSheetMotion(reviewRef, reviewOpen, size === 'phone');
  const [kind, setKind] = React.useState<ReservationKind>(props.preselectKind || 'cook-station');
  const rt = reservationType(kind);
  const mode: BookingMode = rt.mode;
  // Client sheet (19 Nov 2026): private events are booked as 4 / 6 / 8 / 12-hour packages, so the shortest is 4 hours (UI limit; further hours are extra).
  const bounds = mode === 'private-event' ? { ...baseBounds, min: Math.max(baseBounds.min, 240), max: Math.max(baseBounds.max, 240) } : baseBounds;
  const preOk: boolean = !!props.preselectDay && props.preselectDay >= today;
  const preStart: number | undefined = preOk ? props.preselectStart : undefined;
  const [day, setDay] = React.useState<string>(preOk && props.preselectDay ? props.preselectDay : today);
  const [startMin, setStartMin] = React.useState<number | undefined>(preStart);
  const [endMin, setEndMin] = React.useState<number | undefined>(preStart === undefined ? undefined : preStart + Math.max(bounds.min, Math.min(120, bounds.max)));
  const [unitIds, setUnitIds] = React.useState<string[]>(pre && props.preselectUnit ? [props.preselectUnit] : []);
  const [prepCount, setPrepCount] = React.useState<number>(minPrep);
  const [people, setPeople] = React.useState<string>('');
  const [errors, setErrors] = React.useState<string[]>([]);
  const [sending, setSending] = React.useState<boolean>(false);
  const [sentId, setSentId] = React.useState<string | undefined>();
  const [sentRequest, setSentRequest] = React.useState<IMyRequest | undefined>();
  const [sentSummary, setSentSummary] = React.useState<string>('');
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);

  const cal = useCalendarDay(source, day, 3);
  const busy = React.useMemo(() => buildBusyMap(cal.entries, undefined, (facility.earlyEntryMinutes || 0) + (facility.cleanupMinutes || 0)), [cal.entries, facility.earlyEntryMinutes, facility.cleanupMinutes]);
  const timeline = React.useMemo(() => dayTimeline(resources.concat({ resourceId: DINING_KEY, title: 'Dining room', kind: 'Space', sortOrder: 100000 }), busy, day, tz), [resources, busy, day, tz]);
  const me = useLoad<{ membership?: IMyMembership; requests: IMyRequest[] }>(async () => {
    const [membership, requests] = await Promise.all([
      userEmail ? source.getMyMembership(userEmail).catch(() => undefined) : Promise.resolve(undefined),
      source.listMyRequests().catch((): IMyRequest[] => [])
    ]);
    return { membership, requests };
  }, [source, userEmail]);

  // After sending, ask the member's own request list for the flow's answer (about two minutes).
  React.useEffect(() => {
    if (!sentId) { return undefined; }
    let live: boolean = true;
    let tries: number = 0;
    const timer: { id?: number } = {};
    const poll = (): void => {
      source.listMyRequests().then(rs => {
        if (!live) { return; }
        const mine: IMyRequest | undefined = rs.filter(r => r.requestId === sentId)[0];
        setSentRequest(mine);
        tries += 1;
        if (!(mine && mine.status) && tries < 15) { timer.id = window.setTimeout(poll, 8000); }
      }).catch(() => { if (live && tries < 15) { tries += 1; timer.id = window.setTimeout(poll, 8000); } });
    };
    timer.id = window.setTimeout(poll, 3000);
    return () => { live = false; window.clearTimeout(timer.id); };
  }, [source, sentId]);

  const finalSeen: React.MutableRefObject<string> = React.useRef<string>('');
  React.useEffect(() => {
    const st: string | undefined = sentRequest && sentRequest.status;
    if (!sentId || !st || finalSeen.current === `${sentId}|${st}`) { return; }
    finalSeen.current = `${sentId}|${st}`;
    if (st === 'Approved') { toast('Approved. Your reservation is confirmed.'); } else if (st === 'Declined') { toast('Flavors did not accept this request.', 'bad'); } else if (st === 'Pending') { toast('Sent to Flavors for a decision.', 'info'); }
  }, [sentId, sentRequest]);
  const title = (id: string): string => (resources.filter(r => r.resourceId === id)[0] || { title: id }).title;
  const peopleNum: number = people === '' ? NaN : Number(people);
  const peopleOk: boolean = Number.isInteger(peopleNum) && peopleNum >= 1 && (totalSeats === undefined || peopleNum <= totalSeats);
  const lengthMin: number = startMin !== undefined && endMin !== undefined ? endMin - startMin : bounds.min;
  const sel = (ids: string[], m: number, len: number = lengthMin): ISelectionInput => ({
    mode, unitIds: ids, prepTableCount: prepCount, startUtc: minuteToUtc(timeline, m), endUtc: minuteToUtc(timeline, m + len),
    units: resources, busy, facility, nowMs: Date.now()
  });
  // A start time is offered when the kitchen could take it at all (not past, whole kitchen / dining free, prep tables free).
  const slotOk = (m: number, len: number = lengthMin): boolean => {
    const r: ISelectionResult = validateSelection(sel(mode === 'equipment' ? [] : unitIds, m, len));
    return r.unavailable.length === 0 && !r.problems.some(p => /in the past|prep tables? (is|are) free|refrigerator is free/.test(p));
  };
  const starts: number[] = [];
  const nowMs: number = Date.now();
  // Open 24 hours (client sheet, Booking Rules): any start from midnight on the step.
  for (let m: number = 0; m <= timeline.totalMinutes - bounds.min; m += bounds.step) { if (Date.parse(minuteToUtc(timeline, m)) > nowMs) { starts.push(m); } }
  const timed: boolean = startMin !== undefined && endMin !== undefined;
  const result: ISelectionResult | undefined = timed && startMin !== undefined ? validateSelection(sel(unitIds, startMin)) : undefined;
  // Client, 3 Dec 2026: a picked piece someone already has at this time is a warning with three choices, not a removal or a block.
  const clash = result && mode === 'equipment' ? equipmentClash(result.unavailable, unitIds) : [];
  const [assist, setAssist] = React.useState<boolean>(false);
  const clashKey: string = clash.map(c => c.unitId).join('|');
  React.useEffect(() => { setAssist(false); }, [clashKey, startMin, endMin, day]);
  const problems: string[] = result ? result.problems.filter(p => !clash.some(c => p.indexOf(`${c.title} is reserved until`) === 0)) : [];
  if (rt.dining && !peopleOk) { problems.push(totalSeats !== undefined && peopleNum > totalSeats ? `The dining room seats ${totalSeats}.` : 'Enter how many people are coming.'); }
  const startUtc: string | undefined = timed && startMin !== undefined ? minuteToUtc(timeline, startMin) : undefined;
  const endUtc: string | undefined = timed && endMin !== undefined ? minuteToUtc(timeline, endMin) : undefined;

  const planHours: number | undefined = me.data && me.data.membership ? me.data.membership.monthlyHours : undefined;
  const rate: number | undefined = me.data && me.data.membership ? me.data.membership.extraHourRate : undefined;
  // Plan hours: this booking against the plan, and an extra-hours estimate only when it goes over.
  // The short figures (thisH, usedOf, leftAfter, month) are the review sheet's row of three; uses/left are the cart's sentences.
  let usage: { uses: string; left?: string; extra?: string; thisH: string; usedOf: string; leftAfter?: string; month: string } | undefined;
  if (planHours !== undefined && startUtc && endUtc && me.data) {
    // The booking's own facility-local month, named when it is not the current one (a December booking is not "this month").
    const used: number = hoursUsed(me.data.requests, facility.timeZone, new Date(startUtc), me.data.membership ? me.data.membership.hoursByPeriod : undefined);
    const month: string = monthPhrase(startUtc, Date.now(), facility.timeZone);
    const p = hoursPreview(Date.parse(endUtc) - Date.parse(startUtc), planHours, used);
    // Extra time added by THIS booking only: a member already over plan is not charged the month's earlier overage again here.
    const extraThis: number = Math.round((p.over - Math.max(0, used - planHours)) * 100) / 100;
    usage = {
      uses: `This reservation: ${hoursLabel(p.thisBooking)} · ${Math.round(used * 100) / 100} of ${planHours} plan hours used ${month}`, left: p.over > 0 ? undefined : `${hoursLabel(p.leftAfter)} left ${month} after this reservation`,
      thisH: hoursLabel(p.thisBooking), usedOf: `${Math.round(used * 100) / 100} of ${hoursLabel(planHours)}`, leftAfter: p.over > 0 ? undefined : hoursLabel(p.leftAfter), month
    };
    if (extraThis > 0) {
      const usd: string | undefined = rate !== undefined ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(extraThis * rate) : undefined;
      usage.extra = `${extraThis >= p.thisBooking ? 'All of it is extra time' : `${hoursLabel(extraThis)} of it is extra time`}${usd ? `: ${hoursLabel(extraThis)} × ${formatPrice(Math.round((rate || 0) * 100))} = ${usd}` : ''} (estimate, billed with your next payment)`;
    }
  }
  const fridge: string | undefined = result ? result.resolvedUnitIds.filter(id => resources.some(r => r.resourceId === id && r.category === 'Fridge'))[0] : undefined;
  const prepShown: number = result && result.resolvedUnitIds.length > 0 ? result.resolvedUnitIds.filter(id => prep.some(p => p.resourceId === id)).length : prepCount;
  const groupOf = (id: string): string => (categoryGroups(resources).filter(g => g.units.some(u => u.resourceId === id))[0] || { title: 'Equipment' }).title;
  // What is in "Your booking": picked pieces (removable), then what comes with them.
  // `included` pieces come with the booking (prep tables, the fridge): shown with a small "included" tag, not in brackets.
  const rows: { id: string; label: string; group: string; removable: boolean; included?: boolean }[] = mode === 'equipment'
    ? (rt.dining ? [{ id: DINING_KEY, label: `Dining room${peopleOk ? ` · ${peopleNum} people` : ''}`, group: 'Dining room', removable: false }] : []).concat(unitIds.map((id): { id: string; label: string; group: string; removable: boolean; included?: boolean } => ({ id, label: title(id), group: groupOf(id), removable: true }))
      .concat(prepShown > 0 ? [{ id: 'prep', label: `${prepShown} prep ${prepShown === 1 ? 'table' : 'tables'}`, group: 'Included', removable: false, included: true }] : [])
      .concat(fridge ? [{ id: fridge, label: title(fridge), group: 'Included', removable: false, included: true }] : []))
    : [{ id: mode, label: 'Kitchen and dining room', group: rt.title, removable: false }];
  const inclTag = (x: { included?: boolean }): React.ReactNode => (x.included ? <em className={s.rvTag}>included</em> : undefined);
  const itemCount: number = mode === 'equipment' ? rows.length : 1;

  // Why Review is not available yet, in the member's words (first reason wins).
  // The request flow accepts bookings only from an Active membership (flows/expressions.md: "exactly one ACTIVE membership").
  // Say so here, before the member picks anything, instead of letting them send a request that comes back refused.
  const mStatus: string | undefined = me.data && me.data.membership ? me.data.membership.status : undefined;
  const notActive: boolean = !!mStatus && mStatus !== 'Active';
  const settingUp: boolean = mStatus === 'Onboarding' || mStatus === 'Invited' || mStatus === 'Paid';
  const missing: string | undefined = notActive ? 'Reservations open once Flavors approves your account'
    : !timed ? 'Pick your hours'
    : itemCount === 0 ? 'Add at least one item'
    : problems.length > 0 ? problems[0]
    : startMin !== undefined && !slotOk(startMin) ? 'Those hours are no longer free. Pick other hours.'
    : clash.length > 0 && !assist ? 'Pick another time, other equipment, or request assistance' : undefined;
  const ready: boolean = missing === undefined;
  const capture = useFlipList(cartRef, rows.map(x => x.id).join('|'));
  const removeUnit = (id: string): void => { buzz('tap'); capture(); setUnitIds(unitIds.filter(x => x !== id)); };
  const openReview = (): void => { if (!ready) { return; } buzz('tap'); setErrors([]); setReviewOpen(true); };
  // Closing after a send starts a fresh booking, so the same request is not sent twice. Stable, so the Sheet does not
  // re-run its focus effect on every render (polling re-renders while it is open).
  const sentRef: React.MutableRefObject<string | undefined> = React.useRef<string | undefined>();
  sentRef.current = sentId;
  const closeReview = React.useCallback((): void => {
    closeSheet(() => {
      setReviewOpen(false);
      if (sentRef.current) { setSentId(undefined); setSentRequest(undefined); setStartMin(undefined); setEndMin(undefined); setUnitIds([]); setErrors([]); }
    });
  }, [closeSheet]);
  const send = (): void => {
    if (inFlight.current || sending || !result || startUtc === undefined || endUtc === undefined) { return; }
    if (problems.length > 0) { setErrors(problems); return; }
    const body: IBookingRequestInput = selectionToRequest({
      kind, facilityId: facility.facilityId, resolvedUnitIds: result.resolvedUnitIds,
      peopleCount: rt.dining ? peopleNum : undefined, startUtc, endUtc
    });
    const id: string = newSubmissionId('req');
    const when: string = formatWhen(startUtc, endUtc, tz);
    inFlight.current = true;
    setSending(true);
    // Request assistance: the reservation goes as usual (Flavors decides every request) and a message asks staff to check with the holder.
    const help = (): Promise<void> => {
      if (!(assist && clash.length > 0)) { return Promise.resolve(); }
      const m = assistanceMessage({ requestId: id, type: rt.title, when, equipment: clash.map(c => c.title) });
      return source.submitSupportMessage({ facilityId: facility.facilityId, category: 'Booking', subject: m.subject, body: m.body }, newSubmissionId('msg'))
        .catch(() => { toast('Reservation sent, but the note to Flavors was not. Please message Flavors.', 'bad'); });
    };
    source.submitRequest(body, id, catalog, Date.now())
      .then(help)
      .then(() => { setSentSummary(`${rt.title} · ${when}`); setSentId(id); toast('Request sent to Flavors'); celebrate('Request sent'); })
      .catch((err: Error) => { setErrors([`${err.message} Your choices are kept; you can send again.`]); toast('Could not send. Your choices are kept.', 'bad'); })
      .then(() => { inFlight.current = false; setSending(false); }, () => { inFlight.current = false; setSending(false); });
  };

  const at: number = reviewOpen ? 1 : 0;
  const steps: string[] = ['Choose', 'Review'];
  const dayOpts: string[] = Array.from({ length: 60 }, (_, i) => addDays(today, i));
  const fmt = (d: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`));
  const at12 = (m: number): string => (m >= timeline.totalMinutes ? 'Midnight' : localTime(minuteToUtc(timeline, m), tz));
  // 1.17.14: times are the member's device clock (displayTimeZone); say so, and give the kitchen's clock when it differs.
  const zoneLine = (at: string): React.ReactElement => <p className={s.bkZone} data-testid="zone-line">Times are in your time zone ({zoneOffsetLabel(tz, at)})</p>;
  const facilityLine = (a: string, b: string): React.ReactElement | null => sameClock(tz, facility.timeZone, [a, b]) ? null : (
    <p className={s.bkZone} data-testid="facility-clock">{`At ${shortSite(facility.title)}: ${new Intl.DateTimeFormat('en-US', { timeZone: facility.timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(a))} · ${localTime(a, facility.timeZone)} - ${new Intl.DateTimeFormat('en-US', { timeZone: facility.timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(b))}`}</p>
  );
  const okStarts: number[] = starts.filter(m => slotOk(m, bounds.min));
  const pickDay = (d: string): void => { buzz('tap'); setDay(d); setStartMin(undefined); setEndMin(undefined); };
  const pickKind = (k: ReservationKind): void => { buzz('tap'); setKind(k); setUnitIds([]); setStartMin(undefined); setEndMin(undefined); };
  // Taken piece: offer the first start (on the step) when it is free again, keeping the chosen length if the day allows it.
  const moveTo = (untilUtc: string, unitId: string): number | undefined => {
    const raw: number = (Date.parse(untilUtc) - Date.parse(timeline.dayStartUtc)) / 60000;
    const m: number = Math.ceil(raw / bounds.step) * bounds.step;
    return m + lengthMin <= timeline.totalMinutes && slotOk(m, lengthMin) && unitStatus(unitId, minuteToUtc(timeline, m), minuteToUtc(timeline, m + lengthMin), busy).free ? m : undefined;
  };
  // When the kitchen is actually free: consecutive offered starts merge into one window; the gaps between are one block each.
  const windows: { a: number; b: number }[] = [];
  let lastStart: number = -1;
  okStarts.forEach(m => {
    const w = windows[windows.length - 1];
    if (w && m === lastStart + bounds.step) { w.b = Math.min(m + bounds.min, timeline.totalMinutes); } else { windows.push({ a: m, b: Math.min(m + bounds.min, timeline.totalMinutes) }); }
    lastStart = m;
  });
  const blocks: { a: number; b: number; free: boolean }[] = [];
  let cursor: number = starts.length > 0 ? starts[0] : timeline.totalMinutes;
  windows.forEach(w => { if (w.a > cursor) { blocks.push({ a: cursor, b: w.a, free: false }); } blocks.push({ a: w.a, b: w.b, free: true }); cursor = Math.max(cursor, w.b); });
  if (cursor < timeline.totalMinutes && starts.length > 0) { blocks.push({ a: cursor, b: timeline.totalMinutes, free: false }); }
  const win = startMin !== undefined ? windows.filter(w => startMin >= w.a && startMin < w.b)[0] : undefined;
  const defLen: number = Math.max(bounds.min, Math.min(120, bounds.max));
  const pickStart = (a: number): void => {
    buzz('tap');
    const w = windows.filter(k => a >= k.a && a < k.b)[0];
    const keep: number | undefined = startMin !== undefined && endMin !== undefined && w && a + (endMin - startMin) <= w.b ? a + (endMin - startMin) : undefined;
    setStartMin(a);
    setEndMin(keep !== undefined ? keep : Math.min(w ? w.b : timeline.totalMinutes, a + defLen));
  };
  const pickEnd = (m: number): void => { buzz('tap'); setEndMin(m); };
  const [clock, setClock] = React.useState<'start' | 'end' | undefined>(undefined);
  const endOpts: number[] = startMin !== undefined && win ? Array.from({ length: Math.max(0, Math.floor((Math.min(startMin + bounds.max, win.b) - (startMin + bounds.min)) / bounds.step) + 1) }, (_, i) => startMin + bounds.min + i * bounds.step) : [];
  const dur = (m: number): string => { const h: number = Math.floor(m / 60); return `${h > 0 ? `${h} h` : ''}${m % 60 ? ` ${m % 60} min` : ''}`.trim(); };
  const DAY0: number = 0;
  const pastEnd: number = starts.length > 0 ? starts[0] : timeline.totalMinutes;
  const span: number = timeline.totalMinutes - DAY0;
  const pct = (m: number): number => Math.max(0, Math.min(100, ((m - DAY0) / span) * 100));
  const whenText: string | undefined = startUtc && endUtc ? formatWhen(startUtc, endUtc, tz) : undefined;
  const usageLines: React.ReactElement | undefined = usage && (
    <div className={s.bk7Usage}>
      <p><strong>{usage.uses}</strong>{usage.left ? <span>{usage.left}</span> : undefined}</p>
      {usage.extra && <p className={s.bk7Extra}>{usage.extra}</p>}
    </div>
  );
  // Equipment someone already has at the picked time: say so before sending and offer the client's three choices (3 Dec 2026).
  const clashNames: string = clash.map(c => c.title).join(', ');
  const clashPanel: React.ReactElement | undefined = clash.length === 0 ? undefined : (
    <div className={s.clash} role="status" data-testid="clash">
      <p><strong>{clashNames} {clash.length === 1 ? 'is' : 'are'} already reserved at this time.</strong>{assist ? ' Flavors will ask the member who has it about sharing, then confirm.' : ''}</p>
      <div className={s.clashActs}>
        <button type="button" className={s.btn} onClick={() => setClock('start')}>Pick Another Time</button>
        <button type="button" className={s.btn} onClick={() => { capture(); setUnitIds(unitIds.filter(id => !clash.some(c => c.unitId === id))); }}>Pick Other Equipment</button>
        <button type="button" className={`${s.btn} ${assist ? s.btnInk : ''}`} aria-pressed={assist} onClick={() => { buzz('tap'); setAssist(true); }}>{assist ? 'Assistance Requested' : 'Request Assistance'}</button>
      </div>
    </div>
  );
  // Desktop: the "Your reservation" cart column, always in view next to the equipment.
  const cart: React.ReactElement = (
    <aside className={s.bk7Cart} aria-label="Your reservation">
      <h2>Your reservation</h2>
      <p className={s.bk7When}>{whenText ? <><strong>{whenText}</strong><span>{lengthLabel(lengthMin)}</span></> : <span>{rt.title} · no hours picked yet</span>}</p>
      <ul ref={cartRef} className={s.bk7Items}>
        {rows.map(x => (
          <li key={x.id} data-flip-id={x.id}>
            <span>{x.label}{inclTag(x)}</span>
            {x.removable && <button type="button" className={s.bk7Remove} aria-label={`Remove ${x.label}`} onClick={() => removeUnit(x.id)}>×</button>}
          </li>
        ))}
      </ul>
      {usageLines}
      {clashPanel}
      {missing && <p id="bk-why" className={s.bk7Missing} role="status">{missing}</p>}
      <button type="button" className={`${s.btn} ${s.btnCitrus} ${s.bk7Go}`} disabled={!ready} aria-describedby={missing ? 'bk-why' : undefined} title={missing} onClick={openReview}>Review request</button>
      <p className={s.bfFine}>Nothing to pay now.</p>
    </aside>
  );

  // Review sheet, built for scanning: day, then the time large; entry / booked / clean-up as three label-over-value steps.
  const win7 = startUtc && endUtc ? bookingWindows({ startUtc, endUtc }, facility) : undefined;
  const hm = (iso: string): string => localTime(iso, tz);
  const ampm = (t: string): string => t.slice(-2);
  const bookedShort: string = win7 ? (ampm(hm(win7.startUtc)) === ampm(hm(win7.endUtc)) ? `${hm(win7.startUtc).slice(0, -3)} - ${hm(win7.endUtc)}` : `${hm(win7.startUtc)} - ${hm(win7.endUtc)}`) : '';
  const hasEarly: boolean = (facility.earlyEntryMinutes || 0) > 0;
  const hasClean: boolean = (facility.cleanupMinutes || 0) > 0;
  // Nothing is ever charged at this step; it is said only where a payment could be expected (extra hours, an event deposit).
  const payNote: boolean = !!(usage && usage.extra) || mode === 'private-event';
  const outcome = sentOutcome(sentRequest);
  let sheetBody: React.ReactElement;
  let sheetFoot: React.ReactElement;
  if (sentId) {
    sheetBody = (
      <section className={`${s.bk7Sent} ${outcome.state === 'approved' ? s.resultOk : outcome.state === 'declined' ? s.resultBad : ''}`} aria-live="polite" aria-label="Reservation request result">
        <SendMark state={outcome.state as MarkState} />
        <h3>{outcome.final ? outcome.title : 'Request sent. Flavors will confirm'}</h3>
        {outcome.detail && <p>{outcome.detail}</p>}
        <p className={s.muted}>{sentSummary}</p>
        {!outcome.final && <p className={s.muted}><WaveLoader />Checking with Flavors</p>}
        {!outcome.final && <p className={s.muted}>You can close this; the result also appears in My reservations.</p>}
      </section>
    );
    sheetFoot = (
      <div className={s.row}>
        <button type="button" className={`${s.btn} ${s.btnInk}`} onClick={props.onSent}>View my reservations</button>
        <button type="button" className={s.btn} onClick={closeReview}>New reservation</button>
      </div>
    );
  } else {
    sheetBody = (
      <>
        {startUtc && endUtc && win7 && (
          <>
            <header className={s.rvHead} data-testid="review-when">
              <p className={s.rvDay}>{new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(startUtc))}</p>
              <p className={s.rvTime}><strong>{hm(startUtc)} - {hm(endUtc)}</strong><em className={s.rvTag}>{lengthLabel(lengthMin)}</em></p>
              {zoneLine(startUtc)}
              {facilityLine(startUtc, endUtc)}
            </header>
            <ol className={s.rvSteps} aria-label="Your time">
              <li><span className={s.rvLabel}>Entry</span><b>{hm(hasEarly ? win7.entryOpensUtc : startUtc)}</b></li>
              <li><span className={s.rvLabel}>Reserved</span><b>{bookedShort}</b></li>
              <li><span className={s.rvLabel}>Clean-up</span><b>{hasClean ? `until ${hm(win7.cleanupEndsUtc)}` : `out by ${hm(endUtc)}`}</b>{hasClean && <em className={s.rvTag}>free</em>}</li>
            </ol>
          </>
        )}
        <section className={s.rvSec} aria-label={rt.title}>
          <div className={s.rvSecHead}><h3 className={s.rvLabel}>{rt.title}</h3><button type="button" className={s.linkBtn} onClick={closeReview}>Edit</button></div>
          <ul className={s.rvList}>
            {rows.map(x => (
              <li key={x.id}>
                <span>{x.label}{inclTag(x)}</span>
                {x.removable && <button type="button" className={s.linkBtn} aria-label={`Remove ${x.label}`} onClick={() => removeUnit(x.id)}>Remove</button>}
              </li>
            ))}
          </ul>
        </section>
        {assist && clash.length > 0 && (
          <section className={s.rvSec} aria-label="Shared equipment" data-testid="review-assist">
            <h3 className={s.rvLabel}>Shared equipment</h3>
            <p>{clash.map(c => c.title).join(', ')} {clash.length === 1 ? 'is' : 'are'} already reserved for part of this time. Flavors will ask the member who has {clash.length === 1 ? 'it' : 'them'} about sharing, then confirm.</p>
          </section>
        )}
        {usage && (
          <section className={s.rvSec} aria-label="Plan hours" data-testid="review-hours">
            <h3 className={s.rvLabel}>Plan hours {usage.month}</h3>
            <dl className={s.rvFigs}>
              <div><dt>This reservation</dt><dd>{usage.thisH}</dd></div>
              <div><dt>Used</dt><dd>{usage.usedOf}</dd></div>
              {usage.leftAfter && <div><dt>Left after</dt><dd>{usage.leftAfter}</dd></div>}
            </dl>
            {usage.extra && <p className={s.bk7Extra}>{usage.extra}</p>}
          </section>
        )}
        {(errors.length > 0 || problems.length > 0) && <ul className={s.problems} role="alert">{(errors.length > 0 ? errors : problems).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        <p className={s.rvFoot}>{payNote ? 'Nothing to pay now. ' : ''}Free to cancel up to {CANCEL_NOTICE_HOURS} hours before. Flavors confirms each request.</p>
      </>
    );
    sheetFoot = (
      <div className={s.row}>
        <button type="button" className={s.btn} onClick={closeReview} disabled={sending}>Back</button>
        <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={send} disabled={sending || !ready}>{sending ? <><WaveLoader />Sending…</> : 'Send request'}</button>
      </div>
    );
  }

  return (
    <section className={s.bf} aria-label="Make a reservation">
      <div className={s.container}>
        <PageHead eyebrow={props.facility.title} title="Reservations" />
        <div className={s.flowRow}>
        <ol className={s.steps} aria-label="Reservation steps">
          {steps.map((n, i) => <li key={n} className={i < at ? s.stepDone : i === at ? s.stepNow : ''} aria-current={i === at ? 'step' : undefined}><b>{i < at ? '✓' : i + 1}</b>{n}</li>)}
        </ol>
        <span className={s.srOnly}>Pick the type, a day, your hours and the equipment.</span>
          {props.onNavigate && <button type="button" className={s.flowHow} onClick={() => { if (props.onNavigate) { props.onNavigate('policies'); } }}><RefIcon name="circle-question-mark" size={16} />How reservations work</button>}
        </div>
        <div className={`${s.bk} ${size === 'wide' ? s.bk7Wide : ''}`}>
            <div className={s.bkSide} role="group" aria-label="When">
              
              <div className={`${s.bkModes} ${s.modeRow}`} role="group" aria-label="Reservation type">
                {RESERVATION_TYPES.map(w => (
                  <button key={w.kind} type="button" aria-pressed={kind === w.kind} className={`${s.modeCard} ${kind === w.kind ? s.bkModeOn : ''}`} onClick={e => { pickKind(w.kind); const b: HTMLElement = e.currentTarget; if (b.scrollIntoView) { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }}>
                    <span className={`${s.ico3d} ${s.ico44}`} data-tone={w.dining ? 'sky' : w.kind === 'private-event' ? 'gold' : 'teal'}><RefIcon name={KIND_ICON[w.kind]} size={20} /></span>
                    <span className={s.modeLabel}>{w.title}</span>
                    <i className={s.modeCheck} aria-hidden="true"><RefIcon name="check" size={12} /></i>
                  </button>
                ))}
              </div>

              {notActive && (
                <p className={s.bkHold} role="status" data-testid="book-hold">
                  <strong>{settingUp ? 'Your membership is being set up.' : 'Your membership is not active.'}</strong>{' '}
                  {settingUp ? 'You can look at the kitchen and the schedule now. Reservations open once Flavors approves your account; sending your documents is the next step.' : 'Reservations are closed for this account. Please contact Flavors.'}
                </p>
              )}
              <div className={s.bkDateHead}>
                <h2 className={s.bkLabel}>1 · Date</h2>
                {size === 'phone' && <strong>{fmt(day, { month: 'long', year: 'numeric' })}</strong>}
                {size === 'phone' && <label className={s.bkCalBtn} title="Pick any date"><RefIcon name="calendar-days" size={18} /><span>Calendar</span><input type="date" min={today} value={day} aria-label="Pick any date" onChange={e => { if (e.target.value && e.target.value >= today) { pickDay(e.target.value); } }} /></label>}
              </div>
              {(() => {
                const base: string[] = dayOpts.indexOf(day) < 0 ? dayOpts.concat(day) : dayOpts;
                const list: string[] = Array.from({ length: 14 }, (_, i) => addDays(today, i - 14)).concat(base); // past days stay visible but greyed
                const past = (d: string): boolean => d < today;
                const cell = (d: string): React.ReactNode => <><span className={ds.wd}>{fmt(d, { weekday: 'short' })}</span><b className={ds.num}>{fmt(d, { day: 'numeric' })}</b></>;
                // One date picker at every size (UI rule; 4 Dec audit replaced the phone's curved wheel): the straight strip, no card behind it.
                // On a phone the row above ("1 · Date", the month, Calendar) stands in for the strip's own head, so both stay on one line.
                return <DateStrip days={list} value={day} onChange={pickDay} renderDay={cell} label="Pick a day" today={today} disabled={past} showToday hideHead={size === 'phone'} />;
              })()}

              <div className={s.bkHours}>
              <h2 className={s.bkLabel}>2 · Pick your time</h2>
              {zoneLine(startUtc || timeline.dayStartUtc)}
              {!cal.ready ? <Skeleton label="Checking what is reserved" height={120} />
                : windows.length === 0 ? <p className={s.bfEmpty}>Nothing is free on this day for a {rt.title}. Try another day.</p> : (
                  <>
                    <div className={s.bkTimes}>
                      <button type="button" className={s.bkField} aria-haspopup="dialog" onClick={() => setClock('start')}>
                        <span>Start</span>
                        <b>{startMin === undefined ? 'Choose' : at12(startMin)}<RefIcon name="clock-3" size={18} /></b>
                      </button>
                      <button type="button" className={s.bkField} aria-haspopup="dialog" disabled={startMin === undefined || !win} onClick={() => setClock('end')}>
                        <span>End</span>
                        <b>{endMin === undefined ? 'Choose' : at12(endMin)}<RefIcon name="clock-3" size={18} /></b>
                      </button>
                    </div>
                    {clock && <ClockPicker title={clock === 'start' ? 'Start time' : 'End time'} value={clock === 'start' ? startMin : endMin} allowed={clock === 'start' ? okStarts : endOpts} step={bounds.step} format={at12} onPick={clock === 'start' ? pickStart : pickEnd} onClose={() => setClock(undefined)} />}
                    <p className={s.bkSum} aria-live="polite">{timed && startMin !== undefined && endMin !== undefined ? `${dur(endMin - startMin)} · ${at12(startMin)} - ${at12(endMin)}`
                      : `Free ${day === today ? 'today' : `on ${fmt(day, { weekday: 'short', month: 'short', day: 'numeric' })}`}: ${windows.slice(0, 3).map(k => `${at12(k.a)} - ${at12(k.b)}`).join(', ')}${windows.length > 3 ? ` +${windows.length - 3} more` : ''}`}</p>
                    <div className={s.dayTrack} aria-hidden="true">
                      {pastEnd > DAY0 && <i className={s.dtPast} style={{ left: 0, width: `${pct(pastEnd)}%` }} />}
                      {blocks.map((k, i) => <i key={i} className={k.free ? s.dtFree : s.dtBusy} style={{ left: `${pct(k.a)}%`, width: `${pct(k.b) - pct(k.a)}%` }} />)}
                      {timed && startMin !== undefined && endMin !== undefined && <b className={s.dtSel} style={{ left: `${pct(startMin)}%`, width: `${pct(endMin) - pct(startMin)}%` }} />}
                    </div>
                  </>
                )}
              {cal.failed && <p className={s.muted}>We could not check what is reserved. You can still send a request; Flavors will check it.</p>}
              </div>
            </div>

            <div className={s.bkMain}>
              <div className={s.bkHead}>
                <h2>{mode === 'equipment' ? (kind === 'cook-station' ? 'Build your cook station' : 'Your equipment') : rt.title}</h2>
                <p>{timed && startUtc && endUtc ? `Availability for ${formatWhen(startUtc, endUtc, tz)}` : `Availability on ${fmt(day, { weekday: 'short', month: 'short', day: 'numeric' })}. Pick your hours to see what is free then.`}</p>
              </div>

              {mode === 'equipment' && (
                <>
                  {size !== 'wide' && clashPanel}
                  {!cal.ready ? <Skeleton label="Checking what is reserved" shape="rows" /> : <EquipmentList unknown={cal.failed} resources={resources} busy={busy} timeline={timeline} tz={tz} picked={unitIds} startUtc={startUtc} endUtc={endUtc} startMin={startMin} endMin={endMin}
                    bars={size === 'wide'} formatMin={at12} lengthMin={lengthMin}
                    onToggle={(id, btn) => {
                      const on: boolean = unitIds.indexOf(id) >= 0;
                      buzz('tap'); capture();
                      if (!on) { popIn(btn); }
                      setUnitIds(on ? unitIds.filter(x => x !== id) : unitIds.concat(id));
                    }}
                    moveTo={(id, until) => moveTo(until, id)} onMove={m => { buzz('success'); setStartMin(m); setEndMin(m + lengthMin); }} />}
                  <div className={s.bfPrep}>
                    <EquipmentArt hint="Prep table" size="sm" /><div className={s.bkUnitText}><strong>Prep tables</strong><small className={s.prepCap}>Every reservation includes at least {minPrep}</small></div>
                    <div className={s.stepper} role="group" aria-label="Number of prep tables">
                      <button type="button" className={s.iconBtn} aria-label="Fewer prep tables" disabled={prepCount <= minPrep} onClick={() => setPrepCount(prepCount - 1)}>−</button>
                      <b aria-live="polite">{prepCount}</b>
                      <button type="button" className={s.iconBtn} aria-label="More prep tables" disabled={prepCount >= maxPrep || prep.length === 0} onClick={() => setPrepCount(prepCount + 1)}>+</button>
                    </div>
                  </div>
                  {problems.length > 0 && result && startMin !== undefined && <p className={s.inlineErr} role="alert">{problems[0]}</p>}
                </>
              )}

              {rt.dining && (
                <section className={s.bkGroup} aria-label="Guests">
                  <h3>How many guests?</h3>
                  <div className={s.diningForm}>
                    <label className={s.inline}><span>Number of people</span><input type="number" inputMode="numeric" min={1} step={1} value={people} onChange={e => setPeople(e.target.value)} /></label>
                    {totalSeats !== undefined && <button type="button" className={s.btn} onClick={() => setPeople(String(totalSeats))}>Whole room ({totalSeats})</button>}
                  </div>
                  {problems.length > 0 && people !== '' && <p className={s.inlineErr} role="alert">{problems[0]}</p>}
                </section>
              )}

              {mode === 'private-event' && (
                <section className={s.bkGroup} aria-label="Included">
                  <h3>The kitchen and the dining room are yours</h3>
                  <p className={s.muted}>Only times when everything is free are offered.</p>
                  {mode === 'private-event' && <p className={s.muted}>Event packages: 4 hours, 6 hours, 8 hours or 12 hours of access, each with a $500 refundable deposit. Hours beyond your package are added at the member rate. Flavors confirms the price with your request.</p>}
                  {problems.length > 0 && timed && <p className={s.inlineErr} role="alert">{problems[0]}</p>}
                </section>
              )}
            </div>
            {size === 'wide' && cart}
          </div>
        {me.data && me.data.requests.length > 0 && (
          <section className={s.bfRecent} aria-label="Recent reservations">
            <h2>Recent reservations</h2>
            <ul>
              {me.data.requests.slice().sort((a, b) => Date.parse(b.startUtc) - Date.parse(a.startUtc)).slice(0, 3).map(r => (
                <li key={r.requestId}>
                  <span><strong>{r.space === 'Whole facility' ? 'Private Event' : r.space}</strong><em>{formatWhen(r.startUtc, r.endUtc, tz)}</em></span>
                  <b className={s.bfRecentSt} data-status={r.status || 'Pending'}>{r.cancelRequested && r.status !== 'Cancelled' ? 'Cancel requested' : r.status || 'Sent'}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {size !== 'wide' && (
        <div className={`${s.bfBar} ${s.bk7Bar}`} data-floatbar="" data-empty={!timed && (mode !== 'equipment' || unitIds.length === 0) ? '1' : '0'}>
          <div className={s.container}>
            <span className={s.capIco} aria-hidden="true"><span className={`${s.ico3d} ${s.ico40}`}><RefIcon name="cooking-pot" size={18} /></span>{itemCount > 0 && ready && <b key={itemCount} className={s.capBadge}>{itemCount}</b>}</span>
            <span className={s.capText}>
              <span key={ready ? itemCount : 'm'} className={s.bfBarText}>{ready ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${hoursLabel(lengthMin / 60)}` : missing}</span>
              {startUtc && endUtc && <small className={s.capWhen}>{formatWhen(startUtc, endUtc, tz)}</small>}
            </span>
            <button type="button" className={`${s.btn} ${s.btnCitrus} ${s.capGo}`} disabled={!ready} aria-label={ready ? 'Review' : `Review (not yet: ${missing})`} title={missing} onClick={openReview}>Review<RefIcon name="chevron-right" size={16} /></button>
          </div>
        </div>
      )}
      {reviewOpen && (
        <Sheet title={sentId ? 'Request sent' : 'Review and send'} side={size === 'phone' ? 'auto' : 'center'} motion="external" onClose={closeReview} footer={sheetFoot}>
          <div ref={reviewRef} className={s.bk7Review}>{sheetBody}</div>
        </Sheet>
      )}
    </section>
  );
}
