import * as React from 'react';
import s from './Site.module.scss';
import type { DocType, ICalendarEntry, IMyDocumentSubmission, IMyFlag, IMyMembership, IMyRequest, Space } from '../../../avenue/contracts';
import { addDays, displayTimeZone, localDay, queryWindow } from '../../../avenue/calendar';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { actionItems, facilityDayLabel, isBookingBlocked, newestPerType, pickNextBooking } from '../../../avenue/home';
import type { IActionItem, INextBooking } from '../../../avenue/home';
import { tabOn } from '../../../avenue/release';
import { requiredTypesFor } from '../../../avenue/onboardingDocs';
import { nextReservationLines, openDayText, type IOpenDay } from '../../../avenue/ui-view';
import { buildBusyMap } from '../../../avenue/availability';
import type { ReservationKind } from '../../../avenue/bookingFlow';
import type { IPortalData, TabKey } from './AvenuePortal';
import { useLoad } from './ui';
import { Skeleton } from './Loaders';
import r from './Ref.module.scss';
import { HomeHero, RefIcon } from './RefUi';
import { useSheetCover } from './mobileFx';
import { useSize } from './motion';

export interface IHomeViewProps {
  source: AvenueReadSource;
  data: IPortalData;
  userEmail: string;
  userName?: string;
  isDemo: boolean;
  onNavigate: (tab: TabKey) => void;
  /** Start a reservation, optionally with its type and day chosen (Open calendar passes the day). */
  onBook?: (kind?: ReservationKind, day?: string) => void;
  /** Opens the Open calendar, on a day when given (a This week tile). */
  onOpenCalendar?: (day?: string) => void;
  /** Open one reservation in My reservations. */
  onOpenBooking?: (bookingId: string, action?: 'extend') => void;
}

interface IHomeData {
  requests: IMyRequest[];
  documents: IMyDocumentSubmission[];
  flags: IMyFlag[];
  /** Active AvenueRequiredDocTypes rows; undefined when the read failed (requiredDocs then uses the bundled checklist). */
  required?: DocType[];
  membership?: IMyMembership;
  /** Approved calendar entries for the Open calendar (7 days from today). */
  week: ICalendarEntry[];
}

const SPACE_WORD: Record<Space, string> = { Kitchen: 'Kitchen', Dining: 'Dining Room', 'Whole facility': 'Private event' };

/** Days shown in the Open calendar. */
const OPEN_DAYS: number = 7;

/** A clock that ticks every `ms`, so the countdown moves without a reload. */
function useNow(ms: number): number {
  const [now, setNow] = React.useState<number>(() => Date.now());
  React.useEffect(() => { const id: number = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(id); }, [ms]);
  return now;
}

/** "Upcoming Reservations" (client wording, 3 Dec 2026): the next reservation as one card, how many more follow, one action. */
function NextReservation(props: { next: INextBooking; more: number; data: IPortalData; now: number; onOpen: (id: string) => void; onAll: () => void }): React.ReactElement {
  const rq: IMyRequest = props.next.request;
  const tz: string = displayTimeZone(props.data.facility);
  const l = nextReservationLines(rq, props.data.facility, tz, props.now);
  // Developer, 4 Dec: up to three, each its own block under a hairline (one card, no boxes inside); Starts in on the first only.
  return (
    <div className={`${s.nextRes} ${s.upList}`} data-testid="upcoming-list">
      <article className={s.nextResRow} aria-labelledby="next-res-label" data-testid="next-reservation">
        <div className={s.nextResText}>
          <h3 id="next-res-label" className={s.nextResLabel}>{`Your next reservation · ${SPACE_WORD[rq.space] || rq.space}`}</h3>
          <p className={s.nextResCount}>{l.countdown}</p>
          <p>{l.entry}</p>
          <p>{l.when}</p>
          {props.next.phase === 'waiting' && <p className={s.nextResWait}>Waiting for Flavors to confirm</p>}
        </div>
        <div className={s.nextResSide}>
          <button type="button" className={s.btn} onClick={() => props.onOpen(rq.requestId)}>View Reservation</button>
        </div>
      </article>
      {props.more > 0 && <button type="button" className={s.nextResMore} onClick={props.onAll} data-testid="more-reservations">{`+${props.more}`}<span>{props.more === 1 ? 'more reservation' : 'more reservations'}</span><RefIcon name="chevron-right" size={16} /></button>}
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
      <i aria-hidden="true">!</i><strong>{i.title}</strong>
      <button type="button" className={s.linkBtn} onClick={() => onNavigate(i.target)}>{i.target === 'documents' ? (i.kind === 'onboarding-docs' ? 'Upload documents' : 'Upload renewal') : 'View'}</button>
    </div>
  );
  if (items.length === 1) { return <section aria-label="Needs your attention" className={s.attn4}>{row(items[0])}</section>; }
  return (
    <section aria-label="Needs your attention" className={`${s.attn4} ${s.attnOne}`}>
      <div className={urgent ? s.attnUrgent : ''}>
        <i aria-hidden="true">!</i>
        <strong>{docs && items.every(i => i.target === 'documents') ? `${items.length} documents need attention` : `${items.length} things need your attention`}{urgent ? ' · one has expired' : ''}</strong>
        <span className={s.attnActs}>
          <button type="button" className={s.linkBtn} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show all'}</button>
          <button type="button" className={s.linkBtn} onClick={() => onNavigate(docs ? 'documents' : items[0].target)}>{docs ? 'Review documents' : 'View'}</button>
        </span>
      </div>
      {open && <div className={s.attnList}>{items.map(row)}</div>}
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
  const home = useLoad<IHomeData>(async () => {
    const todayYmd: string = localDay(new Date(), tz);
    const w = queryWindow(todayYmd, OPEN_DAYS);
    const [requests, documents, flags, required, membership, week] = await Promise.all([
      source.listMyRequests(), source.listMyDocuments(), source.listMyFlags().catch((): IMyFlag[] => []), source.listRequiredDocTypes().catch(() => undefined),
      source.getMyMembership(userEmail).catch(() => undefined),
      tabOn('calendar') || tabOn('book') ? source.listCalendar(w.fromUtc, w.toUtc).catch((): ICalendarEntry[] => []) : Promise.resolve<ICalendarEntry[]>([])
    ]);
    return { requests, documents, flags, required, membership, week };
  }, [source, userEmail, isDemo]);

  useSheetCover(homeRef, markRef, phoneSize, !!home.data);
  if (home.error) {
    return <div className={s.container}><div className={s.errorPanel} role="alert"><strong>We could not load your overview.</strong><span>{home.error}</span><button type="button" className={s.btn} onClick={home.reload}>Try again</button></div></div>;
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
  const next: INextBooking | undefined = pickNextBooking(d.requests, now);
  const rest: IMyRequest[] = next ? d.requests.filter(q => q.requestId !== next.request.requestId && q.status !== 'Cancelled' && q.status !== 'Declined' && Date.parse(q.endUtc) > now).sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc)) : [];
  const busy = buildBusyMap(d.week, undefined, (data.facility.earlyEntryMinutes || 0) + (data.facility.cleanupMinutes || 0)); // the Open calendar's and Reservations' gap
  const days: IOpenDay[] = Array.from({ length: OPEN_DAYS }, (_, i) => openDayText(data.resources, busy, addDays(todayYmd, i), tz, now));
  const first: string = (props.userName || '').split(' ')[0];
  const hr: number = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).format(new Date(now))) % 24;
  const greet: string = `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${first ? `, ${first}` : ''}.`;
  const goCal = (day?: string): void => { if (props.onOpenCalendar) { props.onOpenCalendar(day); } else { onNavigate('calendar'); } };
  const goBook = (day?: string): void => { if (props.onBook) { props.onBook(undefined, day); } else { onNavigate('book'); } };
  const attention: IActionItem[] = items.filter(i => i.target === 'documents' && tabOn(i.target)); // the client's setup alert: only while documents are missing
  // Same three states as the Open calendar (`cookingLoad`): a partly busy day is not called Busy (4 Dec audit).
  const dayWord = (x: IOpenDay): string => x.state === 'free' ? 'Free' : x.state === 'part' ? 'Some busy' : 'Busy';
  const dayName = (ymd: string): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${ymd}T12:00:00Z`));
  return (
    <div className={s.h4} ref={homeRef} data-cover="0">
      <HomeHero facility={data.facility.title} greeting={greet} title="Your Business. Your Workspace." lede="Manage your reservations, access facility resources, maintain your compliance, and stay connected to your culinary community.">
        <div className={s.heroActs}>
          {tabOn('book') && <button type="button" className={`${s.btn} ${s.btnCitrus}`} onClick={() => goBook()}>Make a Reservation</button>}
          {tabOn('bookings') && <button type="button" className={`${s.btn} ${s.heroBtn2}`} onClick={() => onNavigate('bookings')}>View My Reservations</button>}
        </div>
      </HomeHero>
      <div className={r['home-sheet']} data-idle>
        <span ref={markRef} className={r['sheet-mark']} aria-hidden="true" />
        {tabOn('book') && !next && blocked && (
          <div className={s.blockedNote}><p>You need a current document on file before you can make a reservation.</p>{tabOn('documents') && <button type="button" className={s.btn} onClick={() => onNavigate('documents')}>Renew your {blockingDoc || 'document'}</button>}</div>
        )}
        {attention.length > 0 && <AttnBanner items={attention} onNavigate={onNavigate} />}

        <div className={s.homeGrid}>
          {tabOn('bookings') && (
            <section className={s.homeSec} aria-labelledby="home-upcoming">
              <h2 id="home-upcoming" className={s.homeSecHead}>Upcoming Reservations</h2>
              {next ? <NextReservation next={next} more={rest.length} data={data} now={now} onOpen={open} onAll={() => onNavigate('bookings')} />
                : (
                  <div className={s.nextRes}>
                    <div className={s.nextResText}><p className={s.homeEmpty} data-testid="upcoming-empty">No upcoming reservations.</p></div>
                  </div>
                )}
            </section>
          )}

          {tabOn('book') && (
            <section className={s.homeSec} aria-labelledby="home-week">
              <div className={s.homeSecHeadRow}>
                <h2 id="home-week" className={s.homeSecHead}>Open calendar</h2>
                {tabOn('calendar') && <button type="button" className={s.pillarLink} onClick={() => goCal()}>See the full calendar<RefIcon name="chevron-right" size={16} /></button>}
              </div>
              <ul className={s.weekTiles} data-testid="this-week">
                {days.map(x => (
                  <li key={x.ymd}>
                    <button type="button" className={s.weekTile} data-state={x.state} onClick={() => goCal(x.ymd)} title={x.text}
                      aria-label={`${facilityDayLabel(x.ymd, todayYmd)}: ${x.text}. Open in the calendar`}>
                      <small>{dayName(x.ymd).toUpperCase()}</small><b>{Number(x.ymd.slice(8))}</b><span>{dayWord(x)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
