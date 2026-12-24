import * as React from 'react';
import { brandLogoOnDark } from '../assets';
import { tabOn } from '../../../avenue/release';
import type { TabKey } from './AvenuePortal';
import s from './Site.module.scss';

/**
 * 1.17.33 footer (developer, 4 Dec). Top band: the Avenue logo (one, light version), place, kitchen clock, Message Flavors) and link groups; bottom row:
 * copyright only (the one Avenue logo is the brand column). Every link is a real screen (`tab`), gated like the sidebar: a screen not in the release
 * is hidden, an inactive member sees only INACTIVE_TABS (`allow`), and a group with no link left disappears. UI only; the data boundary decides.
 * Only facility values the portal already holds are shown (name and zone). No address, hours or phone exist in it, so none is shown.
 */
/** Client, 24 Dec 2026: the full name, in the footer and the side panel. */
export const MESSAGE_FLAVORS: string = 'Message Flavors Culinary Hub ™ | Hyattsville';
export interface IFootLink { tab: TabKey; label: string; anchor?: string }
export const FOOT_GROUPS: { title: string; links: IFootLink[] }[] = [
  { title: 'Help and Policies', links: [
    { tab: 'policies', label: 'Policies and Help' },
    { tab: 'policies', label: 'Reservation Rules', anchor: 'policy-reservations' },
    { tab: 'policies', label: 'Terms and Privacy', anchor: 'policy-terms' }] },
  { title: 'Your Account', links: [
    { tab: 'membership', label: 'Membership' }, { tab: 'billing', label: 'Billing' }, { tab: 'documents', label: 'Documents' }] },
  { title: 'At Flavors Culinary Hub | Hyattsville', links: [
    { tab: 'events', label: 'Events' }, { tab: 'storage', label: 'Storage' }, { tab: 'notices', label: 'Notices' }] }
];

/** "Hyattsville" from "Flavors Culinary Hub Hyattsville"; undefined for any other title. */
export const siteCity = (title: string): string | undefined => { const m: RegExpMatchArray | null = title.split(' · ')[0].match(/\s+(Hyattsville)$/i); return m ? m[1] : undefined; };

/**
 * "3:42 PM EST": the kitchen's clock now, in the facility's zone (every time in the portal is in that zone, client 24 Dec 2026).
 * Undefined for an unknown zone.
 */
export const kitchenClock = (timeZone: string, at: Date): string | undefined => {
  try { return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(at).replace(/\u202f/g, ' '); } catch { return undefined; }
};

/** Client, 24 Dec 2026: "Update copyright year to 2027"; later years follow the calendar. */
export const copyrightYear = (at: Date): number => Math.max(2027, at.getFullYear());

export function SiteFooter(props: { title: string; timeZone: string; isDemo: boolean; allow: (t: string) => boolean; onGo: (t: TabKey, anchor?: string) => void }): React.ReactElement {
  const city: string | undefined = siteCity(props.title);
  // The clock moves on at each minute (one timer, aligned to the minute).
  const [now, setNow] = React.useState<Date>(() => new Date());
  React.useEffect(() => {
    let id: number = 0;
    const tick = (): void => { setNow(new Date()); id = window.setTimeout(tick, 60000 - (Date.now() % 60000)); };
    id = window.setTimeout(tick, 60000 - (Date.now() % 60000));
    return () => window.clearTimeout(id);
  }, []);
  const zone: string | undefined = kitchenClock(props.timeZone, now);
  const groups = FOOT_GROUPS.map(g => ({ title: g.title, links: g.links.filter(l => tabOn(l.tab, props.isDemo) && props.allow(l.tab)) })).filter(g => g.links.length > 0);
  const contact: boolean = tabOn('support', props.isDemo) && props.allow('support');
  return (
    <footer className={`${s.siteFooter} ${s.avFoot}`}>
      <div className={`${s.container} ${s.avFootTop}`}>
        <div className={s.avFootBrand}>
          <img className={s.avFootLogo} src={brandLogoOnDark} alt="Avenue" />
          {(city || zone) && <p data-testid="kitchen-clock">{[city, zone ? `Kitchen time ${zone}` : ''].filter(Boolean).join(', ')}</p>}
          {contact && <button type="button" className={s.avFootLink} onClick={() => props.onGo('support')}>{MESSAGE_FLAVORS}</button>}
        </div>
        {groups.map(g => (
          <nav key={g.title} aria-label={g.title} className={s.avFootGroup}>
            <h3>{g.title}</h3>
            {g.links.map(l => <button key={l.label} type="button" className={s.avFootLink} onClick={() => props.onGo(l.tab, l.anchor)}>{l.label}</button>)}
          </nav>
        ))}
      </div>
      <div className={s.container}>
        <div className={s.avFootBase}>
          <span>© {copyrightYear(now)} B Street HQ</span>
        </div>
      </div>
    </footer>
  );
}
