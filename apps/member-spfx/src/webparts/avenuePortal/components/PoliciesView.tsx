import * as React from 'react';
import { MESSAGE_FLAVORS } from './SiteFooter';
import { scrollMainTo } from './smoothScroll';
import s from './Site.module.scss';
import type { IFacility } from '../../../avenue/contracts';
import type { AvenueReadSource } from '../../../avenue/readSource';
import { formatPrice } from '../../../avenue/billing';
import { DEPOSIT_CENTS, EVENT_CLEANING_CENTS, EXTRA_HOUR_CENTS, PACKAGES } from '../../../avenue/events';
import StorageRates from './StorageRates';
import { tabOn } from '../../../avenue/release';
import type { TabKey } from './AvenuePortal';
import rx from './Ref.module.scss';
import { DEFAULT_MIN_PREP_TABLES } from '../../../avenue/availability';
import { ModuleCard } from './RefUi';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IPoliciesViewProps {
  source: AvenueReadSource;
  facility: IFacility;
  onNavigate: (t: TabKey) => void;
  /** The screens this person can open (a newcomer has only the join screen and this page). */
  on?: (t: TabKey) => boolean;
}

/** Section ids, so the footer can jump straight to one. */
export const POLICY_SECTIONS: { id: string; title: string }[] = [
  { id: 'reservations', title: 'Reservations' },
  { id: 'cancelling', title: 'Cancelling' },
  { id: 'payments', title: 'Plans and Payments' },
  { id: 'documents', title: 'Documents' },
  { id: 'events', title: 'Events and Storage' },
  { id: 'terms', title: 'Terms and Privacy' }
];

/**
 * One page for the rules a member needs, built only from what the client confirmed (client sheet 19 Nov 2026, facility rules
 * in AvenueFacilities). Wording the client has not supplied (terms, privacy, contact details) says so. 9 Dec 2026 (developer): each
 * section is rows split by the hairline (no bullets), no plans table (Membership compares plans) and no buttons that repeat the navigation.
 */
export default function PoliciesView(props: IPoliciesViewProps): React.ReactElement {
  const f: IFacility = props.facility;
  const early: number = f.earlyEntryMinutes === undefined ? 30 : f.earlyEntryMinutes;
  const clean: number = f.cleanupMinutes === undefined ? 30 : f.cleanupMinutes;
  const prep: number = f.minPrepTables === undefined ? DEFAULT_MIN_PREP_TABLES : f.minPrepTables;
  const jump = (id: string): void => { const el: HTMLElement | null = document.getElementById(`policy-${id}`); if (el) { scrollMainTo(el); } };
  return (
    <div className={s.pol}>
      <nav className={s.polToc} aria-label="On this page">
        {POLICY_SECTIONS.map(x => <button key={x.id} type="button" onClick={() => jump(x.id)}>{x.title}</button>)}
      </nav>
      <div className={s.polBody}>
        <ModuleCard id="policy-reservations" title="Reservations">
          <div className={s.polRows}>
            <p>The kitchen is open 24 hours. Members have their own door code.</p>
            <p>Reserve equipment by the hour, in whole or half hours, for at least one hour. Every request waits for {CLIENT_NAME} to confirm it.</p>
            <p>You may come in {early} minutes before your reservation to set up and stay {clean} minutes after to clean. That time is free and not taken from your hours.</p>
            <p>Every equipment reservation includes at least {prep} prep {prep === 1 ? 'table' : 'tables'}.</p>
            <p>Membership hours reset each month and do not roll over. Additional hours appear on your monthly invoice.</p>
          </div>
        </ModuleCard>
        <ModuleCard id="policy-cancelling" title="Cancelling">
          <div className={s.polRows}>
            <p>Cancel 24 hours or more before the start and your hours come back.</p>
            <p>Closer than 24 hours, ask {CLIENT_NAME} from My Reservations. They decide.</p>
          </div>
        </ModuleCard>
        <ModuleCard id="policy-payments" title="Plans and Payments">
          <div className={s.polRows}>
            <p>Your plan is collected once a month on your collection day.</p>
            <p>3% is added to payments made electronically by card.</p>
            <p>Additional hours over your plan are charged at your plan’s additional-hour rate and appear on your monthly invoice.</p>
          </div>
        </ModuleCard>
        <ModuleCard id="policy-documents" title="Documents">
          <div className={s.polRows}>
            <p>Keep these current: county food service permit, Maryland good standing, liability insurance, workers’ compensation (or waiver), food safety manager certificate, food manager’s card, and a food handler or manager card for each team member.</p>
            {/* 20 Dec 2026 test (#4): says only what the portal does (Home and Documents warn at the sheet's 30, 15 and 10 days); the
                e-mail reminder flow sends one reminder and is off by default, so no e-mail is promised (see DECISIONS, Q-20DEC-04). */}
            <p>Home and Documents warn you 30, 15 and 10 days before a document expires.</p>
            <p>With an expired document you cannot reserve until you upload a current one.</p>
          </div>
        </ModuleCard>
        <ModuleCard id="policy-events" title="Events and Storage">
          <div className={s.polRows}>
            <p>Private events reserve the entire facility. Member packages:</p>
            {Object.keys(PACKAGES).map(k => <p key={k}>{`${k}: ${PACKAGES[k as keyof typeof PACKAGES].hours} h, ${formatPrice(PACKAGES[k as keyof typeof PACKAGES].priceCents)}`}</p>)}
            <p>Additional hours {formatPrice(EXTRA_HOUR_CENTS)} each. A refundable deposit of {formatPrice(DEPOSIT_CENTS)} applies to every event; the balance is due 30 days before the event.</p>
            <p>A {formatPrice(EVENT_CLEANING_CENTS)} Event Cleaning fee applies to every event.</p>
            <p>Storage rates:</p>
          </div>
          <StorageRates />
          <div className={s.polRows}>
            <p>Charges appear on your monthly invoice once staff confirm your request.</p>
          </div>
        </ModuleCard>
        <ModuleCard id="policy-terms" title="Terms and Privacy">
          <div className={s.polRows}>
            <p>{CLIENT_NAME} will publish its membership terms and privacy notice here. Until then, ask the team for a copy.</p>
          </div>
          {tabOn('support') && (!props.on || props.on('support')) && <button type="button" className={rx['secondary-button']} style={{ height: 'auto', minHeight: 44, whiteSpace: 'normal' }} onClick={() => props.onNavigate('support')}>{MESSAGE_FLAVORS}</button>}
        </ModuleCard>
      </div>
    </div>
  );
}
