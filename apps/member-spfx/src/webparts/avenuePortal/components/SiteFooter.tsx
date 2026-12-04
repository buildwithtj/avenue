import * as React from 'react';
import { brandLogoOnDark } from '../assets';
import { tabOn } from '../../../avenue/release';
import type { TabKey } from './AvenuePortal';
import { FacilityLogo } from './RefUi';
import s from './Site.module.scss';

/**
 * 1.17.33 footer (developer, 4 Dec). Top band: the facility (logo, place, kitchen clock, Message Flavors) and link groups; bottom row:
 * copyright left, "Powered by Avenue" right. Every link is a real screen (`tab`), gated like the sidebar: a screen not in the release
 * is hidden, an inactive member sees only INACTIVE_TABS (`allow`), and a group with no link left disappears. UI only; the data boundary decides.
 * Only facility values the portal already holds are shown (name and zone). No address, hours or phone exist in it, so none is shown.
 */
export interface IFootLink { tab: TabKey; label: string; anchor?: string }
export const FOOT_GROUPS: { title: string; links: IFootLink[] }[] = [
  { title: 'Help and policies', links: [
    { tab: 'policies', label: 'Policies and help' },
    { tab: 'policies', label: 'Reservation rules', anchor: 'policy-reservations' },
    { tab: 'policies', label: 'Terms and privacy', anchor: 'policy-terms' }] },
  { title: 'Your account', links: [
    { tab: 'membership', label: 'Membership' }, { tab: 'billing', label: 'Billing' }, { tab: 'documents', label: 'Documents' }] },
  { title: 'At Flavors', links: [
    { tab: 'events', label: 'Events' }, { tab: 'storage', label: 'Storage' }, { tab: 'notices', label: 'Notices' }] }
];

/** "Hyattsville" from "Flavors Culinary Hub Hyattsville"; undefined for any other title. */
export const siteCity = (title: string): string | undefined => { const m: RegExpMatchArray | null = title.split(' · ')[0].match(/\s+(Hyattsville)$/i); return m ? m[1] : undefined; };

const zoneAbbr = (timeZone: string): string | undefined => {
  try { const m: RegExpMatchArray | null = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).format(new Date()).match(/,\s*(.+)$/); return m ? m[1] : undefined; } catch { return undefined; }
};

export function SiteFooter(props: { title: string; timeZone: string; isDemo: boolean; allow: (t: string) => boolean; onGo: (t: TabKey, anchor?: string) => void }): React.ReactElement {
  const city: string | undefined = siteCity(props.title);
  const zone: string | undefined = zoneAbbr(props.timeZone);
  const groups = FOOT_GROUPS.map(g => ({ title: g.title, links: g.links.filter(l => tabOn(l.tab, props.isDemo) && props.allow(l.tab)) })).filter(g => g.links.length > 0);
  const contact: boolean = tabOn('support', props.isDemo) && props.allow('support');
  return (
    <footer className={`${s.siteFooter} ${s.avFoot}`}>
      <div className={`${s.container} ${s.avFootTop}`}>
        <div className={s.avFootBrand}>
          <FacilityLogo title={props.title} place="foot" tone="white" />
          {(city || zone) && <p>{[city, zone ? `Kitchen time ${zone}` : ''].filter(Boolean).join(' · ')}</p>}
          {contact && <button type="button" className={s.avFootLink} onClick={() => props.onGo('support')}>Message Flavors</button>}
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
          <span>© {new Date().getFullYear()} B Street HQ</span>
          <span className={s.avFootPowered} data-testid="powered-by">Powered by <img className={s.footAvenue} src={brandLogoOnDark} alt="Avenue" /></span>
        </div>
      </div>
    </footer>
  );
}
