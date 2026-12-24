import * as React from 'react';
import { PageHead, RefIcon, Segmented } from './RefUi';
import s from './Site.module.scss';
import {
  type BookingMode, type ISelectionInput, type ISelectionResult, DEFAULT_MIN_PREP_TABLES, DINING_KEY,
  buildBusyMap, cookingUnits, dayTimeline, prepTables, unitStatus, validateSelection
} from '../../../avenue/availability';
import { hoursUsed, monthPhrase } from '../../../avenue/booking';
import {
  type IAddOnLine, type IAddOnPick, type IAllowance, type ReservationKind, type StorageAnswer, LAST_DAY_TEXT, LAST_RESERVABLE_DAY, RESERVATION_TYPES, STORAGE_ANSWERS, STORAGE_QUESTION,
  NO_ANSWER_YET, SENT_LINES, hoursText, addOnLines, addOnStorageInput, kitchenChargeUsd, addOnsMessage, additionalHoursText, assistanceMessage, hoursFigures, equipmentClash, hasAddOns, ownOverlap, ownOverlapText, memberAllowance, monthStart,
  reservableDay, reservationType, selectionToRequest, sentOutcome, wantsStorage,
  MAX_TASTING_CHAIRS, MAX_TASTING_TABLES, acceptedLine, tastingLine, tastingMessage
} from '../../../avenue/bookingFlow';
import { addDays, displayTimeZone, localDay, localTime, RANGE_DASH, timeRange, zoneLabel } from '../../../avenue/calendar';
import type { IBookingRequestInput, IDiningTable, IFacility, IMyMembership, IMyRequest, IResource } from '../../../avenue/contracts';
import { CLIENT_NAME, CANCEL_NOTICE_HOURS, MEMBER_REFRIGERATOR, STORAGE_NOTICE, STORAGE_NOTICE_TITLE } from '../../../avenue/copy';
import type { IStorageInput } from '../../../avenue/storage';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { money } from '../../../avenue/storageRates';
import { hoursLabel, lengthBounds, lengthLabel, minuteToUtc } from '../../../avenue/ui-helpers';
import { categoryGroups } from '../../../avenue/ui-view';
import { EquipmentArt } from './EquipmentArt';
import { EquipmentList } from './EquipmentList';
import { formatWhen, useCalendarDay, useLoad } from './ui';
import { Skeleton } from './Loaders';
import { buzz, celebrate, chime, toast } from './feedback';
import { TimeRangeBar } from './TimeRangeBar';
import { DateArc } from './DateArc';
import { Sheet } from './Sheet';
import ds from './DateSelect.module.scss';
import rv from './Reservation.module.scss';
import { DateStrip } from './DateStrip';
import { AddOnsStep } from './AddOnsStep';
import { ReservationSummary, SummaryRows, type ISummaryRow } from './ReservationSummary';
import { GuidelinesSheet } from './GuidelinesSheet';
import { PrivateEventForm } from './PrivateEventForm';
import { useSize } from './motion';
import { popIn, useFlipList, useSheetMotion } from './gsapMotion';
import { SentStack, type SentKind } from './Liquid';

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
  onNavigate?: (tab: 'policies' | 'bookings') => void;
  /** False while the section is hidden (sections stay mounted); coming back reloads the member's requests and the day (9 Dec 2026). */
  active?: boolean;
}

type MarkState = 'sending' | 'checking' | 'approved' | 'waiting' | 'declined' | 'cancelled';
/** Reservation Sent (developer, 9 Dec 2026): the exploded card with the liquid (Liquid.tsx SentStack) in place of the old mark. */
const sentKind = (st: MarkState): SentKind => st === 'approved' ? 'approved' : st === 'declined' || st === 'cancelled' ? 'declined' : 'float';

/**
 * Make a Reservation (client Part 2, 5 Dec 2026): Resource -> Date & Time -> Add-Ons -> Reservation Summary.
 * The form: left column the type, the date (month arrows, strip, calendar; today to 12/31/2027) and Requested Time (the slider);
 * right column Equipment & Amenities (Complimentary Equipment, Included Amenities, the Storage Notice and the storage question).
 * Any "Yes" opens Paid Add-Ons (Cook Station, Private Event, Client Tasting only); the Reservation Summary sends the request
 * and one storage request per add-on. Every request goes to Flavors; nothing is reserved until it is approved.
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
  const catalog: { equipmentIds: string[]; totalSeats?: number; timeZone: string } = { equipmentIds: resources.map(r => r.resourceId), totalSeats, timeZone: tz };
  const today: string = localDay(new Date(), tz);

  const pre: boolean = !!props.preselectUnit && cooking.some(u => u.resourceId === props.preselectUnit);
  // Part 2 (5 Dec 2026): Resource and Date & Time on the form, then Add-Ons (when storage is wanted), then the Reservation Summary.
  const [phase, setPhase] = React.useState<'form' | 'addons' | 'summary'>('form');
  const [storageAnswer, setStorageAnswer] = React.useState<StorageAnswer | undefined>();
  const [picks, setPicks] = React.useState<IAddOnPick[]>([]);
  const size = useSize();
  const reviewRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const cartRef: React.RefObject<HTMLUListElement> = React.useRef<HTMLUListElement>(null);
  const topRef: React.RefObject<HTMLElement> = React.useRef<HTMLElement>(null);
  const timeRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const [kind, setKind] = React.useState<ReservationKind>(props.preselectKind || 'cook-station');
  const rt = reservationType(kind);
  const mode: BookingMode = rt.mode;
  const bounds = baseBounds;
  // A private event is its own request (packages, guests, total), not a timed equipment reservation (client, 24 Dec 2026).
  const eventForm: boolean = kind === 'private-event';
  const preOk: boolean = !!props.preselectDay && reservableDay(props.preselectDay, today);
  const preStart: number | undefined = preOk ? props.preselectStart : undefined;
  const [day, setDay] = React.useState<string>(preOk && props.preselectDay ? props.preselectDay : today);
  const [startMin, setStartMin] = React.useState<number | undefined>(preStart);
  const [endMin, setEndMin] = React.useState<number | undefined>(preStart === undefined ? undefined : preStart + Math.max(bounds.min, Math.min(120, bounds.max)));
  const [unitIds, setUnitIds] = React.useState<string[]>(pre && props.preselectUnit ? [props.preselectUnit] : []);
  const [prepCount, setPrepCount] = React.useState<number>(minPrep);
  const [people, setPeople] = React.useState<string>('');
  const [tables_, setTables] = React.useState<string>('');
  const [chairs, setChairs] = React.useState<string>('');
  const [sentRows, setSentRows] = React.useState<{ requested: ISummaryRow[]; addOns: ISummaryRow[]; included: ISummaryRow[] }>({ requested: [], addOns: [], included: [] });
  const [errors, setErrors] = React.useState<string[]>([]);
  const [sending, setSending] = React.useState<boolean>(false);
  const [agreeing, setAgreeing] = React.useState<boolean>(false);
  const [sentId, setSentId] = React.useState<string | undefined>();
  const [sentRequest, setSentRequest] = React.useState<IMyRequest | undefined>();
  const [sentSummary, setSentSummary] = React.useState<string>('');
  const [sentParts, setSentParts] = React.useState<{ resource: string; when: string }>({ resource: '', when: '' });
  const [gaveUp, setGaveUp] = React.useState<boolean>(false);
  const inFlight: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const closeSheet = useSheetMotion(reviewRef, !!sentId, size === 'phone');

  const cal = useCalendarDay(source, day, 3);
  const busy = React.useMemo(() => buildBusyMap(cal.entries, undefined, (facility.earlyEntryMinutes || 0) + (facility.cleanupMinutes || 0)), [cal.entries, facility.earlyEntryMinutes, facility.cleanupMinutes]);
  const timeline = React.useMemo(() => dayTimeline(resources.concat({ resourceId: DINING_KEY, title: 'Dining Room', kind: 'Space', sortOrder: 100000 }), busy, day, tz), [resources, busy, day, tz]);
  const me = useLoad<{ membership?: IMyMembership; requests: IMyRequest[]; failed: boolean }>(async () => {
    let failed: boolean = false;
    const [membership, requests] = await Promise.all([
      userEmail ? source.getMyMembership(userEmail).catch(() => { failed = true; return undefined; }) : Promise.resolve(undefined),
      source.listMyRequests().catch((): IMyRequest[] => { failed = true; return []; })
    ]);
    return { membership, requests, failed };
  }, [source, userEmail]);
  // 9 Dec 2026: coming back to the section reads the member's requests and the day again, so a reservation sent since is not offered.
  const meReload = me.reload; const calReload = cal.reload;
  const wasActive: React.MutableRefObject<boolean> = React.useRef<boolean>(props.active !== false);
  React.useEffect(() => {
    const on: boolean = props.active !== false;
    if (on && !wasActive.current) { meReload(); calReload(); }
    wasActive.current = on;
  }, [props.active]);

  // After sending, ask the member's own request list for the flow's answer (about two minutes).
  React.useEffect(() => {
    if (!sentId) { return undefined; }
    let live: boolean = true;
    let tries: number = 0;
    const timer: { id?: number; poll?: () => void } = {};
    setGaveUp(false);
    // 9 Dec 2026: after 15 tries with no answer the loader stops and one plain line says where the result will appear.
    const again = (answered: boolean): void => {
      tries += 1;
      if (answered) { return; }
      if (tries < 15) { timer.id = window.setTimeout(() => timer.poll!(), 8000); } else { setGaveUp(true); }
    };
    timer.poll = (): void => {
      source.listMyRequests().then(rs => {
        if (!live) { return; }
        const mine: IMyRequest | undefined = rs.filter(r => r.requestId === sentId)[0];
        setSentRequest(mine);
        again(!!(mine && mine.status));
      }).catch(() => { if (live) { again(false); } });
    };
    timer.id = window.setTimeout(timer.poll, 3000);
    return () => { live = false; window.clearTimeout(timer.id); };
  }, [source, sentId]);

  const finalSeen: React.MutableRefObject<string> = React.useRef<string>('');
  React.useEffect(() => {
    const st: string | undefined = sentRequest && sentRequest.status;
    if (!sentId || !st || finalSeen.current === `${sentId}|${st}`) { return; }
    finalSeen.current = `${sentId}|${st}`;
    // The open Reservation Sent sheet says the answer; a toast on top of it covered its buttons.
    if (st === 'Declined') { buzz('warn'); chime('bad'); } else { buzz('success'); chime(st === 'Approved' ? 'ok' : 'info'); }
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
  // [PROPOSED] (developer, 8 Dec 2026) a time that overlaps the member's own Pending or Approved reservation is not offered either.
  // 10 Dec 2026: the request just sent (Reservation Sent still open) is not an overlap with itself, nor counted twice in the hours.
  const mine: IMyRequest[] = me.data ? me.data.requests.filter(r => !sentId || r.requestId !== sentId) : [];
  const slotOk = (m: number, len: number = lengthMin): boolean => {
    const r: ISelectionResult = validateSelection(sel(mode === 'equipment' ? [] : unitIds, m, len));
    return r.unavailable.length === 0 && !r.problems.some(p => /in the past|prep tables? (is|are) available then|refrigerator is available then/.test(p)) &&
      !ownOverlap(mine, minuteToUtc(timeline, m), minuteToUtc(timeline, m + len));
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
  const within = (v: string, max: number): boolean => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max;
  const tastingOk: boolean = within(tables_, MAX_TASTING_TABLES) && within(chairs, MAX_TASTING_CHAIRS);
  if (rt.dining && !peopleOk) { problems.push(totalSeats !== undefined && peopleNum > totalSeats ? `The dining room seats ${totalSeats}.` : 'Enter how many people are coming.'); }
  else if (rt.dining && !tastingOk) { problems.push(`Enter the dining room tables (1 to ${MAX_TASTING_TABLES}) and chairs (1 to ${MAX_TASTING_CHAIRS}).`); }
  const startUtc: string | undefined = timed && startMin !== undefined ? minuteToUtc(timeline, startMin) : undefined;
  const endUtc: string | undefined = timed && endMin !== undefined ? minuteToUtc(timeline, endMin) : undefined;

  const planHours: number | undefined = me.data && me.data.membership ? me.data.membership.monthlyHours : undefined;
  const rate: number | undefined = me.data && me.data.membership ? me.data.membership.extraHourRate : undefined;
  // Member Hours Allowance (Part 2 sec. 2.7): the plan's monthly hours, the hours already used in the reservation's own facility-local
  // month (a December reservation is not "this month"), this reservation, what remains, and Additional Hours only when it goes over.
  let allowance: IAllowance | undefined;
  let month: string = '';
  if (planHours !== undefined && startUtc && endUtc && me.data && !me.data.failed) {
    const used: number = hoursUsed(mine, facility.timeZone, new Date(startUtc), me.data.membership ? me.data.membership.hoursByPeriod : undefined);
    month = monthPhrase(startUtc, Date.now(), facility.timeZone);
    allowance = memberAllowance(planHours, used, (Date.parse(endUtc) - Date.parse(startUtc)) / 3600000);
  }
  const hoursUnknown: boolean = !!me.data && me.data.failed; // the plan or the hours used could not be read: no charge or total is shown
  const fridge: string | undefined = result ? result.resolvedUnitIds.filter(id => resources.some(r => r.resourceId === id && r.category === 'Fridge'))[0] : undefined;
  const prepShown: number = result && result.resolvedUnitIds.length > 0 ? result.resolvedUnitIds.filter(id => prep.some(p => p.resourceId === id)).length : prepCount;
  const groupOf = (id: string): string => (categoryGroups(resources).filter(g => g.units.some(u => u.resourceId === id))[0] || { title: 'Equipment' }).title;
  // What is in the reservation: picked pieces (removable), then what comes with them.
  // `included` pieces come with the reservation (prep tables, the fridge): shown with a small "Included" tag, apart from charges.
  const rows: { id: string; label: string; group: string; removable: boolean; included?: boolean }[] = mode === 'equipment'
    ? (rt.dining ? [{ id: DINING_KEY, label: `Dining Room${peopleOk ? `, ${peopleNum} people` : ''}${tastingOk ? `, ${Number(tables_)} tables, ${Number(chairs)} chairs` : ''}`, group: 'Dining Room', removable: false }] : []).concat(unitIds.map((id): { id: string; label: string; group: string; removable: boolean; included?: boolean } => ({ id, label: title(id), group: groupOf(id), removable: true }))
      .concat(prepShown > 0 ? [{ id: 'prep', label: `${prepShown} Prep ${prepShown === 1 ? 'Table' : 'Tables'}`, group: 'Included', removable: false, included: true }] : [])
      .concat(fridge ? [{ id: fridge, label: MEMBER_REFRIGERATOR.title, group: 'Included', removable: false, included: true }] : []))
    : [{ id: mode, label: 'Kitchen and Dining Room', group: rt.title, removable: false }];
  const itemCount: number = mode === 'equipment' ? rows.length : 1;

  // Why Continue is not available yet, in the member's words (first reason wins).
  // The request flow accepts reservations only from an Active membership (flows/expressions.md: "exactly one ACTIVE membership").
  // Say so here, before the member picks anything, instead of letting them send a request that comes back refused.
  const mStatus: string | undefined = me.data && me.data.membership ? me.data.membership.status : undefined;
  const own: IMyRequest | undefined = startUtc && endUtc ? ownOverlap(mine, startUtc, endUtc) : undefined;
  const notActive: boolean = !!mStatus && mStatus !== 'Active';
  const settingUp: boolean = mStatus === 'Onboarding' || mStatus === 'Invited' || mStatus === 'Paid';
  const addOnsOn: boolean = hasAddOns(kind);
  const missing: string | undefined = notActive ? (settingUp ? 'Reservations open once Flavors Culinary Hub | Hyattsville approves your account' : 'Reservations are closed for this account')
    : day > LAST_RESERVABLE_DAY ? LAST_DAY_TEXT
    : !timed ? 'Choose a time'
    : own ? ownOverlapText(own, formatWhen(own.startUtc, own.endUtc, tz))
    : itemCount === 0 ? 'Add at least one item'
    : problems.length > 0 ? problems[0]
    : startMin !== undefined && !slotOk(startMin) ? 'Those hours are taken. Pick other hours.'
    : clash.length > 0 && !assist ? 'Pick another time, other equipment, or request assistance'
    : addOnsOn && storageAnswer === undefined ? 'Answer the storage question' : undefined;
  const ready: boolean = missing === undefined;
  // Tablet and phone bar (9 Dec 2026): one short line; the full reason stays on the page (the own-overlap line, the inline problem).
  const barWhy: string | undefined = own && !notActive ? `Overlaps your ${localTime(own.startUtc, tz)} reservation` : missing ? missing.replace(/\. .*$/, '').replace(/\.$/, '') : undefined;
  const lines: IAddOnLine[] = addOnsOn && wantsStorage(storageAnswer) ? addOnLines(picks) : [];
  const capture = useFlipList(cartRef, rows.map(x => x.id).join('|'));
  const removeUnit = (id: string): void => { buzz('tap'); capture(); setUnitIds(unitIds.filter(x => x !== id)); };
  const go = (p: 'form' | 'addons' | 'summary'): void => {
    setPhase(p);
    const top: HTMLElement | null = topRef.current;
    if (top && top.scrollIntoView) { top.scrollIntoView({ block: 'start' }); }
  };
  // Any "Yes" to the storage question opens Paid Add-Ons (sec. 2.5); otherwise straight to the Reservation Summary.
  const next = (): void => { if (!ready) { return; } buzz('tap'); setErrors([]); go(addOnsOn && wantsStorage(storageAnswer) ? 'addons' : 'summary'); };
  // Closing after a send starts a fresh reservation, so the same request is not sent twice. Stable, so the Sheet does not
  // re-run its focus effect on every render (polling re-renders while it is open).
  // Sections stay mounted once visited, so leaving for My Reservations must close the sheet too (it lives in document.body).
  const onSent: () => void = props.onSent;
  const closeReview = React.useCallback((then?: () => void): void => {
    closeSheet(() => {
      setSentId(undefined); setSentRequest(undefined); setStartMin(undefined); setEndMin(undefined); setUnitIds([]); setErrors([]); setPicks([]); setStorageAnswer(undefined); setPhase('form');
      if (then) { then(); }
    });
  }, [closeSheet]);
  const viewMine = React.useCallback((): void => closeReview(onSent), [closeReview, onSent]);
  /** Photo for a summary row: the unit's own, else the kind's. */
  const withArt = (x: { id: string; label: string; included?: boolean }): ISummaryRow => ({ ...x, unit: resources.filter(r => r.resourceId === (x.id === 'prep' ? (prep[0] || { resourceId: '' }).resourceId : x.id))[0], hint: x.id === DINING_KEY ? 'dining' : x.id });
  const send = (): void => {
    if (inFlight.current || sending || !result || startUtc === undefined || endUtc === undefined) { return; }
    if (problems.length > 0) { setErrors(problems); return; }
    if (day > LAST_RESERVABLE_DAY) { setErrors([LAST_DAY_TEXT]); return; }
    if (own) { setErrors([ownOverlapText(own, formatWhen(own.startUtc, own.endUtc, tz))]); return; }
    const body: IBookingRequestInput = selectionToRequest({
      kind, facilityId: facility.facilityId, resolvedUnitIds: result.resolvedUnitIds,
      peopleCount: rt.dining ? peopleNum : undefined, startUtc, endUtc
    });
    body.message = [rt.dining ? tastingLine(Number(tables_), Number(chairs)) : '', acceptedLine(Date.now(), tz)].filter(Boolean).join('\n');
    const id: string = newSubmissionId('req');
    const when: string = formatWhen(startUtc, endUtc, tz);
    const whenYear: string = formatWhen(startUtc, endUtc, tz, true); // messages to staff carry the year
    inFlight.current = true;
    setSending(true);
    const note = (m: { subject: string; body: string }): Promise<void> =>
      source.submitSupportMessage({ facilityId: facility.facilityId, category: 'Reservation', subject: m.subject, body: m.body }, newSubmissionId('msg'), undefined, [], ['Reservation']);
    // Request assistance: the reservation goes as usual (Flavors decides every request) and a message asks staff to check with the holder.
    const help = (): Promise<void> => {
      if (!(assist && clash.length > 0)) { return Promise.resolve(); }
      const m = assistanceMessage({ requestId: id, type: rt.title, when: whenYear, equipment: clash.map(c => c.title) });
      return note(m)
        .catch(() => { toast('Reservation sent, but the note to Flavors Culinary Hub | Hyattsville was not. Please message the team.', 'bad'); });
    };
    // Client Tasting: staff see messages, not the request's Message column, so the tables and chairs go to them as one.
    const tasting = (): Promise<void> => {
      if (!rt.dining) { return Promise.resolve(); }
      const m = tastingMessage({ requestId: id, when: whenYear, tables: Number(tables_), chairs: Number(chairs) });
      // The reservation is already sent: a failed note must never read as a failed send.
      return Promise.resolve().then(() => note(m))
        .catch(() => { toast('Reservation sent, but the tables and chairs note was not. Please message the team.', 'bad'); });
    };
    // Paid add-ons: one storage request each (the existing storage flow; staff bill by hand, nothing is charged in Stripe), with the
    // reservation's RequestId in Notes and ReservationRequestId. Any that cannot be sent go to Flavors as one message instead.
    const addOns = (): Promise<void> => {
      const failed: IAddOnLine[] = [];
      return lines.reduce((p: Promise<void>, l) => p.then(() => Promise.resolve()
        .then(() => source.submitStorageRequest(addOnStorageInput(l, facility.facilityId, id) as unknown as IStorageInput, newSubmissionId('sto')))
        .catch(() => { failed.push(l); })), Promise.resolve())
        .then(() => {
          if (failed.length === 0) { return undefined; }
          const m = addOnsMessage(id, failed);
          return note(m)
            .then(() => undefined, () => { toast('Reservation sent, but the add-ons were not. Please message Flavors Culinary Hub | Hyattsville.', 'bad'); });
        });
    };
    source.submitRequest(body, id, catalog, Date.now())
      .then(help)
      .then(tasting)
      .then(addOns)
      .then(() => {
        // Read the member's requests and the day again, so the next reservation does not offer (or allow) the same time (9 Dec 2026).
        me.reload(); cal.reload();
        setSentSummary(`${rt.title}, ${when}`); setSentParts({ resource: rt.title, when: `${when} ${zoneLabel(startUtc, tz)}` });
        setSentRows({ requested: rows.filter(x => !x.included).map(withArt), addOns: lines.map(l => ({ id: l.rate.id, label: `${l.label}, ${l.period}${l.quantity > 1 ? ` x ${l.quantity}` : ''}`, hint: 'fridge' })), included: rows.filter(x => x.included).map(withArt) }); setSentId(id); buzz('success'); chime('ok'); celebrate('Request sent');
      })
      .catch((err: Error) => { setErrors([`${err.message} Your choices are kept; you can send again.`]); toast('Could not send. Your choices are kept.', 'bad'); })
      .then(() => { inFlight.current = false; setSending(false); }, () => { inFlight.current = false; setSending(false); });
  };

  // The numbered step indicator is gone (developer, 8 Dec 2026): each step keeps its own heading, Back/Next and the phone bar.
  const dayOpts: string[] = Array.from({ length: 60 }, (_, i) => addDays(today, i)).filter(d => d <= LAST_RESERVABLE_DAY);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`));
  const at12 = (m: number): string => (m >= timeline.totalMinutes ? 'Midnight' : localTime(minuteToUtc(timeline, m), tz));
  const okStarts: number[] = starts.filter(m => slotOk(m, bounds.min));
  const pickDay = (d: string): void => { if (!reservableDay(d, today)) { return; } buzz('tap'); setDay(d); setStartMin(undefined); setEndMin(undefined); };
  const pickKind = (k: ReservationKind): void => { buzz('tap'); setKind(k); setUnitIds([]); setStartMin(undefined); setEndMin(undefined); if (!hasAddOns(k)) { setStorageAnswer(undefined); setPicks([]); } };
  // Taken piece: offer the first start (on the step) when it is free again, keeping the chosen length if the day allows it.
  const moveTo = (untilUtc: string, unitId: string): number | undefined => {
    const raw: number = (Date.parse(untilUtc) - Date.parse(timeline.dayStartUtc)) / 60000;
    const m: number = Math.ceil(raw / bounds.step) * bounds.step;
    return m + lengthMin <= timeline.totalMinutes && slotOk(m, lengthMin) && unitStatus(unitId, minuteToUtc(timeline, m), minuteToUtc(timeline, m + lengthMin), busy).free ? m : undefined;
  };
  // When the kitchen is actually free: consecutive offered starts merge into one window.
  const windows: { a: number; b: number }[] = [];
  let lastStart: number = -1;
  okStarts.forEach(m => {
    const w = windows[windows.length - 1];
    if (w && m === lastStart + bounds.step) { w.b = Math.min(m + bounds.min, timeline.totalMinutes); } else { windows.push({ a: m, b: Math.min(m + bounds.min, timeline.totalMinutes) }); }
    lastStart = m;
  });
  const defLen: number = Math.max(bounds.min, Math.min(120, bounds.max));
  // Requested Time opens on the first free time of the day (never earlier than now) at the default length; the member drags from there.
  // 9 Dec 2026: it waits for the member's own requests too, so the first window never lands on their own reservation (windows
  // already leave out times that overlap an own Pending, Approved or unanswered request).
  const firstA: number | undefined = windows.length > 0 ? windows[0].a : undefined;
  const firstB: number | undefined = windows.length > 0 ? windows[0].b : undefined;
  const mineReady: boolean = !me.loading;
  React.useEffect(() => {
    if (cal.ready && mineReady && startMin === undefined && firstA !== undefined && firstB !== undefined) { setStartMin(firstA); setEndMin(Math.min(firstB, firstA + defLen)); }
  }, [cal.ready, mineReady, startMin, firstA, firstB, defLen]);
  // Requested Time bar (developer, 15 Dec 2026, replaces the clock dial): shown in the page, no Start/End buttons or sheet; the same rules feed it.
  const win = startMin !== undefined ? windows.filter(w => startMin >= w.a && startMin < w.b)[0] : undefined;
  const pickStart = (a: number): void => {
    buzz('tap');
    const w = windows.filter(k => a >= k.a && a < k.b)[0];
    const keep: number | undefined = startMin !== undefined && endMin !== undefined && w && a + (endMin - startMin) <= w.b ? a + (endMin - startMin) : undefined;
    setStartMin(a);
    setEndMin(keep !== undefined ? keep : Math.min(w ? w.b : timeline.totalMinutes, a + defLen));
  };
  const pickEnd = (m: number): void => { buzz('tap'); setEndMin(m); };
  /** Ends allowed for a start: inside its free window, between the shortest and longest reservation, on the step. */
  const endsFor = (a: number): number[] => { const w = windows.filter(k => a >= k.a && a < k.b)[0]; return w ? Array.from({ length: Math.max(0, Math.floor((Math.min(a + bounds.max, w.b) - (a + bounds.min)) / bounds.step) + 1) }, (_, i) => a + bounds.min + i * bounds.step) : []; };
  const endOpts: number[] = startMin !== undefined && win ? endsFor(startMin) : [];
  // The handles are independent (developer, 15 Dec 2026): a start is offered only where the chosen end stays valid, so moving one never moves the other.
  const startOpts: number[] = endMin !== undefined ? okStarts.filter(a => endsFor(a).indexOf(endMin) >= 0) : okStarts;
  // Tapping another free stretch on the bar moves the reservation there (nearest offered start, as picking a start always did).
  const jumpTo = (m: number): void => { const a: number | undefined = okStarts.reduce<number | undefined>((best, o) => (best === undefined || Math.abs(o - m) < Math.abs(best - m) ? o : best), undefined); if (a !== undefined) { pickStart(a); } };
  const dur: (m: number) => string = lengthLabel;
  const whenText: string | undefined = startUtc && endUtc ? formatWhen(startUtc, endUtc, tz) : undefined;
  const hoursBlock: React.ReactElement | undefined = allowance && (
    <div data-testid="cart-hours">
      <dl className={s.bk7Hours}>{hoursFigures(allowance).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{hoursText(v)}</dd></div>)}</dl>
      {allowance.additional > 0 && <p className={s.bk7Extra}>{`Additional Hours: ${additionalHoursText(allowance, rate)}`}</p>}
    </div>
  );
  const requested = rows.filter(x => !x.included);
  const included = rows.filter(x => x.included);
  const cartRow = (x: typeof rows[0]): React.ReactElement => (
    <li key={x.id} data-flip-id={x.id}>
      <span>{x.label}</span>
      {x.removable && <button type="button" className={s.bk7Remove} aria-label={`Remove ${x.label}`} onClick={() => removeUnit(x.id)}>×</button>}
    </li>
  );
  const focusTime = (): void => {
    const el: HTMLElement | null = timeRef.current ? timeRef.current.querySelector('[role="slider"]') : null;
    if (el) { if (el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } el.focus(); }
  };
  // Equipment someone already has at the picked time: say so before sending and offer the client's three choices (3 Dec 2026).
  const clashNames: string = clash.map(c => c.title).join(', ');
  const clashPanel: React.ReactElement | undefined = clash.length === 0 ? undefined : (
    <div className={s.clash} role="status" data-testid="clash">
      <p><strong>{clashNames} {clash.length === 1 ? 'is' : 'are'} already reserved at this time.</strong>{assist ? ' Flavors Culinary Hub | Hyattsville will ask the member who has it about sharing, then confirm.' : ''}</p>
      <div className={s.clashActs}>
        <button type="button" className={s.btn} onClick={focusTime}>Pick Another Time</button>
        <button type="button" className={s.btn} onClick={() => { capture(); setUnitIds(unitIds.filter(id => !clash.some(c => c.unitId === id))); }}>Pick Other Equipment</button>
        <button type="button" className={`${s.btn} ${assist ? s.btnInk : ''}`} aria-pressed={assist} onClick={() => { buzz('tap'); setAssist(true); }}>{assist ? 'Assistance Requested' : 'Request Assistance'}</button>
      </div>
    </div>
  );
  const nextLabel: string = addOnsOn && wantsStorage(storageAnswer) ? 'Continue to Add-Ons' : 'Continue to Summary';
  // Desktop: the Reservation Summary column, always in view next to the equipment.
  const cart: React.ReactElement = (
    <aside className={s.bk7Cart} aria-label="Reservation Summary">
      <h2>Reservation Summary</h2>
      {hoursBlock}
      <p className={s.bk7When}>{whenText ? <><strong>{whenText}</strong><span>{lengthLabel(lengthMin)}</span></> : <span>{rt.title}</span>}</p>
      {requested.length > 0 && <h3 className={rv.subHead}>Requested Equipment</h3>}
      <ul ref={cartRef} className={s.bk7Items}>{requested.map(cartRow)}</ul>
      {lines.length > 0 && (
        <>
          <h3 className={rv.subHead}>Paid Add-Ons (Optional)</h3>
          <ul className={s.bk7Items}>{lines.map(l => <li key={l.rate.id}><span>{`${l.label}, ${l.period}${l.quantity > 1 ? ` x ${l.quantity}` : ''}`}</span><b>{money(l.subtotalUsd)}</b></li>)}</ul>
        </>
      )}
      {included.length > 0 && (
        <>
          <h3 className={rv.subHead}>Included</h3>
          <ul className={s.bk7Items}>{included.map(cartRow)}</ul>
        </>
      )}
      {clashPanel}
      {missing && <p id="bk-why" className={s.bk7Missing} role="status">{missing}</p>}
      <button type="button" className={`${s.btn} ${s.btnCitrus} ${s.bk7Go}`} disabled={!ready} aria-describedby={missing ? 'bk-why' : undefined} title={missing} onClick={next}>{nextLabel}</button>
    </aside>
  );

  const outcome = sentOutcome(sentRequest);
  const noAnswer: boolean = gaveUp && !outcome.final;
  const sheetBody: React.ReactElement = (
    <section className={s.bk7Sent} aria-live="polite" aria-label="Reservation request result">
      <SentStack kind={noAnswer ? 'settled' : sentKind(outcome.state as MarkState)} resource={sentParts.resource} when={sentParts.when} />
      <h3>{outcome.final && outcome.state !== 'waiting' ? outcome.title : 'Reservation Request Sent'}</h3>
      {(outcome.state === 'checking' || outcome.state === 'waiting') && SENT_LINES.map(l => <p key={l}>{l}</p>)}
      {noAnswer ? <p data-testid="no-answer">{NO_ANSWER_YET}</p> : outcome.detail && <p>{outcome.detail}</p>}
      <p className={s.srOnly}>{sentSummary}</p>
      <div className={s.bk7Cats}>
        <SummaryRows head="Requested Equipment" rows={sentRows.requested} />
        <SummaryRows head="Paid Add-Ons (Optional)" rows={sentRows.addOns} />
        <SummaryRows head="Included" rows={sentRows.included} />
      </div>
    </section>
  );
  const sheetFoot: React.ReactElement = (
    <div className={s.row}>
      <button type="button" className={`${s.btn} ${s.btnInk}`} onClick={viewMine}>View My Reservations</button>
      <button type="button" className={s.btn} onClick={() => closeReview()}>New Reservation</button>
    </div>
  );

  // Equipment & Amenities (Part 2 sec. 2.4 and 2.5): Complimentary Equipment, Included Amenities, the Storage Notice and the storage question.
  const amenities: React.ReactElement = (
    <>
      <h3 className={rv.subHead}>Included Amenities</h3>
      <div className={rv.amenity} data-testid="amenity">
        <span className={rv.ico} aria-hidden="true"><RefIcon name="archive" size={18} /></span>
        <div><strong>{MEMBER_REFRIGERATOR.title}</strong><span>{MEMBER_REFRIGERATOR.detail}</span></div>
        <em className={rv.tag}>{MEMBER_REFRIGERATOR.tag}</em>
      </div>
      {addOnsOn && (
        <>
          <details className={rv.notice} data-testid="storage-notice">
            <summary>{STORAGE_NOTICE_TITLE}<RefIcon name="chevron-down" size={18} /></summary>
            {STORAGE_NOTICE.map(b => (
              <div key={b.heading}>
                <h4>{b.heading}</h4>
                {b.lines.map((l, i) => <p key={i}>{l}</p>)}
                {b.bullets && <ul>{b.bullets.map((l, i) => <li key={i}>{l}</li>)}</ul>}
                {(b.after || []).map((l, i) => <p key={i}>{l}</p>)}
              </div>
            ))}
          </details>
          <fieldset className={rv.question} data-testid="storage-question">
            <legend>{STORAGE_QUESTION}</legend>
            {STORAGE_ANSWERS.map(o => (
              <label key={o.value} className={rv.option}>
                <input type="radio" name="bk-storage" value={o.value} checked={storageAnswer === o.value} onChange={() => { buzz('tap'); setStorageAnswer(o.value); }} />
                <span>{o.label}</span>
              </label>
            ))}
          </fieldset>
        </>
      )}
    </>
  );
  const monthPrev: string = monthStart(day, -1, today);
  const monthNext: string = monthStart(day, 1, today);

  let page: React.ReactElement;
  if (phase === 'addons') {
    page = <AddOnsStep picks={picks} onChange={setPicks} onBack={() => go('form')} onContinue={() => go('summary')}
      facts={startUtc && endUtc ? { kindTitle: rt.title, hours: (Date.parse(endUtc) - Date.parse(startUtc)) / 3600000, dayText: new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(startUtc)), timeText: `${timeRange(startUtc, endUtc, tz)} ${zoneLabel(startUtc, tz)}` } : undefined}
      hoursUnknown={hoursUnknown} kitchenUsd={allowance ? kitchenChargeUsd(allowance, rate) : 0} over={!!allowance && allowance.additional > 0} />;
  } else if (phase === 'summary' && startUtc && endUtc && !eventForm) {
    page = (
      <ReservationSummary kindTitle={rt.title} resources={rows.map(withArt)} hours={(Date.parse(endUtc) - Date.parse(startUtc)) / 3600000}
        dayText={new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(startUtc))}
        timeText={`${timeRange(startUtc, endUtc, tz)} ${zoneLabel(startUtc, tz)}`}
        hoursUnknown={hoursUnknown} onRetryHours={me.reload} allowance={allowance} monthText={month} monthLabel={startUtc ? new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'long', year: 'numeric' }).format(new Date(startUtc)) : undefined} extraHourRate={rate} addOns={lines} addOnsOffered={addOnsOn}
        onEditReservation={() => go('form')} onEditAddOns={() => go(wantsStorage(storageAnswer) ? 'addons' : 'form')}
        onBack={() => go(addOnsOn && wantsStorage(storageAnswer) ? 'addons' : 'form')} onConfirm={() => setAgreeing(true)} sending={sending} canConfirm={ready} why={missing}
        foot={`Reservations may be cancelled without penalty at least ${CANCEL_NOTICE_HOURS} hours before the scheduled start time.`}>
        {assist && clash.length > 0 && (
          <p className={rv.note} data-testid="review-assist">{clashNames} {clash.length === 1 ? 'is' : 'are'} already reserved for part of this time. {CLIENT_NAME} will ask the member who has {clash.length === 1 ? 'it' : 'them'} about sharing, then confirm.</p>
        )}
        {(errors.length > 0 || problems.length > 0) && <ul className={s.problems} role="alert">{(errors.length > 0 ? errors : problems).map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </ReservationSummary>
    );
  } else {
    page = (
      <>
        <div>
          <h2 className={rv.title}>Select Your Reservation Details</h2>
        </div>
        {/* Reservation type (developer, 7 Dec 2026): the shared segmented control, radio semantics. */}
        <Segmented<ReservationKind> radio label="Reservation type" value={kind} onChange={pickKind} items={RESERVATION_TYPES.map(w => ({ key: w.kind, label: w.title }))} />
        {eventForm ? (
          <PrivateEventForm source={source} facilityId={facility.facilityId} timeZone={tz} resources={resources} wheel day={preOk ? props.preselectDay : undefined} blocked={notActive ? missing : undefined} />
        ) : <div className={`${s.bk} ${size === 'wide' ? s.bk7Wide : ''}`}>
            <div className={s.bkSide} role="group" aria-label="When">

              {notActive && (
                <p className={s.bkHold} role="status" data-testid="book-hold">
                  <strong>{settingUp ? 'Your membership is being set up.' : 'Your membership is not active.'}</strong>{' '}
                  {settingUp ? 'You can look at the kitchen and the schedule now. Reservations open once Flavors Culinary Hub | Hyattsville approves your account; sending your documents is the next step.' : 'Reservations are closed for this account. Please contact Flavors Culinary Hub | Hyattsville.'}
                </p>
              )}
              {/* Date (Part 2 sec. 2.2): the month with previous / next month arrows, the one strip, and a calendar field; today to 12/31/2027. */}
              <div className={rv.dateHead}>
                <h2 className={s.bkLabel}>Date</h2>
                <div className={rv.monthNav}>
                  <button type="button" className={rv.monthBtn} aria-label="Previous Month" disabled={monthPrev.slice(0, 7) === day.slice(0, 7)} onClick={() => pickDay(monthPrev)}>‹</button>
                  <strong data-testid="month">{fmt(day, { month: 'long', year: 'numeric' })}</strong>
                  <button type="button" className={rv.monthBtn} aria-label="Next Month" disabled={monthNext.slice(0, 7) === day.slice(0, 7)} onClick={() => pickDay(monthNext)}>›</button>
                </div>
                <label className={s.bkCalBtn} title="Pick Any Date"><RefIcon name="calendar-days" size={18} /><span>Calendar</span><input type="date" min={today} max={LAST_RESERVABLE_DAY} value={day} aria-label="Pick Any Date" onChange={e => { if (e.target.value) { pickDay(e.target.value); } }} /></label>
              </div>
              {(() => {
                const lastGiven: string = dayOpts[dayOpts.length - 1] || today;
                const list: string[] = Array.from({ length: 14 }, (_, i) => addDays(today, i - 14)).concat(dayOpts); // past days stay visible but greyed
                const horizon: number = Math.max(0, Math.round((Date.parse(`${LAST_RESERVABLE_DAY}T00:00:00Z`) - Date.parse(`${lastGiven}T00:00:00Z`)) / 86400000));
                const cell = (d: string): React.ReactNode => <><span className={ds.wd}>{fmt(d, { weekday: 'short' })}</span><b className={ds.num}>{fmt(d, { day: 'numeric' })}</b></>;
                // Locked (developer, 8 Dec 2026): the phone shows the rounded date wheel (DateArc) as in 1.17.28.0; tablet and desktop keep the straight strip.
                const arcDays: string[] = list.concat(Array.from({ length: horizon }, (_, i) => addDays(lastGiven, i + 1)));
                return size === 'phone'
                  ? <div className={s.bkDateCard}><DateArc days={arcDays} value={day} onChange={pickDay} renderDay={cell} label="Pick a day" today={today} disabled={d => !reservableDay(d, today)} /></div>
                  : <DateStrip days={list} value={day} onChange={pickDay} renderDay={cell} label="Pick a day" today={today} disabled={d => !reservableDay(d, today)} horizonDays={horizon} hideHead />;
              })()}

              <div className={s.bkHours} ref={timeRef}>
              <h2 className={s.bkLabel} data-testid="zone-line">{`Requested Time (${zoneLabel(startUtc || timeline.dayStartUtc, tz)})`}</h2>
              {!cal.ready ? <Skeleton label="Checking what is reserved" height={120} />
                : windows.length === 0 ? <p className={s.bfEmpty}>Nothing is available on this day for a {rt.title}. Try another day.</p> : (
                  <>
                    {startMin !== undefined && endMin !== undefined && (
                      <TimeRangeBar min={Math.floor(windows[0].a / 60) * 60} max={Math.min(timeline.totalMinutes, Math.ceil(windows[windows.length - 1].b / 60) * 60)} start={startMin} end={endMin} step={bounds.step}
                        startOpts={startOpts} endOpts={endOpts} free={windows} format={at12}
                        onStart={a => { buzz('tap'); setStartMin(a); }} onEnd={pickEnd} onJump={jumpTo} />
                    )}
                    {/* The bar itself shows the start, the end and the total. */}
                    {!(timed && startMin !== undefined && endMin !== undefined) && <p className={s.bkSum} aria-live="polite">{`Available ${day === today ? 'today' : `on ${fmt(day, { weekday: 'short', month: 'short', day: 'numeric' })}`}: ${windows.slice(0, 3).map(k => `${at12(k.a)}${RANGE_DASH}${at12(k.b)}`).join(', ')}${windows.length > 3 ? ` +${windows.length - 3} more` : ''}`}</p>}
                    {size !== 'wide' && own && !notActive && missing && <p className={s.inlineErr} role="alert" data-testid="own-overlap">{missing}</p>}
                  </>
                )}
              {cal.failed && <p className={s.muted}>We could not check what is reserved. You can still send a request; {CLIENT_NAME} will check it.</p>}
              </div>
            </div>

            <div className={s.bkMain}>
              <div className={s.bkHead}>
                <h2>Equipment & Amenities</h2>
              </div>

              {mode === 'equipment' && (
                <>
                  <h3 className={rv.subHead}>Complimentary Equipment</h3>
                  {size !== 'wide' && clashPanel}
                  <div className={s.bfPrep}>
                    <EquipmentArt hint="Prep table" size="sm" /><div className={s.bkUnitText}><strong>Prep Tables</strong><small className={s.prepCap}>{minPrep} included</small></div>
                    <div className={s.stepper} role="group" aria-label="Number of prep tables">
                      <button type="button" className={s.iconBtn} aria-label="Fewer prep tables" disabled={prepCount <= minPrep} onClick={() => setPrepCount(prepCount - 1)}>−</button>
                      <b aria-live="polite">{prepCount}</b>
                      <button type="button" className={s.iconBtn} aria-label="More prep tables" disabled={prepCount >= maxPrep || prep.length === 0} onClick={() => setPrepCount(prepCount + 1)}>+</button>
                    </div>
                  </div>
                  {!cal.ready ? <Skeleton label="Checking what is reserved" shape="rows" /> : <EquipmentList unknown={cal.failed} resources={resources} busy={busy} timeline={timeline} tz={tz} picked={unitIds} startUtc={startUtc} endUtc={endUtc}
                    formatMin={at12} lengthMin={lengthMin}
                    onToggle={(id, btn) => {
                      const on: boolean = unitIds.indexOf(id) >= 0;
                      buzz('tap'); capture();
                      if (!on) { popIn(btn); }
                      setUnitIds(on ? unitIds.filter(x => x !== id) : unitIds.concat(id));
                    }}
                    moveTo={(id, until) => moveTo(until, id)} onMove={m => { buzz('success'); setStartMin(m); setEndMin(m + lengthMin); }} />}
                  {problems.length > 0 && result && startMin !== undefined && <p className={s.inlineErr} role="alert">{problems[0]}</p>}
                </>
              )}

              {rt.dining && (
                <section className={s.bkGroup} aria-label="Guests">
                  <h3>Guests</h3>
                  <div className={s.diningForm}>
                    <label className={s.inline}><span>Number of people</span><input type="number" inputMode="numeric" min={1} step={1} value={people} onChange={e => setPeople(e.target.value)} /></label>
                    <label className={s.inline}><span>Dining room tables (up to {MAX_TASTING_TABLES})</span><input type="number" inputMode="numeric" min={1} max={MAX_TASTING_TABLES} step={1} required value={tables_} onChange={e => setTables(e.target.value)} /></label>
                    <label className={s.inline}><span>Chairs (up to {MAX_TASTING_CHAIRS})</span><input type="number" inputMode="numeric" min={1} max={MAX_TASTING_CHAIRS} step={1} required value={chairs} onChange={e => setChairs(e.target.value)} /></label>
                  </div>
                  <p className={s.muted}>To reserve the entire facility, choose Private Event.</p>
                  {problems.length > 0 && people !== '' && <p className={s.inlineErr} role="alert">{problems[0]}</p>}
                </section>
              )}

              {amenities}
            </div>
            {size === 'wide' && cart}
          </div>}
      </>
    );
  }

  return (
    <section className={s.bf} aria-label="Make a reservation" ref={topRef}>
      <div className={s.container}>
        <PageHead eyebrow={props.facility.title} title="Make a Reservation" back={props.onNavigate ? <button type="button" className={`${s.flowHow} ${s.flowBack}`} onClick={() => { if (props.onNavigate) { props.onNavigate('bookings'); } }}><RefIcon name="chevron-left" size={16} />Reservations</button> : undefined} />
        <div className={s.flowRow}>
          {props.onNavigate && <button type="button" className={s.flowHow} onClick={() => { if (props.onNavigate) { props.onNavigate('policies'); } }}><RefIcon name="circle-question-mark" size={16} />How Reservations Work</button>}
        </div>
        {page}
      </div>

      {size !== 'wide' && phase === 'form' && !eventForm && (
        <div className={`${s.bfBar} ${s.bk7Bar}`} data-floatbar="" data-empty={!timed && (mode !== 'equipment' || unitIds.length === 0) ? '1' : '0'}>
          <div className={s.container}>
            <span className={s.capText}>
              <span key={ready ? itemCount : 'm'} className={s.bfBarText}>{ready ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'}, ${hoursLabel(lengthMin / 60)}` : barWhy}</span>
              {ready && startUtc && endUtc && <small className={s.capWhen}>{formatWhen(startUtc, endUtc, tz)}</small>}
            </span>
            <button type="button" className={`${s.btn} ${s.btnCitrus} ${s.capGo}`} disabled={!ready} aria-label={ready ? nextLabel : `Continue (not yet: ${missing})`} title={missing} onClick={next}>Continue</button>
          </div>
        </div>
      )}
      {agreeing && <GuidelinesSheet side={size === 'phone' ? 'auto' : 'center'} disabled={sending || !ready} onClose={() => setAgreeing(false)} onAgree={() => { setAgreeing(false); send(); }} />}
      {sentId && (
        <Sheet title="Reservation Sent" side={size === 'phone' ? 'auto' : 'center'} motion="external" onClose={closeReview} footer={sheetFoot}>
          <div ref={reviewRef} className={s.bk7Review}>{sheetBody}</div>
        </Sheet>
      )}
    </section>
  );
}
