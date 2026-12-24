import * as React from 'react';
import s from './Site.module.scss';
import type { TabKey } from './AvenuePortal';
import { CLIENT_NAME } from '../../../avenue/copy';

/** Screens that still work for a former member: they read the member's own items or shared catalogues, or write an intake item the flows accept (support). Everything else is refused by the flows. UI only; the flows and lists stay the boundary. */
export const INACTIVE_TABS: TabKey[] = ['home', 'bookings', 'calendar', 'notices', 'support', 'billing', 'policies'];
export const INACTIVE_REASON = 'Not available while your membership is inactive';

/**
 * Plan F2: shown on Home to someone whose membership was ended. Deactivation deletes the member's own membership row
 * (fail closed), so the portal cannot read "inactive"; a former member is recognised by their own earlier reservation requests.
 */
export default function InactiveView(props: { facilityTitle: string; on: (t: TabKey) => boolean; onNavigate: (t: TabKey) => void }): React.ReactElement {
  const btn = (t: TabKey, label: string, primary: boolean): React.ReactNode => props.on(t)
    ? <button type="button" className={`${s.btn} ${primary ? s.btnCitrus : s.btnTonal}`} style={{ whiteSpace: 'normal' }} onClick={() => props.onNavigate(t)}>{label}</button> : null;
  return (
    <section className={s.inactive} aria-labelledby="inactive-title">
      <h1 id="inactive-title" className={s.pageTitle}>Your Membership Is Not Active</h1>
      <p>You cannot make new reservations at {props.facilityTitle} right now. Your earlier reservations are kept.</p>
      <p>To start again, or if this looks wrong, message the {CLIENT_NAME} team.</p>
      <div className={s.row}>
        {btn('support', 'Message the Flavors Culinary Hub | Hyattsville Team', true)}
        {btn('bookings', 'View My Reservation History', false)}
        {btn('billing', 'Billing', false)}
        {btn('notices', 'Notices', false)}
      </div>
    </section>
  );
}
