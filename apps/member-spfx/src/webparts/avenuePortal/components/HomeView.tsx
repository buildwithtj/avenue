import * as React from 'react';
import s from './Site.module.scss';
import type { DocType, ICalendarEntry, IMyCheckIn, IMyDocumentSubmission, IMyEventRequest, IMyFlag, IMyMembership, IMyRequest, INotice, IPlan, Space } from '../../../avenue/contracts';
import { displayTimeZone, groupByDay, localDay, queryWindow, zoneLabel } from '../../../avenue/calendar';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { checkedState } from '../../../avenue/checklist';
import { actionItems, facilityDayLabel, isBookingBlocked, newestPerType, pickNextBooking } from '../../../avenue/home';
import { requiredRows, type IRequiredRow } from '../../../avenue/compliance';
import { hoursUsed } from '../../../avenue/booking';
import { dueInfo } from '../../../avenue/payments';
import { memberPlan, usageState } from '../../../avenue/plans';
import { eventChecklistsOpen } from '../../../avenue/eventChecklist';
import { artPhoto, diningRoomImage } from '../assets';
import { Media, mediaStack } from './Media';
import type { IActionItem, INextBooking } from '../../../avenue/home';
import { tabOn } from '../../../avenue/release';
import { requiredTypesFor, type RequiredEntry } from '../../../avenue/onboardingDocs';
import { dayWord, nextReservationLines, openDayText, type IOpenDay } from '../../../avenue/ui-view';
import { equipmentChips, equipmentSummary } from '../../../avenue/ui-helpers';
import { buildBusyMap } from '../../../avenue/availability';
import type { ReservationKind } from '../../../avenue/bookingFlow';
import type { IPortalData, TabKey } from './AvenuePortal';
import { formatCents } from '../../../avenue/billing';
import { formatDate, REQUESTS_CHANGED, useLoad } from './ui';
import { Skeleton } from './Loaders';
import r from './Ref.module.scss';
import { HomeHero, RefIcon } from './RefUi';
import { useSheetCover } from './mobileFx';
import { Sheet } from './Sheet';
import { useReducedMotion, useSize } from './motion';
import { Count, Words } from './siteMotion';
import { useReadIds } from './ui';
import { NoticeDetail } from './NoticesView';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IHomeViewProps {
  source: AvenueReadSource;
  data: IPortalData;
  userEmail: string;
  userName?: string;
  isDemo: boolean;
  /** The member's sent Check-Ins and Check-Outs (undefined while loading or unreadable). */
  checkIns?: IMyCheckIn[];
  onNavigate: (tab: TabKey) => void;
  /** Start a reservation, optionally with its type and day chosen (Calendar passes the day). */
  onBook?: (kind?: ReservationKind, day?: string) => void;
  /** Opens the Calendar, on a day when given (a This week tile). */
  onOpenCalendar?: (day?: string) => void;
  /** Open one reservation in My Reservations. */
  onOpenBooking?: (bookingId: string, action?: 'extend') => void;
}

interface IHomeData {
  requests: IMyRequest[];
  documents: IMyDocumentSubmission[];
  flags: IMyFlag[];
  /** Active AvenueRequiredDocTypes rows; undefined when the read failed (requiredDocs then uses the bundled checklist). */
  required?: RequiredEntry[];
  membership?: IMyMembership;
  /** Approved calendar entries for the Calendar (7 days from today). */
  week: ICalendarEntry[];
  /** Notices from Flavors, pinned first then newest; undefined when the read failed. */
  notices?: INotice[];
  /** The member's own event requests; undefined when the read failed. */
  events?: IMyEventRequest[];
  /** The membership read failed (undefined membership alone means not set up yet). */
  membershipFailed: boolean;
  /** The calendar read for This Week failed (10 Dec 2026: an error line, never seven "Available" days). */
  weekFailed?: boolean;
}

/** A read that may be missing from the source or may fail: undefined then, so its section shows its own error line. */
const safe = <T,>(f: () => Promise<T>): Promise<T | undefined> => Promise.resolve().then(f).catch((): undefined => undefined);
const SPACE_WORD: Record<Space, string> = { Kitchen: 'Kitchen', Dining: 'Dining Room', 'Whole facility': 'Private event' };
/** A date beside a Community row: the day in the heading face over the short month (8 Dec 2026, the sections stand out). */
function DateLeaf(props: { ymd: string }): React.ReactElement {
  const d: Date = new Date(`${props.ymd}T12:00:00Z`);
  return <time className={s.dateLeaf} dateTime={props.ymd} aria-hidden="true"><span>{d.getUTCDate()}</span><span>{new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' }).format(d)}</span></time>;
}
const REQ_RANK: Record<string, number> = { expired: 0, missing: 1, expiring: 2, waiting: 3 };
const reqWord = (x: IRequiredRow): string => x.state === 'expired' ? 'Expired' : x.state === 'missing' ? (x.rejected ? 'Not accepted, upload again' : 'Not uploaded')
  : x.state === 'expiring' ? `Expires in ${x.daysLeft} day${x.daysLeft === 1 ? '' : 's'}` : 'Waiting for review';

/** Days shown in the Calendar. */
const OPEN_DAYS: number = 7;
/** Home reads again at most this often while it is visible (9 Dec 2026). */
const HOME_REFRESH_MS: number = 60000;

/** A clock that ticks every `ms`, so the countdown moves without a reload. */
function useNow(ms: number): number {
  const [now, setNow] = React.useState<number>(() => Date.now());
  React.useEffect(() => { const id: number = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(id); }, [ms]);
  return now;
}

/**
 * A Home section header (client, 24 Dec 2026: the headers "should stand out more" and show "if something needs my attention"): the larger
 * heading over a 2px ink rule, and, only when real data needs attention, a filled label in words that opens the place to deal with it.
 */
function SecHead(props: { id: string; title: string; attn?: { word: string; tone?: 'bad'; go: () => void }; extra?: React.ReactNode }): React.ReactElement {
  return (
    <div className={s.secHead}>
      <h2 id={props.id} className={s.homeSecHead}><Words text={props.title} /></h2>
      {props.attn && <button type="button" className={s.homeAttn} data-tone={props.attn.tone} data-testid={`${props.id}-attn`} onClick={props.attn.go}>{props.attn.word}</button>}
      {props.extra}
    </div>
  );
}

/**
 * This Week, Option A (developer, 9 Dec 2026): seven flat days; pressing a day slides the underline to it and cross-fades the line under
 * the strip that states that day's reservation count and busy times in words; Open Calendar opens the chosen day. Phone: the 80px swipe row (9 Dec rule).
 */
function WeekStrip(props: { days: (IOpenDay & { count: number })[]; todayYmd: string; dayName: (ymd: string) => string; onOpen: (ymd: string) => void }): React.ReactElement {
  const { days, todayYmd } = props;
  const [pick, setPick] = React.useState<number>(0);
  const [shown, setShown] = React.useState<number>(0);
  const [swap, setSwap] = React.useState<boolean>(false);
  const reduced: boolean = useReducedMotion();
  const ul: React.RefObject<HTMLUListElement> = React.useRef<HTMLUListElement>(null);
  const [ind, setInd] = React.useState<{ x: number; y: number; w: number } | undefined>(undefined);
  const place = React.useCallback((): void => {
    const list: HTMLUListElement | null = ul.current;
    const b: HTMLElement | null = list ? list.querySelector<HTMLElement>('[aria-pressed="true"]') : null;
    if (!list || !b || !b.parentElement) { return; }
    setInd({ x: b.parentElement.offsetLeft - list.scrollLeft + 12, y: list.offsetTop + b.offsetTop + b.offsetHeight - 2, w: Math.max(16, b.offsetWidth - 24) });
  }, []);
  React.useLayoutEffect(place, [pick, place]);
  React.useEffect(() => { window.addEventListener('resize', place); return () => window.removeEventListener('resize', place); }, [place]);
  React.useEffect(() => {
    if (pick === shown) { return undefined; }
    if (reduced) { setShown(pick); return undefined; }
    setSwap(true);
    const id: number = window.setTimeout(() => { setShown(pick); setSwap(false); }, 160);
    return () => window.clearTimeout(id);
  }, [pick, shown, reduced]);
  // A day with reservations leads with their count, then the busy stretches still ahead; a day with none reads as before.
  const line = (x: IOpenDay & { count: number }): string => x.count === 0 ? x.text : [dayWord(x.count), x.state === 'free' ? '' : x.text].filter(Boolean).join(', ');
  const d: IOpenDay & { count: number } = days[Math.min(shown, days.length - 1)];
  return (
    <div className={s.wkA}>
      <ul className={s.weekTiles} data-testid="this-week" ref={ul} onScroll={place}>
        {days.map((x, i) => (
          <li key={x.ymd}>
            <button type="button" className={s.weekTile} data-state={x.state === 'busy' ? 'busy' : x.count > 0 ? 'part' : 'free'} aria-pressed={i === pick} onClick={() => setPick(i)} title={line(x)}
              aria-label={`${facilityDayLabel(x.ymd, todayYmd)}: ${line(x)}`}>
              <small>{props.dayName(x.ymd)}</small><b>{Number(x.ymd.slice(8))}</b><span>{dayWord(x.count)}</span>
            </button>
          </li>
        ))}
      </ul>
      {ind && <span className={s.wkInd} aria-hidden="true" style={{ width: ind.w, top: ind.y, transform: `translateX(${ind.x}px)` }} />}
      <div className={s.wkOut}>
        <p aria-live="polite" data-swap={swap ? '' : undefined} data-testid="week-line">{`${facilityDayLabel(d.ymd, todayYmd)}: ${line(d)}`}</p>
        <button type="button" className={s.btn} onClick={() => props.onOpen(days[pick].ymd)}>Open Calendar</button>
      </div>
    </div>
  );
}

/**
 * "Upcoming Reservations" (client wording, 3 Dec 2026). Option A (developer, 9 Dec 2026): the next reservation is the one surface (white,
 * 6 Dec colours, radius 12; label and (i) "Entry details", the time as the key figure, the day and length, the countdown as a word, View
 * Reservation), 7 of 12 columns; the next two are plain rows and +N more beside it (5 of 12). Each ends where its content ends.
 */
function NextReservation(props: { next: INextBooking; later: IMyRequest[]; more: number; data: IPortalData; now: number; onOpen: (id: string) => void; onAll: () => void }): React.ReactElement {
  const rq: IMyRequest = props.next.request;
  const tz: string = displayTimeZone(props.data.facility);
  const l = nextReservationLines(rq, props.data.facility, tz, props.now);
  const label: string = `Your Next Reservation, ${rq.reservationType || SPACE_WORD[rq.space] || rq.space}`; // the type, as My Reservations names it (20 Dec 2026)
  const [entryOpen, setEntryOpen] = React.useState<boolean>(false);
  const side: boolean = props.later.length > 0;
  return (
    <div className={s.rowA} data-testid="upcoming-row">
      <div className={s.upInk} data-testid="upcoming-next">
        {/* 20 Dec 2026 (portal test): the card shows with its content at once; a reveal on the row inside left the white surface blank for a moment. */}
        <article className={`${s.nextResRow} ${s.nextResTop}`} aria-labelledby="next-res-label" data-testid="next-reservation" data-rv-skip="">
          <h3 id="next-res-label" className={s.nextResLabel}>{label}</h3>
          <button type="button" className={s.nextResInfo} aria-label="Entry details" aria-haspopup="dialog" aria-expanded={entryOpen} onClick={() => setEntryOpen(true)}>
            <RefIcon name="info" size={22} />
          </button>
          {entryOpen && <Sheet title={label} peek onClose={() => setEntryOpen(false)}><p className={s.nextResEntry} data-testid="entry-opens">{l.entry}</p></Sheet>}
          <div className={s.nextResText}>
            <div className={s.nextResClock}>
              <p className={s.nextResTime} data-testid="next-res-time">{l.time}</p>
              <span className={s.zoneTag} data-testid="next-res-zone">{zoneLabel(rq.startUtc, tz)}</span>
            </div>
            <p className={s.nextResDay}>{`${l.day}, ${l.length}`}</p>
            <p className={s.nextResSoon} data-state={/^Ends/.test(l.countdown) ? 'ok' : undefined}>{l.countdown}</p>
            {props.next.phase === 'waiting' && <p className={s.nextResWait}>Waiting for {CLIENT_NAME} to confirm</p>}
          </div>
          <div className={s.nextResSide}>
            <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={() => props.onOpen(rq.requestId)}>View Reservation</button>
          </div>
        </article>
      </div>
      {side && (
        <div className={s.laterA} data-testid="upcoming-list">
          {props.later.map(q => {
            const x = nextReservationLines(q, props.data.facility, tz, props.now);
            const gear: string[] = equipmentChips(q.space, q.equipmentIds, props.data.resources || []); // 8 Dec 2026: tells two rows at the same time apart
            return (
              <article key={q.requestId} className={s.nextResRow} data-testid="later-reservation">
                <div className={s.nextResText}>
                  <h3 className={s.upRowTime}>{x.time}</h3>
                  <p className={s.upRowMeta}>{`${q.reservationType || SPACE_WORD[q.space] || q.space}, ${x.day}`}</p>
                  {gear.join() !== q.space && <p className={s.upRowMeta} data-testid="later-equipment">{equipmentSummary(gear)}</p>}
                  {q.status !== 'Approved' && <p className={s.nextResWait}>Waiting for {CLIENT_NAME} to confirm</p>}
                </div>
                <button type="button" className={s.pillarLink} aria-label={`View reservation, ${x.when}`} onClick={() => props.onOpen(q.requestId)}>View</button>
              </article>
            );
          })}
          {props.more > 0 && <button type="button" className={`${s.pillarLink} ${s.moreA}`} onClick={props.onAll}>{`+${props.more} More in My Reservations`}</button>}
        </div>
      )}
    </div>
  );
}

/** One compact banner for everything that needs the member's attention: count, worst severity, one action, expandable list. */
function AttnBanner(props: { items: { key: string; kind: string; title: string; consequence: string; howTo: string; target: TabKey }[]; onNavigate: (t: TabKey) => void }): React.ReactElement {
  const { items, onNavigate } = props;
  const [open, setOpen] = React.useState<boolean>(false);
  const urgent: boolean = items.some(i => i.kind === 'document-expired');
  const docs: boolean = items.some(i => i.target === 'documents');
  const row = (i: { key: string; kind: string; title: string; consequence: string; howTo: string; target: TabKey }): React.ReactElement => (
    <div key={i.key} className={i.kind === 'document-expired' ? s.attnUrgent : ''} title={`${i.consequence} ${i.howTo}`}>
      <i aria-hidden="true"><RefIcon name="triangle-alert" size={20} /></i><strong>{i.title}</strong>
      <button type="button" className={s.linkBtn} onClick={() => onNavigate(i.target)}>{i.target === 'documents' ? (i.kind === 'onboarding-docs' ? 'Upload Documents' : 'Upload Renewal') : 'View'}</button>
    </div>
  );
  if (items.length === 1) { return <section aria-label="Needs your attention" className={s.attn4}>{row(items[0])}</section>; }
  return (
    <section aria-label="Needs your attention" className={`${s.attn4} ${s.attnOne}`}>
      <div className={urgent ? s.attnUrgent : ''}>
        <i aria-hidden="true"><RefIcon name="triangle-alert" size={20} /></i>
        <strong>{docs && items.every(i => i.target === 'documents') ? `${items.length} documents need attention` : `${items.length} things need your attention`}{urgent ? ', one has expired' : ''}</strong>
        <span className={s.attnActs}>
          <button type="button" className={s.linkBtn} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show All'}</button>
          <button type="button" className={s.linkBtn} onClick={() => onNavigate(docs ? 'documents' : items[0].target)}>{docs ? 'Review Documents' : 'View'}</button>
        </span>
      </div>
      {open && <div className={s.attnList}>{items.map(row)}</div>}
    </section>
  );
}

/** Facility Resources, Option A (developer, 9 Dec 2026): a photo rail that snaps, with previous and next circles (greyed at the ends). */
function SpacesRail(props: { spaces: { key: string; title: string; text: string; tag: string; photo?: string; go: () => void }[] }): React.ReactElement {
  const ul: React.RefObject<HTMLUListElement> = React.useRef<HTMLUListElement>(null);
  const reduced: boolean = useReducedMotion();
  const [ends, setEnds] = React.useState<{ start: boolean; end: boolean }>({ start: true, end: false });
  const sync = React.useCallback((): void => {
    const el: HTMLUListElement | null = ul.current;
    if (el) { setEnds({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 }); }
  }, []);
  React.useEffect(() => { sync(); window.addEventListener('resize', sync); return () => window.removeEventListener('resize', sync); }, [sync]);
  const step = (dir: number): void => {
    const el: HTMLUListElement | null = ul.current;
    const li: HTMLElement | null = el ? el.querySelector('li') : null;
    if (el && li && typeof el.scrollBy === 'function') { el.scrollBy({ left: dir * (li.offsetWidth + 16), behavior: reduced ? 'auto' : 'smooth' }); }
  };
  const arrows: React.ReactNode = (ends.start && ends.end) ? undefined : (
    <span className={s.railBtns}>
      <button type="button" className={s.railBtn} aria-label="Previous" disabled={ends.start} onClick={() => step(-1)}><RefIcon name="chevron-left" size={20} /></button>
      <button type="button" className={s.railBtn} aria-label="Next" disabled={ends.end} onClick={() => step(1)}><RefIcon name="chevron-right" size={20} /></button>
    </span>
  );
  return (
    <section className={`${s.homeSec} ${s.homeSpaces}`} aria-labelledby="home-spaces" data-end={ends.end ? '' : undefined}>
      <SecHead id="home-spaces" title="Facility Resources" extra={arrows} />
      <ul className={s.spaceTiles} data-testid="home-spaces" ref={ul} onScroll={sync}>
        {props.spaces.map(x => (
          <li key={x.key}>
            <button type="button" className={`${s.spaceTile} ${mediaStack}`} onClick={x.go} aria-label={`${x.title}: ${x.text}`}>
              <Media src={x.photo} size="fill" tone="dark" />
              <span className={s.spaceFade} aria-hidden="true" />
              <span className={s.spaceText}><b>{x.title}</b><small>{x.text}</small></span>
              <span className={s.spaceTag}>{x.tag}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HomeView(props: IHomeViewProps): React.ReactElement {
  const { source, data, userEmail, isDemo, onNavigate } = props;
  const homeRef = React.useRef<HTMLDivElement>(null);
  const markRef = React.useRef<HTMLSpanElement>(null);
  const phoneSize: boolean = useSize() === 'phone';
  const tz: string = displayTimeZone(data.facility);
  const now: number = useNow(30000);
  const open = (id: string): void => { if (props.onOpenBooking) { props.onOpenBooking(id); } else { onNavigate('bookings'); } };
  // 9 Dec 2026: This Week reads the current 7 days, so a new day (after midnight) loads again instead of showing an unread 7th day.
  const loadDay: string = localDay(new Date(now), tz);
  const home = useLoad<IHomeData>(async () => {
    const w = queryWindow(loadDay, OPEN_DAYS);
    let membershipFailed: boolean = false;
    let weekFailed: boolean = false;
    const [requests, documents, flags, required, membership, week, notices, events] = await Promise.all([
      source.listMyRequests(), source.listMyDocuments(), source.listMyFlags().catch((): IMyFlag[] => []), source.listRequiredDocTypes().catch(() => undefined),
      source.getMyMembership(userEmail).catch(() => { membershipFailed = true; return undefined; }),
      tabOn('calendar') || tabOn('book') ? source.listCalendar(w.fromUtc, w.toUtc).catch((): ICalendarEntry[] => { weekFailed = true; return []; }) : Promise.resolve<ICalendarEntry[]>([]),
      tabOn('notices') ? safe(() => source.listNotices()) : Promise.resolve<INotice[]>([]),
      tabOn('events') ? safe(() => source.listMyEventRequests()) : Promise.resolve<IMyEventRequest[]>([])
    ]);
    const sorted: INotice[] | undefined = notices && notices.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.publishedUtc) - Date.parse(a.publishedUtc));
    return { requests, documents, flags, required, membership, week, notices: sorted, events, membershipFailed, weekFailed };
  }, [source, userEmail, isDemo, loadDay]);
  // 9 Dec 2026: Home refreshes on its own: when the window comes back (focus, visible), when a check-in or reservation changes,
  // and at most once a minute while visible. useLoad keeps the shown data while it reads again (no skeleton flash).
  const reload: () => void = home.reload;
  React.useEffect(() => {
    let last: number = Date.now();
    const refresh = (): void => {
      if (document.visibilityState === 'hidden' || Date.now() - last < 2000) { return; } // focus and visibilitychange arrive together
      last = Date.now(); reload();
    };
    const onVisible = (): void => { if (document.visibilityState !== 'hidden') { refresh(); } };
    const id: number = window.setInterval(() => { if (Date.now() - last >= HOME_REFRESH_MS) { refresh(); } }, HOME_REFRESH_MS);
    const evs: string[] = ['focus', 'avenue-checkins-changed', REQUESTS_CHANGED];
    evs.forEach(e => window.addEventListener(e, refresh));
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(id); evs.forEach(e => window.removeEventListener(e, refresh)); document.removeEventListener('visibilitychange', onVisible); };
  }, [source]);

  useSheetCover(homeRef, markRef, phoneSize, !!home.data);
  const [readIds, markRead] = useReadIds(source);
  const [notice, setNotice] = React.useState<INotice | undefined>(undefined);
  if (home.error) {
    return <div className={s.container}><div className={s.errorPanel} role="alert"><strong>We could not load your overview.</strong><span>{home.error}</span><button type="button" className={s.btn} onClick={home.reload}>Try Again</button></div></div>;
  }
  if (!home.data) {
    return <div className={s.heroBand} aria-live="polite"><div className={s.container}><Skeleton label="Loading your overview" height={180} dark /></div></div>;
  }

  const d: IHomeData = home.data;
  const todayYmd: string = localDay(new Date(now), tz);
  const requiredTypes: DocType[] = requiredTypesFor(d.required, d.membership);
  const items: IActionItem[] = actionItems(d.documents, d.requests, todayYmd, d.flags, requiredTypes);
  const blocked: boolean = isBookingBlocked(items);
  const blockingDoc: string | undefined = blocked ? Array.from(newestPerType(d.documents).values()).find(x => x.expiryDate < todayYmd)?.docType : undefined;
  // A reservation whose Check-Out is sent is over, even before its end time.
  const open_: IMyRequest[] = d.requests.filter(q => !checkedState(props.checkIns, q.requestId).exit);
  const next: INextBooking | undefined = pickNextBooking(open_, now);
  const rest: IMyRequest[] = next ? open_.filter(q => q.requestId !== next.request.requestId && q.status !== 'Cancelled' && q.status !== 'Declined' && Date.parse(q.endUtc) > now).sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc)) : [];
  const later: IMyRequest[] = rest.slice(0, 2);
  const busy = buildBusyMap(d.week, undefined, (data.facility.earlyEntryMinutes || 0) + (data.facility.cleanupMinutes || 0)); // the Calendar's and Reservations' gap
  const perDay = groupByDay(d.week, tz, todayYmd, OPEN_DAYS); // the month Calendar's grouping; one reservation counts once
  const days = perDay.map(x => ({ ...openDayText(data.resources, busy, x.day, tz, now), count: new Set(x.entries.map(e => e.bookingId)).size }));
  const first: string = (props.userName || '').split(' ')[0];
  const hr: number = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).format(new Date(now))) % 24;
  const greet: string = `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${first ? `, ${first}` : ''}.`;
  const goCal = (day?: string): void => { if (props.onOpenCalendar) { props.onOpenCalendar(day); } else { onNavigate('calendar'); } };
  const goBook = (day?: string): void => { if (props.onBook) { props.onBook(undefined, day); } else { onNavigate('book'); } };
  const goKind = (kind: ReservationKind): void => { if (props.onBook) { props.onBook(kind); } else { onNavigate('book'); } };
  // The setup alert while documents are missing is a client requirement (client e-mail, 4 Dec 2026); the 9 Dec removal was reverted.
  const attention: IActionItem[] = items.filter(i => tabOn(i.target));
  const reqRows = requiredRows(requiredTypes, d.documents, todayYmd);
  const dayName = (ymd: string): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${ymd}T12:00:00Z`));
  // 1.17.27 (developer, 4 Dec: "Home is still too short"): the client's four themes, filled in below the columns.
  const spaces: { key: string; title: string; text: string; tag: string; photo?: string; go: () => void }[] = [
    // Client, 24 Dec 2026: every reservation type has its tile, each opening Make a Reservation with that type chosen.
    ...(tabOn('book') ? [{ key: 'cook', title: 'Cook Station', text: 'Stoves, ovens, fryers and prep tables', tag: 'Kitchen', photo: artPhoto('stove'), go: () => goKind('cook-station') }] : []),
    ...(tabOn('book') && props.onBook ? [
      { key: 'private', title: 'Private Event', text: 'Reserve the entire facility', tag: 'Events', photo: diningRoomImage, go: () => goKind('private-event') },
      { key: 'tasting', title: 'Client Tasting', text: 'Tables in the dining room', tag: 'Tasting', photo: artPhoto('warmer'), go: () => goKind('client-tasting') },
      { key: 'inspection', title: 'Annual Food Safety Inspection', text: 'Kitchen time and equipment', tag: 'Inspection', photo: artPhoto('prep'), go: () => goKind('inspection') }
    ] : []),
    ...(tabOn('storage') ? [{ key: 'storage', title: 'Storage', text: 'Dry shelves, fridges and freezers', tag: 'Dry and cold', photo: artPhoto('fridge'), go: () => onNavigate('storage') }] : [])
  ];
  const docsDue: IRequiredRow[] = reqRows.filter(x => x.state !== 'current').sort((a, b) => REQ_RANK[a.state] - REQ_RANK[b.state] || (a.daysLeft ?? 0) - (b.daysLeft ?? 0)).slice(0, 3);
  const plan: IPlan | undefined = memberPlan(d.membership, []);
  const facToday: string = localDay(new Date(now), data.facility.timeZone); // money periods stay on the facility's calendar
  const used: number = d.membership ? hoursUsed(d.requests, data.facility.timeZone, new Date(now), d.membership.hoursByPeriod) : 0;
  const allowance: number | undefined = plan ? plan.monthlyHours : undefined;
  const renews: string | undefined = d.membership && d.membership.collectionDay !== undefined ? dueInfo(d.membership.collectionDay, facToday).dueYmd : undefined;
  const fmtUsed = (n: number): string => String(Math.round(n * 10) / 10);
  // Option A attention words (developer, 8 Dec 2026), from real data only; no word when nothing needs attention.
  const waitingN: number = next ? (next.phase === 'waiting' ? 1 : 0) + rest.filter(q => q.status !== 'Approved').length : 0;
  const overCents: number = usageState(used, allowance, plan && plan.extraHourRate).extraCents; // same figure as Billing's Additional Hours lines
  const overH: number = plan && allowance !== undefined && allowance > 0 && used > allowance ? used - allowance : 0;
  // 8 Dec 2026 (visual sweep): the same count and verb as Documents ("N to send": missing or expired).
  const toSendN: number = reqRows.filter(x => x.state === 'missing' || x.state === 'expired').length;
  const nextEvent: IMyEventRequest | undefined = (d.events || []).filter(e => eventChecklistsOpen(e.outcome) && e.eventDate >= facToday).sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
  const unreadN: number = tabOn('notices') ? (d.notices || []).filter(n => readIds.indexOf(n.id) < 0).length : 0;
  const noticeDay = (n: INotice): string => formatDate(localDay(n.publishedUtc, tz));

  // Plan | Compliance | Community: equal flat columns of whatever is on (3, 2 or 1).
  const thirds: number = [tabOn('membership'), tabOn('documents'), tabOn('notices') || tabOn('events')].filter(Boolean).length;
  return (
    <div className={s.h4} ref={homeRef} data-cover="0">
      <HomeHero facility={data.facility.title} greeting={greet} title="Your Business. Your Workspace.">
        <div className={s.heroActs}>
          {tabOn('book') && <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={() => goBook()}>Make a Reservation</button>}
          {tabOn('bookings') && <button type="button" className={`${s.btn} ${s.heroBtn2}`} onClick={() => onNavigate('bookings')}>View My Reservations</button>}
        </div>
      </HomeHero>
      <div className={r['home-sheet']} data-idle>
        <span ref={markRef} className={r['sheet-mark']} aria-hidden="true" />
        {tabOn('book') && !next && blocked && (
          <div className={s.blockedNote}><p>You need a current document on file before you can make a reservation.</p>{tabOn('documents') && <button type="button" className={s.btn} onClick={() => onNavigate('documents')}>Renew Your {blockingDoc || 'document'}</button>}</div>
        )}
        {/* Developer, 9 Dec 2026: no Reservation Reminder card on Home; Upcoming Reservations says the same, and the reminder stays under the bell and in Notices. */}
        {attention.length > 0 && <AttnBanner items={attention} onNavigate={onNavigate} />}

        {/* Developer, 9 Dec 2026 (Option A "Flat Rows", docs/proposals/member-ui-next/v6/home-structured.html): sections on the page split by
            32px and one hairline; only the next reservation is a surface (7 of 12) beside the later rows (5 of 12), each its own height;
            This Week seven flat days; Plan | Compliance | Community three flat columns split by vertical hairlines; the photo rail. */}
        <div className={s.homeA} data-testid="home-bento">
          {tabOn('bookings') && (
            <section className={s.homeSec} aria-labelledby="home-upcoming" data-attn={waitingN > 0 ? 'warn' : undefined}>
              <SecHead id="home-upcoming" title="Upcoming Reservations" attn={waitingN > 0 ? { word: `${waitingN} waiting`, go: () => onNavigate('bookings') } : undefined} />
              {next ? <NextReservation next={next} later={later} more={rest.length - later.length} data={data} now={now} onOpen={open} onAll={() => onNavigate('bookings')} />
                : <p className={s.homeEmpty} data-testid="upcoming-empty">No upcoming reservations.</p>}
            </section>
          )}
          {tabOn('book') && (
            <section className={s.homeSec} aria-labelledby="home-week">
              <SecHead id="home-week" title="This Week" />
              {d.weekFailed ? <p className={s.homeEmpty} role="alert" data-testid="week-error">We could not load the calendar.</p>
                : <WeekStrip days={days} todayYmd={todayYmd} dayName={dayName} onOpen={goCal} />}
            </section>
          )}
          {thirds > 0 && (
            <div className={s.threeA} data-n={thirds}>
          {tabOn('membership') && (
            <section className={s.homeSec} aria-labelledby="home-plan" data-attn={overH > 0 ? 'bad' : undefined}>
              <SecHead id="home-plan" title="Your Plan This Month" attn={overH > 0 ? { word: `${fmtUsed(overH)} h over`, tone: 'bad', go: () => onNavigate('membership') } : undefined} />
                {d.membershipFailed ? <p className={s.homeEmpty} role="alert">We could not load your plan. Open Membership to try again.</p>
                  : !plan ? <p className={s.homeEmpty} data-testid="plan-empty">Your plan appears here once {CLIENT_NAME} has set it up.</p>
                    : (
                      <div className={s.planBlock} data-testid="home-plan">
                        <p className={s.planName}>{plan.name}</p>
                        <dl className={s.planFigs}>
                          <div><dt>Used This Month</dt><dd><Count text={`${fmtUsed(used)} h`} /></dd></div>
                          {allowance !== undefined && allowance > 0 && <div><dt>Hours Each Month</dt><dd>{`${allowance} h`}</dd></div>}
                          {allowance !== undefined && allowance > 0 && (used > allowance
                            ? <div><dt>Over Your Plan</dt><dd data-state="warn">{`${fmtUsed(used - allowance)} h`}</dd></div>
                            : <div><dt>Remaining Hours</dt><dd data-state="ok">{`${fmtUsed(allowance - used)} h`}</dd></div>)}
                          {overH > 0 && overCents > 0 && <div><dt>Overage Cost</dt><dd data-state="warn"><Count text={formatCents(overCents)} /></dd></div>}
                        </dl>
                        <dl className={s.planFacts}><dt>Renews</dt><dd>{renews ? formatDate(renews) : 'Not set yet'}</dd></dl>
                      </div>
                    )}
                <button type="button" className={`${s.btn} ${s.homeAct}`} onClick={() => onNavigate('membership')}>Change Plan</button>
            </section>
          )}
          {tabOn('documents') && (
            <section className={s.homeSec} aria-labelledby="home-docs" data-attn={toSendN > 0 ? 'warn' : undefined}>
              <SecHead id="home-docs" title="Your Compliance" attn={toSendN > 0 ? { word: `${toSendN} to send`, go: () => onNavigate('documents') } : undefined} />
                {reqRows.length === 0 ? <p className={s.homeEmpty} data-testid="docs-line">No documents are required yet.</p>
                  : docsDue.length === 0 ? <p className={s.homeEmpty} data-state="ok" data-testid="docs-line">All documents current</p>
                    : (
                      <ul className={`${s.homeRows} ${s.homeRowsLead}`} data-testid="docs-due">
                        {docsDue.map(x => (
                          <li key={x.type}>
                            <span className={s.homeLead} data-state={x.state === 'waiting' ? undefined : 'warn'}><RefIcon name={x.state === 'waiting' || x.state === 'expiring' ? 'clock-3' : 'triangle-alert'} size={20} /></span>
                            <span className={s.homeRowText}><b>{x.type}</b><small data-state={x.state === 'waiting' ? undefined : 'warn'}>{reqWord(x)}</small></span>
                            <button type="button" className={s.btn} aria-label={`${x.state === 'waiting' ? 'View' : 'Upload'} ${x.type}`} onClick={() => onNavigate('documents')}>{x.state === 'waiting' ? 'View' : 'Upload'}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                <button type="button" className={`${s.btn} ${s.homeAct}`} onClick={() => onNavigate('documents')}>View Documents</button>
            </section>
          )}
          {(tabOn('notices') || tabOn('events')) && (
            <section className={s.homeSec} aria-labelledby="home-community" data-attn={unreadN > 0 ? 'warn' : undefined}>
              <SecHead id="home-community" title="Community" attn={unreadN > 0 ? { word: `${unreadN} unread`, go: () => onNavigate('notices') } : undefined} />
                <ul className={`${s.homeRows} ${s.homeRowsDate}`} data-testid="home-community">
                  {tabOn('notices') && (d.notices === undefined ? <li><span className={s.homeRowText} role="alert"><b>We could not load the notices.</b></span></li>
                    : d.notices.length === 0 ? <li><span className={s.homeRowText}><b>No notices from {CLIENT_NAME} yet.</b></span></li>
                      : d.notices.slice(0, 2).map(n => <li key={n.id}><DateLeaf ymd={localDay(n.publishedUtc, tz)} /><button type="button" className={`${s.homeRowText} ${s.homeNotice}`} aria-haspopup="dialog" onClick={() => { setNotice(n); markRead([n.id]); }}><b>{n.title}</b><small>{`Notice, ${noticeDay(n)}`}</small><span className={s.noticeRead}>Read</span></button></li>))}
                  {tabOn('events') && (d.events === undefined ? <li><span className={s.homeRowText} role="alert"><b>We could not load your events.</b></span></li>
                    : <li>{nextEvent && <DateLeaf ymd={nextEvent.eventDate} />}<span className={s.homeRowText}><b>{nextEvent ? `${nextEvent.pkg} event` : 'No upcoming events'}</b><small>{nextEvent ? `Your event, ${formatDate(nextEvent.eventDate)}` : 'Private events and tastings you plan show here'}</small></span></li>)}
                </ul>
                {tabOn('notices') && <button type="button" className={`${s.btn} ${s.homeAct}`} onClick={() => onNavigate('notices')}>View All Notices</button>}
                {notice && <Sheet title={notice.title} onClose={() => setNotice(undefined)}><NoticeDetail notice={notice} facility={data.facility} /></Sheet>}
            </section>
          )}
            </div>
          )}

          {spaces.length > 0 && <SpacesRail spaces={spaces} />}
        </div>
      </div>
    </div>
  );
}
