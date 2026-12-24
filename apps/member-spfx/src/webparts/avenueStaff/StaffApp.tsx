import * as React from 'react';
import styles from './Staff.module.scss';
import { type IAsk, type IStaff, OWNERS, StaffContext, href, useFacility, useList, useNow, useRoute } from './context';
import { SCHEMA } from '../../staff/schema.generated';
import type { StaffStore } from '../../staff/store';
import type { Capability } from '../../staff/types';
import type { Tone } from '../../staff/rules';
import { stageOf } from '../../staff/actions';
import { CLIENT_LOGO_SVG } from '../avenuePortal/assets/clientLogo.generated';
import { Avatar, Btn, Go, Icon, Page, Panel, Text, cx, useThumb } from './ui';
import { Dashboard } from './Dashboard';
import { Reservations } from './Reservations';
import { CalendarPage } from './CalendarPage';
import { CheckIns } from './CheckIns';
import { Members } from './Members';
import { Onboarding } from './Onboarding';
import { Compliance } from './Compliance';
import { Payments } from './Payments';
import { Messages } from './Messages';
import { Notices } from './Notices';
import { Events, Storage } from './Cases';
import { Sensors } from './Sensors';
import { Setup } from './Setup';

interface IPageDef { id: string; label: string; icon: string; el: React.ComponentType; short?: string }
const NAV: { group: string; pages: IPageDef[] }[] = [
  { group: 'Daily Work', pages: [{ id: '', label: 'Dashboard', short: 'Home', icon: 'dash', el: Dashboard }, { id: 'reservations', label: 'Reservations', icon: 'res', el: Reservations }, { id: 'calendar', label: 'Calendar', icon: 'cal', el: CalendarPage }, { id: 'checkins', label: 'Check-Ins', icon: 'chk', el: CheckIns }] },
  { group: 'Members', pages: [{ id: 'members', label: 'Members', icon: 'mem', el: Members }, { id: 'onboarding', label: 'Onboarding', icon: 'add', el: Onboarding }, { id: 'compliance', label: 'Compliance', icon: 'doc', el: Compliance }, { id: 'payments', label: 'Payments', icon: 'pay', el: Payments }, { id: 'messages', label: 'Messages', icon: 'msg', el: Messages }] },
  { group: 'Facility', pages: [{ id: 'notices', label: 'Notices', icon: 'bell', el: Notices }, { id: 'events', label: 'Events', icon: 'evt', el: Events }, { id: 'storage', label: 'Storage', icon: 'sto', el: Storage }, { id: 'sensors', label: 'Sensors', icon: 'temp', el: Sensors }, { id: 'setup', label: 'Setup', icon: 'set', el: Setup }] }
];
const ALL: IPageDef[] = NAV.reduce<IPageDef[]>((a, g) => a.concat(g.pages), []);

const Logo = (): JSX.Element => <span className={styles.logo} role="img" aria-label="Flavors Culinary Hub | Hyattsville" dangerouslySetInnerHTML={{ __html: CLIENT_LOGO_SVG }} />;

/** How many things wait on each page, shown beside its name. */
function useWaiting(): Record<string, number> {
  const bookings = useList('AvenueBookings').rows; const apps = useList('AvenueApplicants').rows; const cases = useList('AvenueSupportCases').rows;
  const ev = useList('AvenueEventCases').rows; const st = useList('AvenueStorageCases').rows;
  return {
    reservations: bookings.filter(b => b.Status === 'Pending' || (b.Status === 'Approved' && (!!b.CancelRequestedAt || b.ExtensionDecision === 'Pending'))).length,
    onboarding: apps.filter(a => ['Paid', 'InviteNeeded', 'Onboarding'].indexOf(stageOf(a)) >= 0).length, messages: cases.filter(c => c.Status === 'Open').length,
    events: ev.filter(c => c.Status === 'Requested').length, storage: st.filter(c => c.Status === 'Requested').length
  };
}
function Side({ on }: { on: string }): JSX.Element {
  const n: Record<string, number> = useWaiting(); const { me } = React.useContext(StaffContext); const box = useThumb<HTMLElement>();
  return <aside className={styles.side}><Go to={[]} aria-label="Dashboard" className={styles.home1}><Logo /></Go><nav aria-label="Main" ref={box}><i className={styles.thumb} aria-hidden="true" />{NAV.map(g => <React.Fragment key={g.group}><p>{g.group}</p>{g.pages.map(p =>
    <a key={p.id} href={href(...(p.id ? [p.id] : []))} data-interception="off" data-on={p.id === on} title={p.label} className={cx(styles.nv, p.id === on && styles.on)} aria-current={p.id === on ? 'page' : undefined} aria-label={n[p.id] ? `${p.label}, ${n[p.id]} waiting` : p.label}><Icon n={p.icon} /><span>{p.label}</span>{!!n[p.id] && <b>{n[p.id]}</b>}</a>)}</React.Fragment>)}</nav>
    <div className={styles.meRow}><Avatar name={me.name || me.email} /><span className={styles.tx}><b>{me.name || me.email}</b><span>Staff Portal</span></span></div></aside>;
}
/** Phone: every page that is not in the tab bar. */
function More(): JSX.Element {
  const n: Record<string, number> = useWaiting();
  return <Page title="More">{NAV.slice(1).map(g => <Panel key={g.group} title={g.group}><ul className={styles.also}>{g.pages.map(p => <li key={p.id}><Go to={[p.id]}><Icon n={p.icon} /><span>{p.label}</span>{!!n[p.id] && <b className={styles.warn}>{n[p.id]}</b>}<Icon n="r" /></Go></li>)}</ul></Panel>)}</Page>;
}
const TABS: string[] = ['', 'reservations', 'calendar', 'checkins'];
const TabBar = ({ on }: { on: string }): JSX.Element => <nav className={styles.tabbar} aria-label="Main">{TABS.map(id => ALL.filter(p => p.id === id)[0]).concat({ id: 'more', label: 'More', icon: 'more', el: More }).map(p => {
  const here: boolean = p.id === on || (p.id === 'more' && TABS.indexOf(on) < 0);
  return <Go key={p.id} to={p.id ? [p.id] : []} className={cx(here && styles.on)} aria-current={here ? 'page' : undefined}><Icon n={p.icon} />{p.short || p.label}</Go>;
})}</nav>;

function Ask({ q, done }: { q: IAsk; done(v: string | undefined): void }): JSX.Element {
  const [note, setNote] = React.useState<string>(q.initial || ''); const [typed, setTyped] = React.useState<string>('');
  const box: React.MutableRefObject<HTMLFormElement | null> = React.useRef<HTMLFormElement | null>(null);
  React.useEffect(() => {
    const was: Element | null = document.activeElement;
    (box.current?.querySelector('textarea, input, button') as HTMLElement | null)?.focus();
    return () => { if (was && (was as HTMLElement).focus && document.contains(was)) { (was as HTMLElement).focus(); } };
  }, []);
  const missing: string = q.note && q.required && !note.trim() ? `Fill in “${q.note}” first.` : q.type && typed.trim().toLowerCase() !== q.type.toLowerCase() ? `Type ${q.type} first.` : '';
  const keys = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') { e.stopPropagation(); done(undefined); }
    if (e.key === 'Tab' && box.current) {
      const f: NodeListOf<HTMLElement> = box.current.querySelectorAll('textarea, input, button:not(:disabled)');
      const edge: HTMLElement = e.shiftKey ? f[0] : f[f.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    }
  };
  return <div className={styles.veil} onMouseDown={e => { if (e.target === e.currentTarget) { done(undefined); } }}>
    <form ref={box} className={styles.dlg} role="dialog" aria-modal="true" aria-label={q.title} onKeyDown={keys} onSubmit={e => { e.preventDefault(); if (!missing) { done(note.trim()); } }}>
      <h2>{q.title}</h2>{q.text && <p>{q.text}</p>}
      {q.note && <Text label={q.note} hint={q.hint || (q.required ? undefined : 'Optional')} area={3} max={1000} value={note} onChange={setNote} />}
      {q.type && <Text label={`Type ${q.type} to confirm`} value={typed} onChange={setTyped} />}
      <div className={styles.acts}><Btn onClick={() => done(undefined)}>Go Back</Btn><Btn submit kind={q.bad ? 'bad' : 'ink'} off={!!missing} why={missing}>{q.yes}</Btn></div>
    </form>
  </div>;
}

/** One broken screen never takes the menu down with it. */
class Guard extends React.Component<{ children: React.ReactNode }, { bad: boolean }> {
  public state: { bad: boolean } = { bad: false };
  public static getDerivedStateFromError(): { bad: boolean } { return { bad: true }; }
  public render(): React.ReactNode { return this.state.bad ? <Page title="This page could not open"><Panel><p>Nothing was changed.</p><br /><Btn onClick={() => this.setState({ bad: false })}>Open Again</Btn></Panel></Page> : this.props.children; }
}

function Shell(): JSX.Element {
  const { phone, store } = React.useContext(StaffContext);
  const route: string[] = useRoute(); const on: string = route[0] || ''; const path: string = route.filter(x => !/^([a-z]?[\d-]+|new)$/.test(x)).join('/');
  const main: React.MutableRefObject<HTMLElement | null> = React.useRef<HTMLElement | null>(null);
  const seen: React.MutableRefObject<Record<string, number>> = React.useRef<Record<string, number>>({});
  // Back returns to the place left in a list; a new screen starts at its top.
  React.useLayoutEffect(() => { const el: HTMLElement | null = main.current; if (el) { el.scrollTop = seen.current[path] || 0; } }, [path]);
  React.useEffect(() => {
    const t: number = window.setInterval(() => { if (!document.hidden) { store.refreshVisible(); } }, 60000);
    const f = (): void => { if (!document.hidden) { store.refreshVisible(); } };
    document.addEventListener('visibilitychange', f);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [store]);
  const Here: React.ComponentType = on === 'more' && phone ? More : (ALL.filter(p => p.id === on)[0] || ALL[0]).el;
  return <>
    {!phone && <Side on={on} />}
    <main className={cx(styles.main, on === 'calendar' && styles.tall)} ref={main} onScroll={e => { if (e.target === main.current) { seen.current[path] = main.current!.scrollTop; } }}><Behind /><Guard key={on}><Here /></Guard></main>
    {phone && <TabBar on={on} />}
  </>;
}

/** One line above the page while something on it could not be read again: what is shown may be old. */
function Behind(): JSX.Element | null {
  const { store } = React.useContext(StaffContext); useNow(15000);
  const cut: string[] = store.cut().map(l => SCHEMA[l].label || l);
  if (store.stale()) { return <div className={styles.behind} role="alert"><span>This page could not be updated. It may be out of date.</span><Btn onClick={() => store.refreshStale()}>Try Again</Btn></div>; }
  return cut.length ? <div className={styles.behind} role="status"><span>Only the newest 5,000 are shown: {cut.join(', ')}.</span></div> : null;
}
/** Reads the facility and the switches once, so every screen can rely on them. */
function Capabilities({ base, children }: { base: IStaff; children: React.ReactNode }): JSX.Element {
  const { rows, loading, error } = useList('AvenueStaffCapabilities'); useFacility();
  const mail: string = base.me.email.toLowerCase();
  // Until the switches are read, and when they cannot be read, the buttons stay hidden.
  const known: boolean = !loading && !error;
  const v: IStaff = React.useMemo(() => {
    const row = rows.filter(r => (r.StaffEmail || '').toLowerCase() === mail)[0];
    const owner: boolean = OWNERS.indexOf(mail) >= 0;
    return { ...base, owner, can: (c: Capability): boolean => owner || (known && c !== 'owner' && (!row || row[c] !== false)) };
  }, [rows, base, mail, known]);
  return <StaffContext.Provider value={v}>{children}</StaffContext.Provider>;
}

export interface IStaffAppProps { store?: StaffStore; me: { name: string; email: string }; inPage?: boolean }
export default function StaffApp({ store, me, inPage }: IStaffAppProps): JSX.Element {
  const [layer, setLayer] = React.useState<HTMLElement | null>(null);
  const [phone, setPhone] = React.useState<boolean>(() => window.innerWidth < 760);
  const [toast, setToast] = React.useState<{ text: string; tone: Tone; k: number } | undefined>();
  const [q, setQ] = React.useState<{ q: IAsk; done(v: string | undefined): void } | undefined>();
  useNow();
  React.useEffect(() => { const f = (): void => setPhone(window.innerWidth < 760); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  React.useEffect(() => { if (!toast) { return undefined; } const t: number = window.setTimeout(() => setToast(undefined), toast.tone === 'bad' ? 8000 : 4000); return () => window.clearTimeout(t); }, [toast]);
  const base: IStaff | undefined = React.useMemo(() => (store ? {
    store, me, owner: false, can: () => false, phone, layer, toast: (text: string, tone: Tone = 'ok') => setToast({ text, tone, k: Date.now() }),
    ask: (a: IAsk) => new Promise<string | undefined>(resolve => setQ({ q: a, done: v => { setQ(undefined); resolve(v); } }))
  } : undefined), [store, me.email, me.name, phone, layer]);
  if (!base) { return <p>Choose the facility in the web part settings.</p>; }
  return <div className={cx(styles.app, inPage && styles.inPage)}><StaffContext.Provider value={base}><Capabilities base={base}>
    <Shell />
    <div ref={setLayer} />
    {q && <Ask q={q.q} done={q.done} />}
    <div role="status" aria-live="polite">{toast && <div key={toast.k} className={cx(styles.toast, toast.tone === 'bad' && styles.toastBad)}><Icon n={toast.tone === 'bad' ? 'warn' : 'ok'} />{toast.text}</div>}</div>
  </Capabilities></StaffContext.Provider></div>;
}
