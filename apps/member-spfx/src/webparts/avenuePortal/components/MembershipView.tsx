import * as React from 'react';
import styles from './AvenuePortal.module.scss';
import rx from './Ref.module.scss';
import { ModuleCard, StatCard } from './RefUi';
import s from './Site.module.scss';
import type { IFacility, IMyMembership, IMyRequest, IMySupportMessage, IPlan } from '../../../avenue/contracts';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { hoursUsed } from '../../../avenue/booking';
import { localDay } from '../../../avenue/calendar';
import { formatCents, formatPrice, PAYMENTS_OFF_NOTE } from '../../../avenue/billing';
import { dueInfo } from '../../../avenue/payments';
import { firstOfNextMonth, memberPlan, offerGroup, openPlanChange, planChangeMessage, planChoices, recommendPlan, usageState } from '../../../avenue/plans';
import { Sheet } from './Sheet';
import { Empty, formatDate, formatMonthDay, LoadError, useFresh, useLoad } from './ui';
import { Skeleton, WaveLoader } from './Loaders';
import OnboardingInfo from './OnboardingInfo';
import { CUSTOM_RULE, isCustomPlan } from '../../../avenue/onboardingFees';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IMembershipViewProps {
  source: AvenueReadSource;
  userEmail: string;
  /** Opens Messages with Flavors after a plan-change request. Optional: without it the success note names the page. */
  onNavigate?: (tab: 'support') => void;
}

interface IMembershipData {
  membership?: IMyMembership;
  facility: IFacility;
  requests: IMyRequest[];
  plans: IPlan[];
  /** The member's own messages; undefined when they could not be read (then an open plan-change request is not known). */
  messages?: IMySupportMessage[];
}

const money = (cents: number | undefined): string => (cents !== undefined ? formatCents(cents) : 'Not set yet');
const rateText = (p: IPlan): string => (p.extraHourRate !== undefined ? `${formatCents(Math.round(p.extraHourRate * 100))}/h` : 'Not set yet');

// The member's own plan, usage, the plans they may move to and a plan-change request. Hours do not roll over and extra hours
// are billed with the next payment (D5). A plan change is a message to Flavors only: no Stripe object, no host request.
export default function MembershipView(props: IMembershipViewProps): React.ReactElement {
  const { source, userEmail } = props;
  const data = useLoad<IMembershipData>(async () => {
    const [membership, facility, requests, plans, messages] = await Promise.all([
      source.getMyMembership(userEmail),
      source.getFacility(),
      source.listMyRequests(),
      source.listPlans(),
      typeof source.listMySupportMessages === 'function' ? source.listMySupportMessages().catch(() => undefined) : Promise.resolve(undefined)
    ]);
    return { membership, facility, requests, plans, messages };
  }, [source, userEmail]);
  useFresh('membership', data.reload);
  const [target, setTarget] = React.useState<IPlan | undefined>();
  const [note, setNote] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const [sendError, setSendError] = React.useState<string | undefined>();
  const [sent, setSent] = React.useState<string | undefined>();

  if (data.error) { return <LoadError error={data.error} what="your membership" onRetry={data.reload} />; }
  if (!data.data) { return <Skeleton label="Loading membership" shape="stats" />; }

  const { membership: m, facility, requests, plans, messages } = data.data;
  if (!m) {
    return <Empty>Your membership details appear here once {CLIENT_NAME} has set up your account.</Empty>;
  }
  const plan: IPlan | undefined = memberPlan(m, plans);
  const used: number = hoursUsed(requests, facility.timeZone, new Date(), m.hoursByPeriod);
  const today: string = localDay(new Date(), facility.timeZone);
  const allowance: number | undefined = plan?.monthlyHours;
  const usage = usageState(used, allowance, plan?.extraHourRate);
  const choices: IPlan[] = plan ? planChoices(plan, plans) : [];
  const recommended: IPlan | undefined = recommendPlan(choices, used);
  const due = m.collectionDay !== undefined ? dueInfo(m.collectionDay, today) : undefined;
  const pct: number = allowance ? Math.min(100, Math.round((used / allowance) * 100)) : 0;
  // 9 Dec 2026: one plan-change request at a time. While one is open (sent here, or an unanswered "Plan change request" thread
  // in Messages) Change Plan is disabled and says why, instead of sending another.
  const pending: IMySupportMessage | undefined = messages ? openPlanChange(messages) : undefined;
  const askedDay: string | undefined = sent ? today : pending && pending.created && !isNaN(Date.parse(pending.created)) ? localDay(pending.created, facility.timeZone) : undefined;
  const waitReason: string | undefined = sent || pending
    ? `You asked to change your plan${askedDay ? ` on ${formatMonthDay(askedDay)}` : ''}. ${CLIENT_NAME} will reply in Messages.`
    : undefined;

  const send = (): void => {
    if (!plan || !target || busy || waitReason) { return; }
    setBusy(true); setSendError(undefined);
    // 20 Dec 2026 test (#8): the page may be stale (another tab, an earlier visit), so the open request is checked again just
    // before sending; one found refuses the send and the page reloads to say why.
    const fresh: Promise<IMySupportMessage[] | undefined> = typeof source.listMySupportMessages === 'function' ? source.listMySupportMessages().catch(() => undefined) : Promise.resolve(undefined);
    fresh.then(list => {
      if (list && openPlanChange(list)) { setBusy(false); setTarget(undefined); data.reload(); return; }
      return source.submitSupportMessage(planChangeMessage(facility.facilityId, plan, target, note), newSubmissionId('msg'))
        .then(() => { setBusy(false); setSent(target.name); setTarget(undefined); setNote(''); });
    })
      .catch(() => { setBusy(false); setSendError('We could not send your request. Check your connection and try again.'); });
  };

  return (
    <div className={`${styles.stack} ${s.mbPage}`}>
      <ModuleCard title={m.businessName || 'Not Set Yet'} ariaLabel="My membership" count={m.status || 'Not set yet'}>{null}</ModuleCard>

      {sent && (
        <div className={s.mbSent} role="status">
          <strong>Plan change request sent.</strong>
          <span>{`You asked to move to ${sent}. ${CLIENT_NAME} confirms plan changes and when they start. Their reply appears in Messages.`}</span>
          {props.onNavigate && <button type="button" className={s.btn} onClick={() => props.onNavigate && props.onNavigate('support')}>Open Messages</button>}
        </div>
      )}

      {data.data && data.data.facility.stripeBillingOn !== true && <p className={s.mbNote} role="status">{PAYMENTS_OFF_NOTE}</p>}

      {plan && (
        <ModuleCard eyebrow="Current Plan" title={plan.name} ariaLabel="Current plan" className={`${rx['plan-card']} ${s.mbHalf}`}>
          {plan.priceCents !== undefined && (
            <p className={s.planPrice}>
              <span data-testid="plan-price">{`${formatPrice(plan.priceCents)}/month`}</span>
              {facility.discountCouponOn === true && <span className={s.planDiscount} data-testid="plan-discount">Discount 100%, you pay $0</span>}
            </p>
          )}
          <div className={`${rx['module-stat-grid']} ${rx['plan-facts']}`} data-testid="plan-facts">
            <StatCard icon="clock-3" title={allowance !== undefined ? `${allowance} h` : 'Not set yet'} sub="Monthly Allotment" />
            <StatCard icon="credit-card" title={rateText(plan)} sub="Additional Hours" />
            <StatCard icon="calendar-days" title={due ? formatDate(due.dueYmd) : 'Not set yet'} sub="Next Payment Due" />
          </div>
          {plan.priceCents !== undefined && plan.cardPriceCents !== undefined && (
            <p className={s.mbNote} style={{ marginTop: 16 }}>{plan.cardPriceCents === plan.priceCents
              ? 'The card fee is already included in this price.'
              : `Bank (ACH) price. By card or other electronic payment 3% is added: ${formatCents(facility.discountCouponOn === true ? 0 : plan.cardPriceCents)}/month.`}</p>
          )}
        </ModuleCard>
      )}

      <ModuleCard className={s.mbHalf} eyebrow="This Month" title="Membership Hours" ariaLabel="Hours this month" count={usage.level === 'over' ? <span className={s.mbOverWord} data-testid="hours-over">{`${usage.overHours} h over`}</span> : undefined}>
        <div className={`${s.mbUsage} ${usage.level === 'over' ? s.mbOver : usage.level === 'high' ? s.mbHigh : ''}`}>
          {allowance !== undefined ? (
            <>
              <strong className={s.mbUsed}>{`${used} of ${allowance} h used`}<small>{`Resets on ${formatDate(firstOfNextMonth(today))}`}</small></strong>
              <span className={s.mbMeter} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Membership hours used"><span style={{ width: `${pct}%` }} /></span>
              {usage.level === 'over' && (
                <span className={s.mbOverText}>{`${usage.overHours} h over your plan${plan?.extraHourRate !== undefined ? `, about ${formatCents(usage.extraCents)} in additional hours so far (estimate, before any card fee)` : ''}. Additional hours appear on your monthly invoice.`}</span>
              )}
              {usage.level === 'high' && <span>Nearly at your membership hours. Hours do not roll over.</span>}
              {usage.level === 'ok' && <span>Hours do not roll over. An estimate from your approved reservations.</span>}
            </>
          ) : (
            <>
              <strong className={s.mbUsed}>{`${used} h reserved this month`}</strong>
              <span>Your membership hours appear once {CLIENT_NAME} sets up your plan.</span>
            </>
          )}
        </div>
      </ModuleCard>

      {plan && choices.length > 0 && (
        <ModuleCard title="Compare Plans" ariaLabel="Compare plans" count={`${choices.length} plans`}>
          {waitReason && <p className={s.mbNote} id="plan-change-wait" role="status">{waitReason}</p>}
          <div className={s.mbCompare}>
            {choices.map(p => {
              const current: boolean = p.planId === plan.planId;
              return (
                <article key={p.planId} className={`${s.mbCard} ${current ? s.mbCardOn : ''}`} aria-label={p.name}>
                  <div className={s.mbBadges}>
                    {current && <span className={s.mbBadge}>Current Plan</span>}
                    {!current && recommended && recommended.planId === p.planId && <span className={`${s.mbBadge} ${s.mbBadgeRec}`} title="Smallest plan that covers this month's hours">Recommended</span>}
                  </div>
                  <h3>{p.name}</h3>
                  <div className={s.mbCardPrice}><strong>{money(p.priceCents)}</strong>{p.priceCents !== undefined && <span>/month</span>}</div>
                  <ul>
                    <li>{p.monthlyHours} h each month</li>
                    <li>{`Additional hours ${rateText(p)}`}</li>
                    {p.cardPriceCents !== undefined && p.cardPriceCents !== p.priceCents && <li>{`${formatCents(p.cardPriceCents)} by card (+3%)`}</li>}
                  </ul>
                  {current ? <span className={s.mbYours}>Your plan</span> : <button type="button" className={s.btn} disabled={!!waitReason} aria-describedby={waitReason ? 'plan-change-wait' : undefined} onClick={() => { setTarget(p); setSendError(undefined); }}>Change Plan</button>}
                </article>
              );
            })}
          </div>
        </ModuleCard>
      )}

      {plan && isCustomPlan(plan.planId, plan.name) && <p className={s.mbNote}>{CUSTOM_RULE}</p>}

      <ModuleCard title="Fees and Storage Rates" ariaLabel="Fees and storage rates">
        <OnboardingInfo group={plan ? (offerGroup(plan) === 'Mobile Kitchen' ? 'Mobile Kitchen' : 'Emerging') : undefined} storage />
      </ModuleCard>

      {plan && target && (
        <Sheet title="Change Plan" onClose={() => { if (!busy) { setTarget(undefined); } }} footer={
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnCitrus}`} disabled={busy} onClick={send}>{busy ? <><WaveLoader />Sending…</> : 'Send Request'}</button>
            <button type="button" className={s.btn} disabled={busy} onClick={() => setTarget(undefined)}>Cancel</button>
          </div>
        }>
          <table className={s.mbTable}>
            <thead><tr><th scope="col"><span className={s.srOnly}>Detail</span></th><th scope="col">Now</th><th scope="col">New</th></tr></thead>
            <tbody>
              <tr><th scope="row">Plan</th><td>{plan.name}</td><td>{target.name}</td></tr>
              <tr><th scope="row">Price</th><td>{money(plan.priceCents)}</td><td>{money(target.priceCents)}</td></tr>
              <tr><th scope="row">Hours</th><td>{plan.monthlyHours ?? '-'} h</td><td>{target.monthlyHours ?? '-'} h</td></tr>
              <tr><th scope="row">Additional Hours</th><td>{rateText(plan)}</td><td>{rateText(target)}</td></tr>
            </tbody>
          </table>
          <p className={s.mbNote}>{CLIENT_NAME} confirms plan changes and when they start.</p>
          <label className={s.mbField}>
            <span>Note for {CLIENT_NAME} (optional)</span>
            <textarea rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
          </label>
          {sendError && <p className={s.mbErr} role="alert">{sendError}</p>}
        </Sheet>
      )}
    </div>
  );
}
