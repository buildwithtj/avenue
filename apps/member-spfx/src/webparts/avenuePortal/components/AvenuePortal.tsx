import * as React from 'react';
import { installSmoothScrollX } from './smoothScrollX';
import { installSmoothScroll, scrollMainTo } from './smoothScroll';
import { brandLogoOnDark } from '../assets';
import { MessageBar, MessageBarType } from '@fluentui/react';
import styles from './AvenuePortal.module.scss';
import s from './Site.module.scss';
import { type CheckInKind, fsmList, pickPermitNumber, type IDiningTable, type IFacility, type IMyDocumentSubmission, type INotice, type IResource } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import CalendarView from './CalendarView';
import CheckInView, { type ICheckInViewProps } from './CheckInView';
import { Skeleton } from './Loaders';
import DocumentsView from './DocumentsView';
import HomeView from './HomeView';
import { type IFeedbackPrefs, type IToast, buzz, chime, notify, readPrefs, toast, writePrefs } from './feedback';
import { DEMO_MEMBER_EMAIL } from '../../../avenue/demoData';
import MyBookings from './MyBookings';
import NoticesView from './NoticesView';
import ProfileDrawer from './ProfileDrawer';
import MoreSheet from './MoreSheet';
import { useFullBleed, useScrollFx } from './mobileFx';
import BookFlow from './BookFlow';
import BillingView from './BillingView';
import MembershipView from './MembershipView';
import JoinView from './JoinView';
import WelcomeView from './WelcomeView';
import InactiveView, { INACTIVE_TABS } from './InactiveView';
import SupportView from './SupportView';
import EventsView from './EventsView';
import StorageView from './StorageView';
import TeamView from './TeamView';
import PoliciesView from './PoliciesView';
import { displayTimeZone, localDay } from '../../../avenue/calendar';
import { MOCK_PAYMENTS } from '../../../avenue/billing';
import { joinGate, MOCK_JOIN_KEY, mockJoined } from '../../../avenue/join';
import { tabOn } from '../../../avenue/release';
import type { ReservationKind } from '../../../avenue/bookingFlow';
import { reservationAlerts, type AlertAction, type IReservationAlert } from '../../../avenue/reservationAlerts';
import { ErrorBoundary, SECTION_SHOWN, useAlerts, useLoad, useReadIds } from './ui';
import { SizeContext, anim, useContainerLayout, useReducedMotion, type PortalSize } from './motion';
import { useSiteMotion } from './siteMotion';
import { initials } from '../../../avenue/ui-view';
import { coveredBelow } from '../../../avenue/ui-helpers';
import r from './Ref.module.scss';
import { SiteFooter, MESSAGE_FLAVORS } from './SiteFooter';
import { FacilityLogo, PageHead, RefIcon } from './RefUi';
import { acquireImmersive, releaseImmersive } from '../immersive';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IAvenuePortalProps {
  /** Undefined when the web part has no facility configured. */
  source: AvenueReadSource | undefined;
  isDemo: boolean;
  /** Staff page only: shows the "for member" field on Documents. The flow, not this flag, decides who may use it. */
  staffUpload?: boolean;
  userDisplayName: string;
  /** Signed-in user's e-mail; selects their own membership row. */
  userEmail: string;
  /** [PROPOSED] Hide the SharePoint header and left navigation around the portal (web part property, read mode only). Default off here; the web part passes it on. */
  immersive?: boolean;
}

export interface IPortalData {
  facility: IFacility;
  resources: IResource[];
  tables: IDiningTable[];
}

export type TabKey = 'home' | 'book' | 'calendar' | 'bookings' | 'checkin' | 'documents' | 'billing' | 'membership' | 'join' | 'notices' | 'support' | 'events' | 'storage' | 'team' | 'policies';

/** Primary links, in plain words. Screens whose module is not in the release are hidden by tabOn. */
const PRIMARY: { key: TabKey; label: string; icon: string }[] = [
  // Kitchen icons: chef's hat, stock pot, order ticket, prep calendar, service bell.
  { key: 'home', label: 'Home', icon: 'M7 14.5a4 4 0 1 1 1.6-7.7 4 4 0 0 1 6.8 0A4 4 0 1 1 17 14.5V18H7zM7 21h10M10 18v-3M14 18v-3' },
  { key: 'book', label: 'Reservations', icon: 'M3 10h18M5 10v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7M2 12h3M19 12h3M9 7V5M12 7V3.5M15 7V5' },
  { key: 'bookings', label: 'My Reservations', icon: 'M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 8h6M9 12h6M9 16h3' },
  { key: 'calendar', label: 'Calendar', icon: 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5M9 15h2M13 15h2' },
  { key: 'notices', label: 'Notices', icon: 'M5 17a7 7 0 0 1 14 0zM12 10V8M10.5 7h3M3 20h18' }
];


/** Sidebar (wide layout): MEMBER and ACCOUNT groups. Same tab keys and tabOn gating as the top bar; extra line icons for the account pages. */
const IC = {
  checkin: 'M5 12l4 4 10-10M4 20h16',
  membership: 'M4 7h16v10H4zM4 11h16M8 15h3',
  billing: 'M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 3 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3',
  documents: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  support: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  events: 'M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6',
  storage: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h2M8 17h2',
  team: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 7M18 14a7 7 0 0 1 4 7',
  policies: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9.5 12l2 2 3.5-4'
};
const SIDE: { label: string; items: { key: TabKey; label: string; icon: string }[] }[] = [
  { label: 'Member', items: [
    { key: 'home', label: 'Home', icon: '' }, { key: 'book', label: 'Reservations', icon: '' }, { key: 'bookings', label: 'My Reservations', icon: '' },
    { key: 'calendar', label: 'Calendar', icon: '' }, { key: 'checkin', label: 'Check-In/Check-Out', icon: IC.checkin }] },
  { label: 'Account', items: [
    { key: 'membership', label: 'Membership', icon: IC.membership }, { key: 'billing', label: 'Billing', icon: IC.billing }, { key: 'documents', label: 'Documents', icon: IC.documents },
    { key: 'notices', label: 'Notices', icon: '' }, { key: 'support', label: 'Messages', icon: IC.support }, { key: 'events', label: 'Events', icon: IC.events },
    { key: 'storage', label: 'Storage', icon: IC.storage }, { key: 'team', label: 'My Team', icon: IC.team }, { key: 'policies', label: 'Policies and Help', icon: IC.policies }] }
];
const CRUMB: Partial<Record<TabKey, string>> = { home: 'Overview', book: 'Reservations', bookings: 'My Reservations', calendar: 'Calendar', notices: 'Notices', checkin: 'Check-In/Check-Out', documents: 'Documents', billing: 'Billing', membership: 'Membership', support: 'Messages', events: 'Events', storage: 'Storage', team: 'My Team', policies: 'Policies and Help', join: 'Join' };

/** Header for every screen without its own: eyebrow, title, one line. Same band and type size as the main pages. */
const PAGE_HEAD: Partial<Record<TabKey, { title: string; lede: string }>> = {
  checkin: { title: 'Check-In/Check-Out', lede: 'Entry and exit checklists, and team wellness.' },
  documents: { title: 'Documents', lede: 'Permits and insurance, kept current.' },
  billing: { title: 'Billing', lede: 'Invoices and payments.' },
  membership: { title: 'Membership', lede: 'Your plan and hours.' },
  support: { title: 'Messages', lede: 'Ask a question or report a problem. Flavors Culinary Hub | Hyattsville replies here.' },
  events: { title: 'Events', lede: 'Reserve the entire facility for a private event.' },
  storage: { title: 'Storage', lede: 'Fridge, freezer and dry storage on request.' },
  team: { title: 'My Team', lede: 'The people who work with you. Their names fill in the wellness check.' },
  policies: { title: 'Policies and Help', lede: 'How reservations, cancellations, payments and documents work at Flavors Culinary Hub | Hyattsville.' },
  join: { title: 'Join', lede: 'Choose a plan to start making reservations.' }
};
/** Account screens open from the avatar menu; while one is open the avatar shows as the current place. */
const SIDE_ICON: Record<string, string> = { home: 'layout-dashboard', book: 'cooking-pot', bookings: 'calendar-days', calendar: 'clock-3', checkin: 'clipboard-check', membership: 'id-card', billing: 'credit-card', documents: 'file-text', notices: 'bell', support: 'message-square', events: 'sparkles', storage: 'archive', policies: 'shield-check', team: 'users' };
/** Which primary item a secondary screen belongs to, so the bar always shows where you are. */
const PARENT: Partial<Record<TabKey, TabKey>> = { checkin: 'bookings', join: 'home', events: 'book' };
/** Phone tab bar (developer, 7 Dec 2026): five tabs in a floating glass capsule; only the open tab shows its name, so the full names fit.
 *  Notices is not a tab on the phone: the bell opens it, and More lists it. */
const PHONE: TabKey[] = ['home', 'book', 'bookings', 'calendar'];

/** ?reservation=<id>&action=extend (1.17.27); ?booking=<id> still works for links the flows already send. */
/**
 * Part 2 B4: Check-In's Permit # (the number on the newest current permit) and FSM On Duty choices (team members marked FSM with a
 * certificate number). Waits for both reads so the form opens pre-filled; a failed or missing read leaves that field empty.
 */
function CheckInWithSession(props: ICheckInViewProps): React.ReactElement {
  const { source, facility } = props;
  const info = useLoad<{ permitNo?: string; fsms: { name: string; certNo: string }[]; fsmError: boolean }>(async () => {
    const [docs, team] = await Promise.all([
      Promise.resolve().then(() => source.listMyDocuments()).catch((): IMyDocumentSubmission[] => []),
      Promise.resolve().then(() => source.listMyTeam()).catch((): undefined => undefined)
    ]);
    return { permitNo: pickPermitNumber(docs, localDay(new Date(), displayTimeZone(facility))), fsms: fsmList(team || []), fsmError: !team };
  }, [source, facility]);
  return info.data ? <CheckInView {...props} permitNo={info.data.permitNo} fsms={info.data.fsms} fsmError={info.data.fsmError} /> : <Skeleton label="Loading Check-In" shape="rows" />;
}

type DeepLink = { bookingId: string; action?: string; open?: string };
/** `?open=storage` opens Storage; `?reservation=<id>&action=checkin|checkout` opens Check-In/Check-Out for it; other actions open My Reservations. */
export function readDeepLink(): DeepLink | undefined {
  try {
    const q: URLSearchParams = new URLSearchParams(window.location.search);
    const id: string | null = q.get('reservation') || q.get('booking');
    if (q.get('open') === 'storage' && !id) { return { bookingId: '', open: 'storage' }; }
    return id && /^[A-Za-z0-9._-]{1,80}$/.test(id) ? { bookingId: id, action: q.get('action') || undefined } : undefined;
  } catch { return undefined; }
}

/** One icon set for the phone tab bar: 24 px, 1.75 px round line icons (Lucide shapes), the same optical size on every tab. */
const TAB_ICON: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5',
  bookings: 'M8 2v4M16 2v4M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M9 16l2 2 4-4',
  book: 'M12 5v14M5 12h14',
  calendar: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
};
function Icon(props: { d: string }): React.ReactElement {
  return <svg viewBox="-1 -1 26 26" overflow="visible" className={s.navIcon} aria-hidden="true" focusable="false"><path d={props.d} /></svg>;
}

/** Toasts raised by feedback.toast(): slide up above the tab bar, slide out after 3.2 s; hover or focus pauses the timer.
 *  Errors are announced as alerts, the rest politely. */
/** Success moment: a check that draws in (no confetti, 7 Dec 2026), once per event; then it removes itself. Reduced motion: none. */
function Celebration(): React.ReactElement | null {
  const [shot, setShot] = React.useState<{ id: number; text: string } | undefined>();
  const reduced: boolean = useReducedMotion();
  React.useEffect(() => {
    let t: number = 0;
    const on = (e: Event): void => {
      if (reduced) { return; }
      window.clearTimeout(t);
      setShot({ id: Date.now(), text: (e as CustomEvent<{ text: string }>).detail.text });
      t = window.setTimeout(() => setShot(undefined), 900);
    };
    window.addEventListener('avenue-celebrate', on);
    return () => { window.removeEventListener('avenue-celebrate', on); window.clearTimeout(t); };
  }, [reduced]);
  if (!shot) { return null; }
  return (
    <div key={shot.id} className={s.cele} aria-hidden="true">
      <span className={s.celeRing}><svg viewBox="0 0 52 52"><path d="M15 27l8 8 15-17" pathLength={1} /></svg></span>
    </div>
  );
}

function Toaster(): React.ReactElement {
  const [items, setItems] = React.useState<(IToast & { leaving?: boolean })[]>([]);
  const timers: React.MutableRefObject<Record<number, number>> = React.useRef<Record<number, number>>({});
  const reduced: boolean = useReducedMotion();
  const leave = React.useCallback((id: number): void => {
    setItems(xs => xs.map(x => (x.id === id ? { ...x, leaving: true } : x)));
    window.setTimeout(() => setItems(xs => xs.filter(x => x.id !== id)), reduced ? 0 : 160);
  }, [reduced]);
  const arm = (id: number, ms: number): void => { window.clearTimeout(timers.current[id]); timers.current[id] = window.setTimeout(() => leave(id), ms); };
  const pause = (id: number): void => window.clearTimeout(timers.current[id]);
  React.useEffect(() => {
    const on = (e: Event): void => {
      const t: IToast = (e as CustomEvent<IToast>).detail;
      setItems(xs => xs.concat(t).slice(-3));
      arm(t.id, 3200);
    };
    window.addEventListener('avenue-toast', on);
    return () => window.removeEventListener('avenue-toast', on);
  }, [leave]);
  const one = (t: IToast & { leaving?: boolean }): React.ReactElement => (
    <div key={t.id} className={`${s.toast} ${t.tone === 'bad' ? s.toastBad : t.tone === 'info' ? s.toastInfo : ''} ${t.leaving ? s.toastOut : ''}`}
      onMouseEnter={() => pause(t.id)} onMouseLeave={() => arm(t.id, 1500)} onFocus={() => pause(t.id)} onBlur={() => arm(t.id, 1500)} tabIndex={-1}>
      <i aria-hidden="true">{t.tone === 'bad' ? '!' : t.tone === 'info' ? 'i' : '✓'}</i>{t.text}
    </div>
  );
  return (
    <div className={s.toasts}>
      <div role="alert" aria-live="assertive" className={s.toastLane}>{items.filter(t => t.tone === 'bad').map(one)}</div>
      <div role="status" aria-live="polite" className={s.toastLane}>{items.filter(t => t.tone !== 'bad').map(one)}</div>
    </div>
  );
}

export default function AvenuePortal(props: IAvenuePortalProps): React.ReactElement {
  return <ErrorBoundary><PortalInner {...props} /></ErrorBoundary>;
}

/** Registers the bundled Inter Variable face once per page (inlined data URI; nothing is fetched from a font CDN). */
function useBrandFont(): void {
}

/** What a signed-in newcomer can open before joining: the join screen (Home) and the policies. */
const JOIN_TABS: TabKey[] = ['home', 'policies'];

function PortalInner(props: IAvenuePortalProps): React.ReactElement {
  useBrandFont();
  const { source, isDemo, userDisplayName, userEmail, staffUpload } = props;
  const rootRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const layout = useContainerLayout(rootRef);
  const mid = useContainerLayout(rootRef, 720);
  const xxl = useContainerLayout(rootRef, 1600);
  const size: PortalSize = layout === 'wide' ? 'wide' : mid === 'wide' ? 'mid' : 'phone';
  const reduced: boolean = useReducedMotion();
  // Immersive (full screen): body class + scoped style while on. The user menu turns it on or off for this page view.
  const [full, setFull] = React.useState<boolean>(!!props.immersive);
  React.useEffect(() => { setFull(!!props.immersive); }, [props.immersive]);
  // Lenis-style glide for every horizontal rail (wheel sideways and mouse drag); vertical scrolling stays native.
  React.useEffect(() => (rootRef.current ? installSmoothScrollX(rootRef.current) : undefined), []);
  // iOS Safari only fires :active (the press animation, Site.module.scss) when the page has a touch listener. A passive no-op on the
  // document covers the portal root and the sheets and menus that render in document.body. It never prevents anything and does no work.
  React.useEffect(() => { const noop = (): void => undefined; document.addEventListener('touchstart', noop, { passive: true }); return () => document.removeEventListener('touchstart', noop); }, []);
  // The press shrinks a control to .96; on a wide one that moved its edge away from the pointer and the click was lost. Cap the move at 4px a side.
  React.useEffect(() => {
    const cap = (e: Event): void => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('button, a[href], [role], label');
      if (el && el.offsetWidth > 200) { el.style.setProperty('--press', String(1 - 8 / el.offsetWidth)); }
    };
    document.addEventListener('pointerdown', cap, { passive: true, capture: true });
    return () => document.removeEventListener('pointerdown', cap, { capture: true });
  }, []);
  React.useEffect(() => installSmoothScroll(rootRef.current), []);
  React.useEffect(() => {
    if (!full) { return undefined; }
    acquireImmersive();
    return releaseImmersive;
  }, [full]);
  const link = React.useMemo(readDeepLink, []);
  const linkKind: CheckInKind | undefined = link && link.action === 'checkin' ? 'Entry' : link && link.action === 'checkout' ? 'Exit' : undefined;
  const startTab: TabKey = !link ? 'home'
    : link.open === 'storage' ? (tabOn('storage') ? 'storage' : 'home')
    : linkKind ? (tabOn('checkin') ? 'checkin' : 'home')
    : tabOn('bookings') ? 'bookings' : 'home';
  const [tab, setTabRaw] = React.useState<TabKey>(startTab);
  const [deep, setDeep] = React.useState<DeepLink | undefined>(startTab === 'bookings' ? link : undefined);
  const [menu, setMenu] = React.useState<boolean>(false);
  const [more, setMore] = React.useState<boolean>(false);
  // Sections stay mounted once visited (no reload on return); `dir` tells the page which side to enter from.
  const [visited, setVisited] = React.useState<TabKey[]>([startTab]);
  const [dir, setDir] = React.useState<'left' | 'right' | 'none'>('none');
  const [fresh, setFresh] = React.useState<number>(0);
  const [teamVer, setTeamVer] = React.useState<number>(0); // a My Team change reloads Check-In, which stays mounted
  const order = (t: TabKey): number => { const k: TabKey = PARENT[t] || t; const i: number = PRIMARY.map(x => x.key).indexOf(k); return i < 0 ? PRIMARY.length : i; };
  const go = (t: TabKey): void => {
    setTabRaw(prev => { if (prev !== t) { setDir(order(t) >= order(prev) ? 'right' : 'left'); buzz('tap'); } return t; });
    setVisited(v => (v.indexOf(t) >= 0 ? v : v.concat(t)));
  };
  // Pages opened from the More sheet keep "More" lit on the phone tab bar; any other navigation clears it.
  const [viaMore, setViaMore] = React.useState<boolean>(false);
  // Booking details -> Check in for that booking (the checklist page pre-picks it).
  const [checkInFor, setCheckInFor] = React.useState<string | undefined>(startTab === 'checkin' && link ? link.bookingId : undefined);
  const [checkInKind, setCheckInKind] = React.useState<CheckInKind | undefined>(startTab === 'checkin' ? linkKind : undefined);
  const onlyRef: React.MutableRefObject<TabKey[] | undefined> = React.useRef<TabKey[] | undefined>(undefined); // read by setTab, which is defined before the gate
  const setTab = (t: TabKey): void => { if (t !== 'checkin') { setCheckInFor(undefined); setCheckInKind(undefined); } if (tabOn(t, isDemo) && (!onlyRef.current || onlyRef.current.indexOf(t) >= 0)) { go(t); setMenu(false); setViaMore(false); if (t !== 'bookings') { setDeep(undefined); } } };
  const goFromMore = (t: TabKey): void => { setTab(t); setViaMore(true); };
  const [prefs, setPrefs] = React.useState<IFeedbackPrefs>(readPrefs);
  const setPref = (k: keyof IFeedbackPrefs, v: boolean): void => { const n: IFeedbackPrefs = { ...prefs, [k]: v }; setPrefs(n); writePrefs(n); if (v && k === 'sound') { chime('info'); } if (v && k === 'haptics') { buzz('success'); } };
  const [preKind, setPreKind] = React.useState<ReservationKind | undefined>();
  const [preDay, setPreDay] = React.useState<string | undefined>();
  const [preUnit, setPreUnit] = React.useState<string | undefined>();
  const [preStart, setPreStart] = React.useState<number | undefined>();
  const [calDay, setCalDay] = React.useState<string | undefined>();
  const [calKey, setCalKey] = React.useState<number>(0);
  const [bookKey, setBookKey] = React.useState<number>(0);
  const openBooking = (bookingId: string, action?: 'extend'): void => { setDeep({ bookingId, action }); go('bookings'); };
  const portal = useLoad<IPortalData | undefined>(async () => {
    if (!source) { return undefined; }
    const [facility, resources, tables] = await Promise.all([source.getFacility(), source.listResources(), source.listDiningTables()]);
    return { facility, resources, tables };
  }, [source]);
  const notices = useLoad<INotice[]>(() => (source && tabOn('notices') ? source.listNotices() : Promise.resolve<INotice[]>([])), [source]);
  // A notice staff publish (or withdraw) while the portal is open reaches the bell within a minute, or on returning to the tab.
  React.useEffect(() => {
    const again = (): void => notices.reload();
    const id: number = window.setInterval(again, 60000);
    window.addEventListener('focus', again);
    return () => { window.clearInterval(id); window.removeEventListener('focus', again); };
  }, [source]);
  const [readIds, markRead] = useReadIds(source);
  const [bell, setBell] = React.useState<boolean>(false);
  const bellRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const bellBtn: React.RefObject<HTMLButtonElement> = React.useRef<HTMLButtonElement>(null);
  // Phone: the panel is fixed, so place it from the bell's own box (8px below it, notch under its centre).
  const [bellBox, setBellBox] = React.useState<{ top: number; mid: number } | undefined>(undefined);
  React.useLayoutEffect(() => {
    const b: HTMLButtonElement | null = bellBtn.current;
    if (bell && b) { const rc: DOMRect = b.getBoundingClientRect(); setBellBox({ top: rc.bottom, mid: rc.left + rc.width / 2 }); }
  }, [bell, size]);
  // The dropdown stays mounted for its closing animation (0.24 s), then leaves the page; Escape closes it.
  const [bellMounted, setBellMounted] = React.useState<boolean>(false);
  React.useEffect(() => {
    if (bell) { setBellMounted(true); return undefined; }
    if (reduced) { setBellMounted(false); return undefined; }
    const t: number = window.setTimeout(() => setBellMounted(false), 240);
    return () => window.clearTimeout(t);
  }, [bell, reduced]);
  React.useEffect(() => {
    if (!bell) { return undefined; }
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setBell(false); } };
    // Page scroll closes the panel; scrolling inside the panel does not.
    const onScroll = (e: Event): void => { const m: HTMLElement | null = bellRef.current; if (!(m && e.target instanceof Node && m.contains(e.target))) { setBell(false); } };
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); };
  }, [bell]);
  const unreadList: INotice[] = (notices.data || []).filter(n => readIds.indexOf(n.id) < 0);
  // Bell: unread notices first, then an "Earlier" section of the most recent read ones; five notices at most.
  const bellUnread: INotice[] = unreadList.slice(0, 5);
  const bellEarlier: INotice[] = (notices.data || []).filter(n => readIds.indexOf(n.id) >= 0)
    .sort((a, b) => b.publishedUtc.localeCompare(a.publishedUtc)).slice(0, 5 - bellUnread.length);
  const bellNotice = (n: INotice, wasRead: boolean): React.ReactElement => (
    <li key={n.id} className={wasRead ? s.bellRead : undefined}><button type="button" role="menuitem" onClick={() => { if (!wasRead) { markRead([n.id]); } setBell(false); setTab('notices'); }}>
      <span className={s.bellCat}>Notice, {n.category}</span><strong>{n.title}</strong>
      {portal.data && <em>{new Intl.DateTimeFormat('en-US', { timeZone: displayTimeZone(portal.data.facility), month: 'short', day: 'numeric' }).format(new Date(n.publishedUtc))}</em>}
    </button></li>
  );
  const { alerts, markSeen, requests: myReqs, checkIns: myCheckIns } = useAlerts(source, portal.data ? displayTimeZone(portal.data.facility) : undefined, tabOn('bookings') && !isDemo);
  // P2-172: the reservation alerts that apply now, from the member's own reservations; the clock moves them in and out of their windows.
  const [clock, setClock] = React.useState<number>(() => Date.now());
  React.useEffect(() => { window.dispatchEvent(new CustomEvent(SECTION_SHOWN, { detail: tab })); }, [tab]);
  React.useEffect(() => { const id: number = window.setInterval(() => setClock(Date.now()), 30000); return () => window.clearInterval(id); }, []);
  const resAlerts: IReservationAlert[] = React.useMemo(() => {
    if (!portal.data || !myReqs) { return []; }
    const ok = (x: AlertAction): boolean => (x === 'view' || x === 'extend' ? tabOn('bookings') : x === 'storage' ? tabOn('storage') : tabOn('checkin') && !onlyRef.current);
    return reservationAlerts(myReqs, myCheckIns, portal.data.facility, displayTimeZone(portal.data.facility), clock)
      .map(a => ({ ...a, actions: a.actions.filter(x => ok(x.action)) }));
  }, [portal.data, myReqs, myCheckIns, clock]);
  const runAlert = (a: IReservationAlert, x: AlertAction): void => {
    setBell(false);
    if (x === 'view') { openBooking(a.requestId); }
    else if (x === 'extend') { openBooking(a.requestId, 'extend'); }
    else if (x === 'storage') { setTab('storage'); }
    else { setCheckInFor(a.requestId); setCheckInKind(x === 'checkout' ? 'Exit' : 'Entry'); setTab('checkin'); }
  };
  const unread: number = unreadList.length + alerts.length + resAlerts.length;
  const lastAlerts: React.MutableRefObject<number> = React.useRef<number>(-1);
  React.useEffect(() => {
    if (lastAlerts.current >= 0 && alerts.length > lastAlerts.current) {
      const a = alerts[0];
      chime(a.tone === 'bad' ? 'bad' : 'ok'); buzz(a.tone === 'bad' ? 'warn' : 'success');
      notify(`${CLIENT_NAME}: ${a.title}`, a.text);
    }
    lastAlerts.current = alerts.length;
  }, [alerts.length]);
  const pinned: INotice | undefined = unreadList[0];
  const email: string = isDemo ? DEMO_MEMBER_EMAIL : userEmail;
  // Someone signed in with no membership yet sees the join screen; after Stripe checkout (?joined=1 or #welcome) the welcome
  // timeline. A failed membership read never shows Join (fail towards the normal portal; the flows still refuse bookings).
  const [joined, setJoined] = React.useState<boolean>(() => { try { return !isDemo && (/[?&]joined=1(&|$)/.test(window.location.search) || window.location.hash === '#welcome'); } catch { return false; } });
  // No membership row: a newcomer (no earlier requests of their own) sees Join; a former member (requests on record) sees the
  // inactive screen (plan F2), because deactivation deletes the row and Join would invite them to sign up again.
  const gate = useLoad<'member' | 'join' | 'inactive'>(async () => {
    if (!source || isDemo || staffUpload || (await source.getMyMembership(email)) !== undefined) { return 'member'; }
    // Requests that cannot be read are not "no requests": never invite a former member to join and pay again.
    const past = await source.listMyRequests().catch(() => undefined);
    return past ? joinGate(false, past.length) : 'member';
  }, [source, email, isDemo, staffUpload]);
  // Payments are mocked for the pilot preview (STR-06): finishing the join screens lets a newcomer into the portal, remembered
  // per browser. ponytail: UI only, like the gate itself; the flows still refuse bookings until staff add the member (Members screen).
  const [mockIn, setMockIn] = React.useState<boolean>(() => { try { return mockJoined(window.localStorage, email, MOCK_PAYMENTS); } catch { return false; } });
  // Cached join state follows the member row: with a row, or in a real (not mocked) build, the browser flag is cleared.
  React.useEffect(() => { if (gate.data === 'member' || !MOCK_PAYMENTS) { try { mockJoined(window.localStorage, email, MOCK_PAYMENTS, gate.data === 'member'); } catch { /* storage blocked */ } setMockIn(false); } }, [gate.data, email]);
  // Sidebar rail (reference): the chevron folds the 246 px sidebar to a 72 px icon rail; remembered per browser.
  const [rail, setRail] = React.useState<boolean>(() => { try { return window.localStorage.getItem('avenue.rail') === '1'; } catch { return false; } });
  const toggleRail = (): void => { const n: boolean = !rail; setRail(n); try { window.localStorage.setItem('avenue.rail', n ? '1' : '0'); } catch { /* this visit only */ } };
  const mockPay = (): void => {
    try { window.localStorage.setItem(MOCK_JOIN_KEY, email); } catch { /* private mode: this visit only */ }
    setMockIn(true); setTab('home');
    toast('Welcome to Avenue. No payment was taken during the preview.');
  };
  const inactive: boolean = !joined && !mockIn && gate.data === 'inactive';
  const showJoin: boolean = joined || (gate.data === 'join' && !mockIn);
  // A former member keeps the normal shell, but only the screens the flows still accept (INACTIVE_TABS); Home shows the inactive screen. A newcomer has the join
  // screen and the policies: every other button would open nothing. UI only.
  const only: TabKey[] | undefined = showJoin ? JOIN_TABS : inactive ? INACTIVE_TABS : undefined;
  onlyRef.current = only;
  const allow = (t: string): boolean => !only || only.indexOf(t as TabKey) >= 0;
  const navOn = (t: TabKey): boolean => tabOn(t) && allow(t);
  const leaveWelcome = (): void => {
    setJoined(false);
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search.replace(/([?&])joined=1(&|$)/, '$1').replace(/[?&]$/, '')); } catch { /* address bar only */ }
    gate.reload();
    setTab('documents');
  };
  // Tablet bar (7 Dec 2026): it lights the open page itself; a page reached through More (Check-In/Check-Out, Events, My Team...) lights More, never a PARENT link.
  const here: TabKey = tab === 'join' ? 'home' : tab;
  // The sidebar lists Check in and Events as their own items, so it lights the screen itself, not its PARENT (1.17.15).
  const sideHere: TabKey = SIDE.some(g => g.items.some(i => i.key === tab)) ? tab : PARENT[tab] || tab;
  const linksRef: React.RefObject<HTMLElement> = React.useRef<HTMLElement>(null);
  const [ink, setInk] = React.useState<{ left: number; width: number } | undefined>();
  React.useLayoutEffect(() => {
    const nav: HTMLElement | null = linksRef.current;
    const on: HTMLElement | null = nav ? nav.querySelector('[aria-current="page"]') : null;
    setInk(on && nav ? { left: on.offsetLeft + 12, width: on.offsetWidth - 24 } : undefined);
    // Tablet (4 Dec audit): the links scroll sideways under faded edges; the current one is scrolled fully into view (24 px clear of the fade).
    if (on && nav && nav.scrollWidth > nav.clientWidth) {
      if (on.offsetLeft - 24 < nav.scrollLeft) { nav.scrollLeft = Math.max(0, on.offsetLeft - 24); } else if (on.offsetLeft + on.offsetWidth + 24 > nav.scrollLeft + nav.clientWidth) { nav.scrollLeft = on.offsetLeft + on.offsetWidth + 24 - nav.clientWidth; }
    }
  }, [here, size, portal.data]);
  // Sidebar: one white marker slides to the open page (developer, 7 Dec 2026); measured, because the two groups have labels between them.
  const sideNav: React.RefObject<HTMLElement> = React.useRef<HTMLElement>(null);
  const [mark, setMark] = React.useState<{ top: number; h: number } | undefined>();
  React.useLayoutEffect(() => {
    const on: HTMLElement | null = sideNav.current ? sideNav.current.querySelector('[aria-current="page"]') : null;
    const set = (): void => setMark(on ? { top: on.offsetTop, h: on.offsetHeight } : undefined);
    set();
    window.addEventListener('resize', set); // a shorter window tightens the rows
    return () => window.removeEventListener('resize', set);
  }, [sideHere, size, rail, portal.data, inactive]);
  // Tablet: pages not in the bar (Check in, Billing, Documents, Messages...) are one tap away under More, the same sheet as the phone's; it lights while one is open.
  const midMoreOn: boolean = here === 'notices' || !PRIMARY.some(p => p.key === here);
  // The bar slims down once the page scrolls (SharePoint scrolls an inner element, not the window).
  const [compact, setCompact] = React.useState<boolean>(false);
  // Scroll edge (developer, 7 Dec 2026): the page fades out under the floating controls once content has scrolled under them;
  // on Home only after the photo has gone by (nothing fades over the photo).
  const [edge, setEdge] = React.useState<boolean>(false);
  // Desktop floating circles (developer, 9 Dec 2026: they covered the later panel's View): they slide away while the page scrolls down
  // and come back on any scroll up, near the top, or when focused; the panel they open keeps them shown.
  const [toolsAway, setToolsAway] = React.useState<boolean>(false);
  React.useEffect(() => {
    let el: HTMLElement | null = rootRef.current ? rootRef.current.parentElement : null;
    // Match on overflow only: at mount the page may not be taller than the scroller yet, and a height test would fall back to window and never fire.
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) { el = el.parentElement; }
    const target: HTMLElement | Window = el || window;
    // Hysteresis (on above 32 px, off below 8 px), rAF-throttled, state set only when the boolean flips: no flicker around the threshold.
    let on: boolean = false; let edgeOn: boolean = false; let queued: boolean = false; let lastY: number = 0; let away: boolean = false;
    const write = (): void => {
      queued = false;
      const y: number = el ? el.scrollTop : window.scrollY;
      const dy: number = y - lastY;
      const nextAway: boolean = y < 120 ? false : dy > 4 ? true : dy < -4 ? false : away; // 4 px dead band: no flicker on a resting trackpad
      if (Math.abs(dy) > 4 || y < 120) { lastY = y; }
      if (nextAway !== away) { away = nextAway; setToolsAway(nextAway); }
      const next: boolean = on ? y > 8 : y > 32;
      if (next !== on) { on = next; setCompact(next); }
      const hero: HTMLElement | null = rootRef.current ? rootRef.current.querySelector(`.${r.hero}`) : null;
      const e: boolean = y > (hero && hero.offsetParent ? hero.offsetHeight - 72 : 8);
      if (e !== edgeOn) { edgeOn = e; setEdge(e); }
    };
    const read = (): void => { if (!queued) { queued = true; window.requestAnimationFrame(write); } };
    target.addEventListener('scroll', read, { passive: true } as AddEventListenerOptions);
    write();
    return () => target.removeEventListener('scroll', read);
  }, [portal.data, showJoin]);
  const wide: boolean = size === 'wide' && !!source && !!portal.data && !showJoin;
  // Sidebar height = the visible height of the real scroll container (SharePoint scrolls an inner element under its own header),
  // not a blind 100vh. The sidebar is sticky inside that scroller; --av-vh follows it through a ResizeObserver.
  React.useEffect(() => {
    const root: HTMLDivElement | null = rootRef.current;
    if (!root) { return undefined; }
    let el: HTMLElement | null = root.parentElement;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) { el = el.parentElement; }
    // --av-top = how far below the top of the window the portal starts (SharePoint chrome above it). The page column fills the
    // window minus that, so on a short page the footer sits at the bottom instead of hanging mid-screen.
    // Shell measurements (SharePoint scrolls an inner element that can be shorter than the window, so 100vh is the wrong number):
    // --av-vh     = the scroller's visible height: the portal's minimum height, and the sticky sidebar's height when wide;
    // --av-fill   = wide layout: the height the main column must reach so a short page ends at the bottom of the visible area;
    // --av-tabpad = phone: how much of the visible area the fixed tab bar covers. The portal keeps that much clear under the
    //               footer, so the footer ends exactly at the tab bar (the bar can hang below the scroller, over SharePoint's own strip).
    const set = (): void => {
      const vis: number = el ? el.clientHeight : window.innerHeight;
      root.style.setProperty('--av-vh', `${Math.max(420, Math.round(vis))}px`);
      const rr: DOMRect = root.getBoundingClientRect();
      const er: DOMRect | undefined = el ? el.getBoundingClientRect() : undefined;
      const top: number = el && er ? rr.top - er.top + el.scrollTop : rr.top + window.scrollY;
      let below: number = 0;
      for (let a: HTMLElement | null = root.parentElement; a && el && a !== el.parentElement; a = a.parentElement) {
        const cs: CSSStyleDeclaration = getComputedStyle(a);
        below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (a === el ? 0 : parseFloat(cs.marginBottom) || 0);
      }
      root.style.setProperty('--av-fill', `${Math.max(0, Math.floor(vis - top - below))}px`);
      // Fixed bars over the bottom of the page: the phone tab bar, and any floating bar marked data-floatbar (Book's Review bar,
      // phone and mid). The portal keeps clear under its footer exactly what they cover, so the footer is never under a bar.
      const bars: { top: number; gap?: number }[] = [];
      for (let k = 0; k < root.children.length; k++) { const c: Element = root.children[k]; if (c.tagName === 'NAV' && getComputedStyle(c).position === 'fixed') { const b: DOMRect = c.getBoundingClientRect(); if (b.height > 0) { bars.push({ top: b.top }); } } }
      root.querySelectorAll('[data-floatbar]').forEach(c => { const b: DOMRect = c.getBoundingClientRect(); if (b.height > 0 && c.getAttribute('data-empty') !== '1' && getComputedStyle(c).position === 'fixed') { bars.push({ top: b.top, gap: 16 }); } });
      const visBottom: number = er ? Math.min(er.bottom, window.innerHeight) : window.innerHeight;
      const covered: number = coveredBelow(visBottom, bars);
      if (covered > 0) { root.style.setProperty('--av-tabpad', `${covered}px`); } else { root.style.removeProperty('--av-tabpad'); }
      // 8 Dec 2026: anything scrolled into view (focus, anchors) stops above the bars, not under them.
      if (el) { el.style.scrollPaddingBottom = covered > 0 ? `${covered}px` : ''; }
    };
    set();
    const ro: ResizeObserver | undefined = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : undefined;
    if (ro && el) { ro.observe(el); }
    // 8 Dec 2026 (developer, phone Make a Reservation): the Reservation Summary bar slides in after the first choice. Measure again when
    // a floating bar appears, goes or changes (after its 240ms slide), so the reserved space always matches what the bars cover.
    let later: number | undefined;
    const again = (): void => { if (later !== undefined) { window.clearTimeout(later); } later = window.setTimeout(set, 280); };
    const mo: MutationObserver | undefined = typeof MutationObserver !== 'undefined' ? new MutationObserver(again) : undefined;
    if (mo) { mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-empty', 'data-floatbar'] }); }
    window.addEventListener('resize', set);
    return () => { window.removeEventListener('resize', set); if (ro) { ro.disconnect(); } if (mo) { mo.disconnect(); } if (later !== undefined) { window.clearTimeout(later); } };
  }, [wide, size, portal.data, showJoin, tab]);
  // The nav list opens at its top; it only scrolls to the active item when that item is out of view (short windows).
  React.useEffect(() => {
    const root: HTMLDivElement | null = rootRef.current;
    const list: HTMLElement | null = root ? root.querySelector('nav[aria-label="Avenue menu"]') : null;
    const on: HTMLElement | null = list ? list.querySelector('[aria-current="page"]') : null;
    if (!list || !on) { return; }
    const top: number = on.offsetTop - list.offsetTop;
    if (top < list.scrollTop) { list.scrollTop = Math.max(0, top - 8); } else if (top + on.offsetHeight > list.scrollTop + list.clientHeight) { list.scrollTop = top + on.offsetHeight - list.clientHeight + 8; }
  }, [here, wide, rail]);
  useFullBleed(rootRef, size === 'phone');
  // Button press ripple from the touch point: one delegated, passive pointerdown listener; a short-lived span animated with transform/opacity only.
  React.useEffect(() => {
    const root: HTMLDivElement | null = rootRef.current;
    if (!root || reduced) { return undefined; }
    const on = (e: PointerEvent): void => {
      const b: HTMLElement | null = (e.target as HTMLElement).closest ? (e.target as HTMLElement).closest('button') : null;
      if (!b || !root.contains(b) || (b as HTMLButtonElement).disabled) { return; }
      const r: DOMRect = b.getBoundingClientRect();
      const host: HTMLSpanElement = document.createElement('span'); host.className = s.ripple;
      const dot: HTMLElement = document.createElement('i');
      const d: number = Math.max(r.width, r.height) * 2;
      dot.style.cssText = `left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px;width:${d}px;height:${d}px`;
      host.appendChild(dot); b.appendChild(host);
      window.setTimeout(() => host.remove(), 500);
    };
    root.addEventListener('pointerdown', on, { passive: true });
    return () => root.removeEventListener('pointerdown', on);
  }, [reduced]);
  useScrollFx(rootRef, size !== 'wide', `${tab}-${fresh}-${!!portal.data}-${visited.length}`);
  const phoneKeys: TabKey[] = PHONE.filter(k => navOn(k));
  const phoneHere: TabKey | undefined = viaMore ? undefined : tab === 'join' ? 'home' : tab; // More destinations (checkin, events, team...) are not in PHONE, so index -1 lights More
  const phoneIndex: number = phoneHere === undefined ? -1 : phoneKeys.indexOf(phoneHere);
  // Option A motion (developer, 9 Dec 2026, after potadot.com.my): scroll reveals, heading words, photo clip, hero parallax (siteMotion.tsx).
  useSiteMotion(rootRef, reduced, size !== 'phone', `${tab}-${fresh}-${!!portal.data}`);
  // A new section starts at its top, not at the scroll position of the last one.
  const firstTab: React.MutableRefObject<boolean> = React.useRef<boolean>(true);
  React.useEffect(() => {
    if (firstTab.current) { firstTab.current = false; return; }
    const top = (): void => { if (rootRef.current) { scrollMainTo(rootRef.current, false, 0); } };
    top();
    // SharePoint's own scroll handler answers a jump to the top by moving 36px down again (its command bar), which cut the page title: once more after it.
    const t: number = window.setTimeout(top, 60);
    return () => window.clearTimeout(t);
  }, [tab]);

  const renderTab = (t: TabKey): React.ReactElement | null => {
    if (!source || !portal.data) { return null; }
    const d: IPortalData = portal.data;
    const sent = (): void => { setFresh(n => n + 1); setTab('bookings'); };
    switch (t) {
      case 'home': if (inactive) { return <InactiveView facilityTitle={d.facility.title} on={navOn} onNavigate={setTab} />; } return <HomeView source={source} data={d} userEmail={email} userName={userDisplayName} isDemo={isDemo} checkIns={myCheckIns} onNavigate={setTab} onOpenBooking={openBooking} onBook={(k, day) => { setPreKind(k); setPreDay(day); setPreStart(undefined); setPreUnit(undefined); setBookKey(n => n + 1); setTab('book'); }} onOpenCalendar={day => { setCalDay(day); setCalKey(n => n + 1); setTab('calendar'); }} />;
      case 'book': return <BookFlow key={bookKey} active={tab === 'book'} preselectKind={preKind} preselectDay={preDay} preselectStart={preStart} preselectUnit={preUnit} source={source} facility={d.facility} resources={d.resources} tables={d.tables} userEmail={email} onSent={sent} onNavigate={setTab} />;
      case 'calendar': return <CalendarView key={calKey} source={source} facility={d.facility} resources={d.resources} initialDay={calDay} onBook={navOn('book') ? (day: string, startMin?: number) => { setPreKind(undefined); setPreDay(day); setPreStart(startMin); setPreUnit(undefined); setBookKey(n => n + 1); setTab('book'); } : undefined} />;
      case 'bookings': return <MyBookings source={source} facility={d.facility} resources={d.resources} readOnly={inactive} onBook={() => setTab('book')} checkIns={myCheckIns} onCheckIn={inactive ? undefined : (id?: string, k?: CheckInKind) => { setCheckInFor(id); setCheckInKind(k); setTab('checkin'); }} deepLink={deep} />;
      case 'notices': return <NoticesView source={source} facility={d.facility} notices={notices.data} reservationAlerts={resAlerts} onAlertAction={runAlert} />;
      default: {
        const h = PAGE_HEAD[t];
        return (
        <>
          {h && (
            <PageHead
              eyebrow={d.facility.title}
              title={h.title}
              lede={h.lede}
            />
          )}
        <div className={s.container}>
          <div className={`${s.legacy} ${s.pgBody}`}>
            {t === 'checkin' && <CheckInWithSession key={`${checkInFor || 'any'}-${teamVer}`} source={source} facility={d.facility} userEmail={email} userName={userDisplayName} rosterOn={tabOn('team', isDemo)} resources={d.resources} initialBookingId={checkInFor} initialKind={checkInKind} onExtend={(id) => openBooking(id, 'extend')} />}
            {t === 'documents' && <DocumentsView source={source} timeZone={displayTimeZone(d.facility)} staffUpload={staffUpload} userEmail={email} />}
            {t === 'billing' && <BillingView isDemo={isDemo} source={source} userEmail={email} timeZone={d.facility.timeZone} mockPayments={MOCK_PAYMENTS} stripeBillingOn={d.facility.stripeBillingOn === true} discountCouponOn={d.facility.discountCouponOn === true} />}
            {t === 'membership' && <MembershipView source={source} userEmail={email} onNavigate={setTab} />}
            {t === 'support' && <SupportView source={source} facilityId={d.facility.facilityId} timeZone={displayTimeZone(d.facility)} />}
            {t === 'events' && <EventsView source={source} facilityId={d.facility.facilityId} timeZone={displayTimeZone(d.facility)} />}
            {t === 'storage' && <StorageView source={source} facilityId={d.facility.facilityId} timeZone={displayTimeZone(d.facility)} />}
            {t === 'team' && <TeamView source={source} onChanged={() => setTeamVer(n => n + 1)} />}
            {t === 'join' && isDemo && <JoinView source={source} today={localDay(new Date(), d.facility.timeZone)} onMockPay={MOCK_PAYMENTS ? () => setTab('home') : undefined} />}
            {t === 'policies' && <PoliciesView source={source} facility={d.facility} onNavigate={setTab} on={navOn} />}
          </div>
        </div>
        </>
        );
      }
    }
  };
  const announceEl: React.ReactNode = pinned && navOn('notices') && portal.data ? (
            <div className={`${s.announce} ${pinned.category === 'Urgent' ? s.announceUrgent : ''}`}>
              <span>{pinned.category === 'Urgent' ? 'Urgent' : 'New'}: <strong>{pinned.title}</strong></span>
              <button type="button" className={s.linkBtnOnDark} onClick={() => { markRead([pinned.id]); setTab('notices'); }}>Read</button>
              <button type="button" className={s.dismissOnDark} aria-label="Dismiss this notice" onClick={() => markRead([pinned.id])}>✕</button>
            </div>
  ) : null;
  return (
    <SizeContext.Provider value={size}>
      <div className={`${styles.avenuePortal} ${s.site} ${r.refVars} ${wide ? `${r['app-shell']} ${rail ? r['sidebar-collapsed'] : ''}` : ''}`} ref={rootRef} data-layout={layout} data-size={size} data-hero={tab === 'home' && !compact && !showJoin ? 'top' : undefined} data-rail={rail ? 'on' : 'off'} data-screen={xxl === 'wide' ? 'xxl' : undefined} data-motion={reduced ? 'reduce' : 'full'} data-immersive={full ? 'on' : 'off'} data-compact={compact ? 'on' : 'off'} data-edge={edge ? 'on' : 'off'} data-tools={wide && toolsAway && !bell && !menu ? 'away' : undefined}>
        {wide && (
          <aside className={r.sidebar} aria-label="Avenue navigation">
            <div className={r.brand}>
              {/* 1.17.27 (developer, 4 Dec): the Flavors logo is the top of the sidebar; the Avenue logo is only in the footer. The rail keeps the one-letter mark. */}
              <button type="button" className={r['brand-home']} onClick={() => setTab('home')} aria-label={`${portal.data ? portal.data.facility.title : 'Flavors Culinary Hub'}, home`} data-testid="sidebar-logo">
                {rail
                  ? <FacilityLogo place="rail" variant="mark" decorative title={portal.data ? portal.data.facility.title : 'Flavors Culinary Hub'} />
                  : <FacilityLogo place="side" decorative title={portal.data ? portal.data.facility.title : 'Flavors Culinary Hub'} />}
              </button>
              <button type="button" className={r['collapse-btn']} aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!rail} onClick={toggleRail}><RefIcon name="chevron-left" size={16} /></button>
            </div>
            <nav ref={sideNav} className={r['nav-groups']} aria-label="Avenue menu">
              {mark && <span className={r['nav-marker']} aria-hidden="true" style={{ height: mark.h, transform: `translateY(${mark.top}px)` }} />}
              {SIDE.map(g => {
                const its = g.items.filter(i => navOn(i.key));
                return its.length === 0 ? null : (
                  <div key={g.label} className={r['nav-group']}>
                    <div className={r['nav-label']}>{g.label}</div>
                    {its.map(i => {
                      const badge: number = i.key === 'notices' ? unreadList.length : i.key === 'bookings' ? alerts.length : 0;
                      return (
                        <button key={i.key} type="button" title={i.label} className={`${r['nav-item']} ${sideHere === i.key ? r.selected : ''}`} aria-current={sideHere === i.key ? 'page' : undefined} onClick={() => setTab(i.key)}>
                          <RefIcon name={SIDE_ICON[i.key] || 'circle-question-mark'} /><span>{i.label}</span>{badge > 0 && <span className={r['nav-count']} aria-label={i.key === 'bookings' ? `${badge} new ${badge === 1 ? 'update' : 'updates'}` : `${badge} unread`}>{badge > 9 ? '9+' : badge}</span>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
            <div className={r['sidebar-bottom']}>
              {navOn('support') && (
                <div className={r['help-card']}>
                  <div className={r['help-icon']}><RefIcon name="circle-question-mark" size={17} /></div>
                  <b>Request Assistance</b>
                  <button type="button" onClick={() => setTab('support')}>{MESSAGE_FLAVORS} <RefIcon name="arrow-up-right" size={13} /></button>
                </div>
              )}
              <button type="button" className={r.profile} title={userDisplayName} aria-haspopup="dialog" aria-expanded={menu} onClick={() => { setMenu(!menu); setBell(false); }}>
                <div className={r['profile-avatar']}>{initials(userDisplayName)}</div>
                <div className={r['profile-copy']}><b>{userDisplayName}</b><small>Member</small></div>
                <RefIcon name="ellipsis" size={17} />
              </button>
            </div>
          </aside>
        )}
        <div className={wide ? r['main-area'] : s.col} data-col>
        <div className={s.edge} aria-hidden="true" />
        {isDemo && <div className={s.demoBar}><MessageBar messageBarType={MessageBarType.warning}>Demo data: invented sample records. Nothing you do here is saved.</MessageBar></div>}
        {wide && announceEl}
        <header className={wide ? `${r.topbar} ${s.deskTools}` : s.topbar}>
          {!wide && announceEl}
          <div className={s.bar} data-wide={wide ? '1' : undefined}>
            {!wide && <button type="button" className={s.brand} onClick={() => setTab('home')} aria-label={`${portal.data ? portal.data.facility.title : 'Flavors Culinary Hub'}, home`}>
              {/* The location's logo is the top bar on tablet and the glass capsule on phone (1.17.27: no Avenue logo here). Always the coloured logo (7 Dec 2026). */}
              <FacilityLogo place="bar" decorative title={portal.data ? portal.data.facility.title : 'Flavors Culinary Hub'} /></button>}
            {wide
              ? <span aria-hidden="true" />
              : <p className={s.crumb} aria-label="You are here"><span>{portal.data ? portal.data.facility.title : 'Flavors Culinary Hub | Hyattsville'}</span><i aria-hidden="true">›</i><strong>{CRUMB[tab] || 'Avenue'}</strong></p>}
            {!wide && <nav className={s.links} aria-label="Avenue sections" ref={linksRef}>
              {ink && <span className={s.navInk} style={{ transform: `translateX(${ink.left}px)`, width: ink.width }} aria-hidden="true" />}
              {PRIMARY.filter(t => navOn(t.key) && t.key !== 'notices').map(t => ( // 7 Dec 2026: Notices leaves the tablet bar (the bell opens it; More lists it)
                <button key={t.key} type="button" className={`${s.link} ${here === t.key ? s.linkOn : ''}`} aria-current={here === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
                  {t.label}{((t.key === 'notices' && unreadList.length > 0) || (t.key === 'bookings' && alerts.length > 0)) && <i className={s.navDot} aria-label={`${unread} unread`} />}
                </button>
              ))}
            </nav>}
            {size === 'mid' && !wide && <button type="button" className={s.linkMore} data-testid="mid-more" aria-haspopup="dialog" aria-expanded={more} aria-current={midMoreOn ? 'page' : undefined} onClick={() => { setMore(!more); setMenu(false); setBell(false); }}>More</button>}
            <div className={wide ? r['top-actions'] : s.actions}>
            {(navOn('notices') || navOn('bookings')) && portal.data && (
              <div className={`${s.bellWrap} ${wide ? r['notification-wrap'] : ''}`}>
                <button type="button" ref={bellBtn} className={wide ? r['icon-button'] : s.bell} aria-label={`Notifications, ${unread} unread`} aria-haspopup="menu" aria-expanded={bell} onClick={() => { setBell(!bell); setMenu(false); }}>
                  <RefIcon name="bell" size={wide ? 17 : 20} />
                  {wide ? (unread > 0 && <i className={r['notification-dot']} />) : (unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>)}
                </button>
                {(bell || bellMounted) && (
                  <>
                    <div className={s.bellBackdrop} data-state={bell ? 'open' : 'closing'} onClick={() => setBell(false)} />
                    <span className={s.bellNotch} data-state={bell ? 'open' : 'closing'} aria-hidden="true" style={size === 'phone' && bellBox ? { position: 'fixed', top: bellBox.top + 3, left: bellBox.mid - 5, right: 'auto' } : undefined} />
                    <div ref={bellRef} className={s.bellMenu} data-state={bell ? 'open' : 'closing'} style={size === 'phone' && bellBox ? { top: bellBox.top + 8 } : undefined} role="menu" aria-label="Notifications" aria-hidden={!bell}>
                      <div className={s.bellHead}><strong>Notifications</strong>{unread > 0 && <button type="button" className={s.linkBtn} onClick={() => { markRead(unreadList.map(n => n.id)); markSeen(alerts.map(a => a.key)); }}>Mark All as Read</button>}</div>
                      {unread === 0 && <p className={s.bellEmpty}><span aria-hidden="true">✓</span>No new notifications.</p>}
                      {(unread > 0 || bellEarlier.length > 0) && (
                        <ul>
                          {resAlerts.map(a => (
                            <li key={a.key}><button type="button" role="menuitem" onClick={() => { if (a.actions[0]) { runAlert(a, a.actions[0].action); } else { setBell(false); setTab('notices'); } }}>
                              <span className={`${s.bellCat} ${s.bellBad}`}>! Reservation Alert</span><strong>{a.title}</strong><em>{a.paragraphs[0]}</em>
                            </button></li>
                          ))}
                          {alerts.slice(0, 6).map(a => (
                            <li key={a.key}><button type="button" role="menuitem" onClick={() => { markSeen([a.key]); setBell(false); if (a.requestId) { openBooking(a.requestId); } else { setTab(a.target); } }}>
                              <span className={`${s.bellCat} ${a.tone === 'ok' ? s.bellOk : a.tone === 'bad' ? s.bellBad : ''}`}>{a.tone === 'ok' ? '✓ Reservation' : a.tone === 'bad' ? '! Attention' : 'Update'}</span><strong>{a.title}</strong><em>{a.text}</em>
                            </button></li>
                          ))}
                          {bellUnread.map(n => bellNotice(n, false))}
                          {bellEarlier.length > 0 && <li className={s.bellSection} role="presentation">Earlier</li>}
                          {bellEarlier.map(n => bellNotice(n, true))}
                        </ul>
                      )}
                      <button type="button" className={s.bellAll} onClick={() => { setBell(false); setTab('notices'); }}>See All Notices</button>
                    </div>
                  </>
                )}
              </div>
            )}
            {wide
              ? <button type="button" className={r['top-avatar']} aria-label={`${userDisplayName}, account menu`} aria-haspopup="dialog" aria-expanded={menu} onClick={() => { setMenu(!menu); setBell(false); }}>{initials(userDisplayName)}</button>
              : <div className={s.userWrap}>
                <button type="button" className={`${s.userChip} ${menu ? s.userChipOn : ''}`} aria-label={`${userDisplayName}, profile`} aria-haspopup="dialog" aria-expanded={menu} onClick={() => { setMenu(!menu); setMore(false); setBell(false); }}>
                  <span className={s.avatar} aria-hidden="true">{initials(userDisplayName)}</span><span className={s.userName}>{userDisplayName}</span>
                </button>
              </div>}
            </div>
          </div>
        </header>

        {!source && <div className={s.container}><MessageBar>This page is not set up yet. Edit the web part and enter the facility ID.</MessageBar></div>}
        {source && portal.error && <div className={s.container}><MessageBar messageBarType={MessageBarType.error}>Avenue could not load the facility. {portal.error}</MessageBar><button type="button" className={s.btn} style={{ marginTop: 16 }} onClick={portal.reload}>Try Again</button></div>}
        {source && !portal.error && !portal.data && <div className={s.splash} role="status" aria-label="Loading Avenue"><img src={brandLogoOnDark} alt="Avenue" /><i aria-hidden="true" /></div>}

        {source && portal.data && showJoin && (
          <main className={`${s.main} ${r.content}`}>
            <div className={s.container} hidden={tab === 'policies'}>
              {joined
                ? <WelcomeView source={source} userEmail={email} onContinue={leaveWelcome} />
                : <JoinView source={source} today={localDay(new Date(), portal.data.facility.timeZone)} onMockPay={MOCK_PAYMENTS ? mockPay : undefined} paymentsRequired={portal.data.facility.paymentsRequired === true} discountCouponOn={portal.data.facility.discountCouponOn === true} onJoined={leaveWelcome} onStaleSwitch={portal.reload} />}
            </div>
            {tab === 'policies' && <div className={s.page}>{renderTab('policies')}</div>}
          </main>
        )}
        {source && portal.data && !showJoin && (
          <main className={`${s.main} ${r.content}`} data-dir={dir}>
            {visited.map(k => (
              <div key={k === 'home' || k === 'bookings' || k === 'calendar' ? `${k}-${fresh}` : k} hidden={k !== tab} className={k === tab ? `${s.page} ${anim(reduced, s.pageEnter)}` : s.page} data-section={k}>
                {renderTab(k)}
              </div>
            ))}
          </main>
        )}

        {source && portal.data && (
          <SiteFooter title={portal.data.facility.title} timeZone={portal.data.facility.timeZone} isDemo={isDemo} allow={allow} onGo={(k, anchor) => { setTab(k); if (anchor) { window.setTimeout(() => { const el: HTMLElement | null = document.getElementById(anchor); if (el) { scrollMainTo(el, false); } }, 150); } }} />
        )}
        </div>

        <ProfileDrawer only={only} discountCouponOn={portal.data ? portal.data.facility.discountCouponOn === true : false} open={menu} onClose={() => setMenu(false)} source={source} isDemo={isDemo} userName={userDisplayName} userEmail={email} timeZone={portal.data ? portal.data.facility.timeZone : undefined} prefs={prefs} setPref={setPref} full={full} setFull={setFull} onNavigate={setTab} profileOnly={size === 'phone'} />
        <MoreSheet only={only} open={more} onClose={() => setMore(false)} onNavigate={goFromMore} isDemo={isDemo} badges={{ notices: unreadList.length, bookings: alerts.length }} />
        <Toaster />
        <Celebration />
        <nav className={s.tabCap} aria-label="Avenue sections (phone)">
          {phoneKeys.map(k => { const t = PRIMARY.filter(x => x.key === k)[0]; return (
            <button key={t.key} type="button" className={`${s.capTab} ${phoneHere === t.key && !more ? s.capOn : ''}`} aria-current={phoneHere === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
              <Icon d={TAB_ICON[t.key] || t.icon} /><span>{t.label}</span>{t.key === 'bookings' && alerts.length > 0 && <i className={s.navDot} aria-hidden="true" />}
            </button>
          ); })}
          <button type="button" className={`${s.capTab} ${phoneIndex < 0 || more ? s.capOn : ''}`} aria-haspopup="dialog" aria-expanded={more} onClick={() => { setMore(!more); setMenu(false); setBell(false); }}>
            <Icon d={TAB_ICON.more} /><span>More</span>{unreadList.length > 0 && <i className={s.navDot} aria-hidden="true" />}
          </button>
        </nav>
      </div>
    </SizeContext.Provider>
  );
}
