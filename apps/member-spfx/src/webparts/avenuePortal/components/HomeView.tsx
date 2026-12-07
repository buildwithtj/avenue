import * as React from 'react';
import s from './Site.module.scss';
import type { DocType, ICalendarEntry, IMyDocumentSubmission, IMyEventRequest, IMyFlag, IMyMembership, IMyRequest, INotice, IPlan, Space } from '../../../avenue/contracts';
import { addDays, displayTimeZone, localDay, queryWindow } from '../../../avenue/calendar';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { actionItems, facilityDayLabel, isBookingBlocked, newestPerType, pickNextBooking } from '../../../avenue/home';
import { requiredRows, requiredSummary, type IRequiredRow } from '../../../avenue/compliance';
import { hoursUsed } from '../../../avenue/booking';
import { dueInfo } from '../../../avenue/payments';
import { memberPlan } from '../../../avenue/plans';
import { eventChecklistsOpen } from '../../../avenue/eventChecklist';
import { artPhoto, diningRoomImage } from '../assets';
import { Media, mediaStack } from './Media';
import type { IActionItem, INextBooking } from '../../../avenue/home';
import { tabOn } from '../../../avenue/release';
import { requiredTypesFor } from '../../../avenue/onboardingDocs';
import { nextReservationLines, openDayText, type IOpenDay } from '../../../avenue/ui-view';
import { buildBusyMap } from '../../../avenue/availability';
import type { ReservationKind } from '../../../avenue/bookingFlow';
import type { IPortalData, TabKey } from './AvenuePortal';
import { formatDate, useLoad } from './ui';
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
  required?: DocType[];
  membership?: IMyMembership;
  /** Approved calendar entries for the Calendar (7 days from today). */
  week: ICalendarEntry[];
  /** Notices from Flavors, pinned first then newest; undefined when the read failed. */
  notices?: INotice[];
  /** The member's own event requests; undefined when the read failed. */
  events?: IMyEventRequest[];
  /** The membership read failed (undefined membership alone means not set up yet). */
  membershipFailed: boolean;
}

/** A read that may be missing from the source or may fail: undefined then, so its section shows its own error line. */
const safe = <T,>(f: () => Promise<T>): Promise<T | undefined> => Promise.resolve().then(f).catch((): undefined => undefined);
const SPACE_WORD: Record<Space, string> = { Kitchen: 'Kitchen', Dining: 'Dining Room', 'Whole facility': 'Private event' };
const REQ_RANK: Record<string, number> = { expired: 0, missing: 1, expiring: 2, waiting: 3 };
const reqWord = (x: IRequiredRow): string => x.state === 'expired' ? 'Expired' : x.state === 'missing' ? (x.rejected ? 'Not accepted · upload again' : 'Not uploaded')
  : x.state === 'expiring' ? `Expires in ${x.daysLeft} day${x.daysLeft === 1 ? '' : 's'}` : 'Waiting for review';

/** Days shown in the Calendar. */
const OPEN_DAYS: number = 7;

/** A clock that ticks every `ms`, so the countdown moves without a reload. */
function useNow(ms: number): number {
  const [now, setNow] = React.useState<number>(() => Date.now());
  React.useEffect(() => { const id: number = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(id); }, [ms]);
  return now;
}

/** "Upcoming Reservations" (client wording, 3 Dec 2026): the next reservation as one card, how many more follow, one action. */
function NextReservation(props: { next: INextBooking; later: IMyRequest[]; more: number; data: IPortalData; now: number; onOpen: (id: string) => void; onAll: () => void }): React.ReactElement {
  const rq: IMyRequest = props.next.request;
  const tz: string = displayTimeZone(props.data.facility);
  const l = nextReservationLines(rq, props.data.facility, tz, props.now);
  // Developer, 4 Dec: up to three, each its own block under a hairline (one card, no boxes inside); Starts in on the first only.
  return (
    <div className={`${s.nextRes} ${s.upList}`} data-testid="upcoming-list">
      <article className={s.nextResRow} aria-labelledby="next-res-label" data-testid="next-reservation">
        <div className={s.nextResText}>
          <h3 id="next-res-label" className={s.nextResLabel}>{`Your Next Reservation · ${SPACE_WORD[rq.space] || rq.space}`}</h3>
          <p className={s.nextResCount}>{l.countdown}</p>
          <p>{l.entry}</p>
          <p>{l.when}</p>
          {props.next.phase === 'waiting' && <p className={s.nextResWait}>Waiting for Flavors to confirm</p>}
        </div>
        <div className={s.nextResSide}>
          <button type="button" className={s.btn} onClick={() => props.onOpen(rq.requestId)}>View Reservation</button>
        </div>
      </article>
      {props.later.map(q => (
        <article key={q.requestId} className={s.nextResRow} data-testid="later-reservation">
          <div className={s.nextResText}>
            <h3 className={s.nextResLabel}>{SPACE_WORD[q.space] || q.space}</h3>
            <p>{nextReservationLines(q, props.data.facility, tz, props.now).when}</p>
            {q.status !== 'Approved' && <p className={s.nextResWait}>Waiting for Flavors to confirm</p>}
          </div>
          <button type="button" className={s.pillarLink} aria-label={`View reservation, ${nextReservationLines(q, props.data.facility, tz, props.now).when}`} onClick={() => props.onOpen(q.requestId)}>View<RefIcon name="chevron-right" size={16} /></button>
        </article>
      ))}
      {props.more > 0 && <button type="button" className={s.pillarLink} onClick={props.onAll}>{`+${props.more} more in My Reservations`}<RefIcon name="chevron-right" size={16} /></button>}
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
    let membershipFailed: boolean = false;
    const [requests, documents, flags, required, membership, week, notices, events] = await Promise.all([
      source.listMyRequests(), source.listMyDocuments(), source.listMyFlags().catch((): IMyFlag[] => []), source.listRequiredDocTypes().catch(() => undefined),
      source.getMyMembership(userEmail).catch(() => { membershipFailed = true; return undefined; }),
      tabOn('calendar') || tabOn('book') ? source.listCalendar(w.fromUtc, w.toUtc).catch((): ICalendarEntry[] => []) : Promise.resolve<ICalendarEntry[]>([]),
      tabOn('notices') ? safe(() => source.listNotices()) : Promise.resolve<INotice[]>([]),
      tabOn('events') ? safe(() => source.listMyEventRequests()) : Promise.resolve<IMyEventRequest[]>([])
    ]);
    const sorted: INotice[] | undefined = notices && notices.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.publishedUtc) - Date.parse(a.publishedUtc));
    return { requests, documents, flags, required, membership, week, notices: sorted, events, membershipFailed };
  }, [source, userEmail, isDemo]);

  useSheetCover(homeRef, markRef, phoneSize, !!home.data);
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
  const next: INextBooking | undefined = pickNextBooking(d.requests, now);
  const rest: IMyRequest[] = next ? d.requests.filter(q => q.requestId !== next.request.requestId && q.status !== 'Cancelled' && q.status !== 'Declined' && Date.parse(q.endUtc) > now).sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc)) : [];
  const later: IMyRequest[] = rest.slice(0, 2);
  const busy = buildBusyMap(d.week, undefined, (data.facility.earlyEntryMinutes || 0) + (data.facility.cleanupMinutes || 0)); // the Calendar's and Reservations' gap
  const days: IOpenDay[] = Array.from({ length: OPEN_DAYS }, (_, i) => openDayText(data.resources, busy, addDays(todayYmd, i), tz, now));
  const first: string = (props.userName || '').split(' ')[0];
  const hr: number = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).format(new Date(now))) % 24;
  const greet: string = `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${first ? `, ${first}` : ''}.`;
  const goCal = (day?: string): void => { if (props.onOpenCalendar) { props.onOpenCalendar(day); } else { onNavigate('calendar'); } };
  const goBook = (day?: string): void => { if (props.onBook) { props.onBook(undefined, day); } else { onNavigate('book'); } };
  const attention: IActionItem[] = items.filter(i => tabOn(i.target));
  // 1.17.27 (developer, 4 Dec): the client's line under the title becomes four columns, their own phrases as titles, each with one
  // live line and one link. Replaces the separate At a glance list.
  const reqRows = requiredRows(requiredTypes, d.documents, todayYmd);
  const reqN = requiredSummary(reqRows);
  const docsOk: boolean = reqRows.length === 0 || reqN.current === reqRows.length;
  const nextWhen: string | undefined = next ? nextReservationLines(next.request, data.facility, tz, now).when : undefined;
  const resourcesGo: TabKey | undefined = (['storage', 'events', 'policies'] as TabKey[]).filter(t => tabOn(t))[0];
  const pillars: { key: string; icon: string; title: string; status: string; state?: 'ok' | 'warn'; link: string; go: TabKey }[] = [
    ...(tabOn('bookings') ? [{ key: 'res', icon: 'calendar-days', title: 'Manage Your Reservations', status: nextWhen ? `Next: ${nextWhen}` : 'None coming up', link: 'My Reservations', go: 'bookings' as TabKey }] : []),
    ...(resourcesGo ? [{ key: 'fac', icon: 'archive', title: 'Access Facility Resources', status: 'Storage, events, policies', link: resourcesGo === 'storage' ? 'Storage' : resourcesGo === 'events' ? 'Events' : 'Policies', go: resourcesGo }] : []),
    ...(tabOn('documents') ? [{ key: 'docs', icon: 'shield-check', title: 'Maintain Your Compliance', status: reqRows.length === 0 ? 'Nothing required yet' : docsOk ? 'All documents current' : `${reqN.current} of ${reqRows.length} documents current`, state: (docsOk ? 'ok' : 'warn') as 'ok' | 'warn', link: 'Documents', go: 'documents' as TabKey }] : []),
    ...(tabOn('notices') ? [{ key: 'com', icon: 'users', title: 'Stay Connected to Your Culinary Community', status: d.notices && d.notices[0] ? d.notices[0].title : 'No new notices', link: 'Notices', go: 'notices' as TabKey }] : [])
  ];
  // Same three states as the Calendar (`cookingLoad`): a partly busy day is not called Busy (4 Dec audit).
  const dayWord = (x: IOpenDay): string => x.state === 'free' ? 'Free' : x.state === 'part' ? 'Some busy' : 'Busy';
  const dayName = (ymd: string): string => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${ymd}T12:00:00Z`));
  // 1.17.27 (developer, 4 Dec: "Home is still too short"): the client's four themes, filled in below the columns.
  const spaces: { key: string; title: string; text: string; tag: string; photo?: string; go: () => void }[] = [
    ...(tabOn('book') ? [{ key: 'cook', title: 'Cook Station', text: 'Stoves, ovens, fryers and prep tables', tag: 'Kitchen', photo: artPhoto('stove'), go: () => goBook() }] : []),
    ...(tabOn('book') && props.onBook ? [{ key: 'dining', title: 'Dining Room', text: 'Private events and client tastings', tag: 'Events', photo: diningRoomImage, go: () => props.onBook && props.onBook('private-event') }] : []),
    ...(tabOn('storage') ? [{ key: 'storage', title: 'Storage', text: 'Dry shelves, fridges and freezers', tag: 'Dry and cold', photo: artPhoto('fridge'), go: () => onNavigate('storage') }] : [])
  ];
  const docsDue: IRequiredRow[] = reqRows.filter(x => x.state !== 'current').sort((a, b) => REQ_RANK[a.state] - REQ_RANK[b.state] || (a.daysLeft ?? 0) - (b.daysLeft ?? 0)).slice(0, 3);
  const plan: IPlan | undefined = memberPlan(d.membership, []);
  const facToday: string = localDay(new Date(now), data.facility.timeZone); // money periods stay on the facility's calendar
  const used: number = d.membership ? hoursUsed(d.requests, data.facility.timeZone, new Date(now), d.membership.hoursByPeriod) : 0;
  const allowance: number | undefined = plan ? plan.monthlyHours : undefined;
  const renews: string | undefined = d.membership && d.membership.collectionDay !== undefined ? dueInfo(d.membership.collectionDay, facToday).dueYmd : undefined;
  const fmtUsed = (n: number): string => String(Math.round(n * 10) / 10);
  const nextEvent: IMyEventRequest | undefined = (d.events || []).filter(e => eventChecklistsOpen(e.outcome) && e.eventDate >= facToday).sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
  const noticeDay = (n: INotice): string => formatDate(localDay(n.publishedUtc, tz));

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
          <div className={s.blockedNote}><p>You need a current document on file before you can make a reservation.</p>{tabOn('documents') && <button type="button" className={s.btn} onClick={() => onNavigate('documents')}>Renew your {blockingDoc || 'document'}</button>}</div>
        )}
        {attention.length > 0 && <AttnBanner items={attention} onNavigate={onNavigate} />}

        {pillars.length > 0 && (
          <ul className={s.pillars} aria-label="Your workspace" data-testid="home-pillars">
            {pillars.map(p => (
              <li key={p.key}>
                <span className={s.pillarIcon} aria-hidden="true"><RefIcon name={p.icon} size={24} /></span>
                <h2>{p.title}</h2>
                <p data-state={p.state}>{p.status}</p>
                <button type="button" className={s.pillarLink} onClick={() => onNavigate(p.go)}>{p.link}<RefIcon name="chevron-right" size={16} /></button>
              </li>
            ))}
          </ul>
        )}

        <div className={s.homeGrid}>
          {tabOn('bookings') && (
            <section className={s.homeSec} aria-labelledby="home-upcoming">
              <h2 id="home-upcoming" className={s.homeSecHead}>Upcoming Reservations</h2>
              {next ? <NextReservation next={next} later={later} more={rest.length - later.length} data={data} now={now} onOpen={open} onAll={() => onNavigate('bookings')} />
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
                <h2 id="home-week" className={s.homeSecHead}>This Week</h2>
                {tabOn('calendar') && <button type="button" className={s.pillarLink} onClick={() => goCal()}>Calendar<RefIcon name="chevron-right" size={16} /></button>}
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

        {spaces.length > 0 && (
          <section className={s.homeSec} aria-labelledby="home-spaces">
            <h2 id="home-spaces" className={s.homeSecHead}>Facility Resources</h2>
            <ul className={s.spaceTiles} data-testid="home-spaces">
              {spaces.map(x => (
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
        )}

        <div className={s.homeGrid}>
          {tabOn('documents') && (
            <section className={`${s.homeSec} ${s.homeCard}`} aria-labelledby="home-docs">
              <div className={s.homeSecHeadRow}>
                <span className={s.homeSecTitle}><span className={s.homeSecIcon} data-tone={docsDue.length > 0 ? 'warn' : 'ok'} aria-hidden="true"><RefIcon name="shield-check" size={20} /></span><h2 id="home-docs" className={s.homeSecHead}>Your Compliance</h2></span>
                <button type="button" className={s.pillarLink} onClick={() => onNavigate('documents')}>All Documents<RefIcon name="chevron-right" size={16} /></button>
              </div>
              {reqRows.length === 0 ? <p className={s.homeEmpty} data-testid="docs-line">No documents are required yet.</p>
                : docsDue.length === 0 ? <p className={s.homeEmpty} data-state="ok" data-testid="docs-line">All documents current</p>
                  : (
                    <ul className={s.homeRows} data-testid="docs-due">
                      {docsDue.map(x => (
                        <li key={x.type}>
                          <span className={s.homeRowText}><b>{x.type}</b><small data-state={x.state === 'waiting' ? undefined : 'warn'}>{reqWord(x)}</small></span>
                          <button type="button" className={s.pillarLink} aria-label={`${x.state === 'waiting' ? 'View' : 'Upload'} ${x.type}`} onClick={() => onNavigate('documents')}>{x.state === 'waiting' ? 'View' : 'Upload'}<RefIcon name="chevron-right" size={16} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
            </section>
          )}

          {tabOn('membership') && (
            <section className={`${s.homeSec} ${s.homeCard}`} aria-labelledby="home-plan">
              <div className={s.homeSecHeadRow}>
                <span className={s.homeSecTitle}><span className={s.homeSecIcon} data-tone={used > (allowance || Infinity) ? 'warn' : undefined} aria-hidden="true"><RefIcon name="id-card" size={20} /></span><h2 id="home-plan" className={s.homeSecHead}>Your Plan This Month</h2></span>
                <button type="button" className={s.pillarLink} onClick={() => onNavigate('membership')}>Membership<RefIcon name="chevron-right" size={16} /></button>
              </div>
              {d.membershipFailed ? <p className={s.homeEmpty} role="alert">We could not load your plan. Open Membership to try again.</p>
                : !plan ? <p className={s.homeEmpty} data-testid="plan-empty">Your plan appears here once Flavors has set it up.</p>
                  : (
                    <div className={s.planBlock} data-testid="home-plan">
                      <p className={s.planName}>{plan.name}</p>
                      {allowance !== undefined && allowance > 0 ? (
                        <>
                          <p id="home-plan-used" className={s.planUsed}>{`${fmtUsed(used)} of ${allowance} hours used`}</p>
                          <div className={s.planBar} role="progressbar" aria-labelledby="home-plan-used" aria-valuemin={0} aria-valuemax={allowance} aria-valuenow={Math.min(used, allowance)} data-over={used > allowance ? '1' : undefined}>
                            <i style={{ width: `${Math.min(100, Math.round((used / allowance) * 100))}%` }} />
                          </div>
                        </>
                      ) : <p className={s.planUsed}>{`${fmtUsed(used)} hours used`}</p>}
                      <dl className={s.planFacts}><dt>Renews</dt><dd>{renews ? formatDate(renews) : 'Not set yet'}</dd></dl>
                    </div>
                  )}
            </section>
          )}
        </div>

        {(tabOn('notices') || tabOn('events')) && (
          <section className={`${s.homeSec} ${s.homeCard}`} aria-labelledby="home-community">
            <div className={s.homeSecHeadRow}>
              <span className={s.homeSecTitle}><span className={s.homeSecIcon} data-tone={undefined} aria-hidden="true"><RefIcon name="users" size={20} /></span><h2 id="home-community" className={s.homeSecHead}>Community</h2></span>
              <span className={s.homeLinks}>
                {tabOn('notices') && <button type="button" className={s.pillarLink} onClick={() => onNavigate('notices')}>Notices<RefIcon name="chevron-right" size={16} /></button>}
                {tabOn('events') && <button type="button" className={s.pillarLink} onClick={() => onNavigate('events')}>Events<RefIcon name="chevron-right" size={16} /></button>}
              </span>
            </div>
            <ul className={s.homeRows} data-testid="home-community">
              {tabOn('notices') && (d.notices === undefined ? <li><span className={s.homeRowText} role="alert"><b>We could not load the notices.</b></span></li>
                : d.notices.length === 0 ? <li><span className={s.homeRowText}><b>No notices from Flavors yet.</b></span></li>
                  : d.notices.slice(0, 2).map(n => <li key={n.id}><span className={s.homeRowText}><b>{n.title}</b><small>{`Notice · ${noticeDay(n)}`}</small></span></li>))}
              {tabOn('events') && (d.events === undefined ? <li><span className={s.homeRowText} role="alert"><b>We could not load your events.</b></span></li>
                : <li><span className={s.homeRowText}><b>{nextEvent ? `${nextEvent.pkg} event` : 'No upcoming events'}</b><small>{nextEvent ? `Your event · ${formatDate(nextEvent.eventDate)}` : 'Private events and tastings you plan show here'}</small></span></li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
