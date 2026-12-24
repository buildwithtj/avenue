import * as React from 'react';
import s from './Site.module.scss';
import type { IMyHostRequest, IPlan, PayMethod, PlanGroup } from '../../../avenue/contracts';
import { firstPaymentPreview, type IJoinInput, joinErrors, planPriceCents, stepErrors, toJoinPayload } from '../../../avenue/join';
import { formatCents, formatPrice, NO_PAYMENT_NOTE, PAYMENTS_TEST_MODE, safeLink, STRIPE_HOSTS, TEST_MODE_NOTE } from '../../../avenue/billing';
import { type AvenueReadSource, newSubmissionId } from '../../../avenue/readSource';
import { formatDate, ordinal, useLoad } from './ui';
import { WaveLoader } from './Loaders';
import { useReducedMotion } from './motion';
import OnboardingInfo from './OnboardingInfo';
import { Segmented } from './RefUi';
import o from './OnboardingInfo.module.scss';
import { CLIENT_NAME } from '../../../avenue/copy';

export interface IJoinViewProps {
  source: AvenueReadSource;
  /** Facility-local YYYY-MM-DD (kept for callers; the payment estimate uses `nowMs`, the server's UTC rule). */
  today: string;
  /** Opens Stripe's checkout page. Injected for tests; defaults to a full-page navigation. */
  navigate?: (url: string) => void;
  pollMs?: number;
  /** Payments are mocked (pilot preview, STR-06): the pay button calls this instead of asking for a Stripe page. */
  onMockPay?: () => void;
  /** Facility switch PaymentsRequired (30 Nov contract). false: no payment steps, no checkout; the join request moves the applicant to Onboarding. Undefined means required (old behaviour). The portal passes the facility value. */
  paymentsRequired?: boolean;
  /** Called after the host accepted a join that needed no payment, so the portal re-reads the membership. */
  onJoined?: () => void;
  /** The host said payment IS required although the portal's switch value said no (stale): the portal re-reads the facility settings. */
  onStaleSwitch?: () => void;
  /** Facility switch DiscountCouponOn (1 Dec contract): the review shows a 100% discount and $0 due today. */
  discountCouponOn?: boolean;
  /** Clock for the first-payment estimate. Injected for tests; defaults to now. */
  nowMs?: number;
}

/** Client document 3 Dec 2026: paid before onboarding begins, by a link Flavors sends; not part of this payment (Q-D4). */
const ADMIN_FEE_LINE: string = '$500.00, paid separately by a link from Flavors Culinary Hub | Hyattsville';
const STEPS: string[] = ['Plan', 'Business', 'Due date', 'Review and pay'];
const STEPS_FREE: string[] = ['Plan', 'Business', 'Review'];
const GROUPS: PlanGroup[] = ['Emerging', 'Mobile Kitchen'];
// About 165 seconds at 1.5 s: the pick-up flow polls once a minute, so an answer took 86 s on staging (1 Dec); keep asking past 150 s.
const POLL_TRIES: number = 110;
const ALREADY: RegExp = /already being processed/i;
/** What the member reads while the request is on its way; the wait is real, so say what is happening. */
export function waitText(seconds: number): string {
  return seconds < 6 ? 'Sending your details…' : seconds < 25 ? 'Flavors Culinary Hub | Hyattsville is setting up your account…' : 'This step can take up to two minutes.';
}
const DAY_MS: number = 24 * 60 * 60 * 1000;
/** The server refuses a paid join while the facility's Stripe account cannot take charges (contract "Self-service setup"). Calm notice, no retry. */
const NOT_SET_UP: RegExp = /^Refused: online payments are not set up yet/i;
export const NOT_SET_UP_NOTE: string = 'Online payments are not set up yet. Flavors Culinary Hub | Hyattsville has been told.';

/** A payment link the member already asked for in the last 24 hours and has not been refused. */
function pendingLink(list: IMyHostRequest[], nowMs: number): string | undefined {
  const r: IMyHostRequest | undefined = list.filter(x => x.kind === 'Join')[0];
  if (!r || (r.outcome || '').indexOf('Refused') === 0 || !r.createdUtc || nowMs - Date.parse(r.createdUtc) > DAY_MS) { return undefined; }
  return safeLink(r.link, STRIPE_HOSTS.checkout);
}

// Four steps, then Stripe's own payment page (ONB-01..03). The member never types card or bank details into Avenue.
// The request goes to AvenueHostRequests; a flow adds who sent it and the host answers with a checkout link.
export default function JoinView(props: IJoinViewProps): React.ReactElement {
  const { source } = props;
  const navigate = props.navigate || ((url: string) => window.location.assign(url));
  const pollMs: number = props.pollMs ?? 1500;
  // The mock preview (live page) keeps its old screens whatever the switch says.
  const [forced, setForced] = React.useState<boolean>(false);
  const required: boolean = props.paymentsRequired !== false || !!props.onMockPay || forced;
  const [paused, setPaused] = React.useState<boolean>(false);
  const steps: string[] = required ? STEPS : STEPS_FREE;
  const last: number = steps.length - 1;
  const [done, setDone] = React.useState<boolean>(false);
  const reduced: boolean = useReducedMotion();
  const plans = useLoad<IPlan[]>(() => source.listPlans(), [source]);
  const mine = useLoad<IMyHostRequest[]>(() => source.listMyHostRequests().catch((): IMyHostRequest[] => []), [source]);
  const [step, setStep] = React.useState<number>(0);
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [group, setGroup] = React.useState<PlanGroup>('Emerging');
  const [input, setInput] = React.useState<IJoinInput>({ planId: '', businessName: '', contactName: '', phone: '', teamSize: 1, collectionDay: 1, payMethod: '' });
  const [shown, setShown] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState<boolean>(false);
  const [outcome, setOutcome] = React.useState<string | undefined>();
  const live = React.useRef<boolean>(true);
  React.useEffect(() => () => { live.current = false; }, []);
  // Seconds waited on the current request, for the progress line.
  const [waited, setWaited] = React.useState<number>(0);
  React.useEffect(() => {
    if (!busy) { setWaited(0); return undefined; }
    const t: number = window.setInterval(() => setWaited(w => w + 1), 1000);
    return () => window.clearInterval(t);
  }, [busy]);
  // The account is ready: show it for a moment, then open the portal without asking for a refresh.
  const finish = (note: string): void => {
    setBusy(false); setDone(true); setOutcome(note);
    if (props.onJoined) { window.setTimeout(() => { if (live.current && props.onJoined) { props.onJoined(); } }, 1200); }
  };
  const heading = React.useRef<HTMLHeadingElement>(null);
  const moved = React.useRef<boolean>(false);
  React.useEffect(() => { if (moved.current && heading.current) { heading.current.focus(); } moved.current = true; }, [step]);

  const list: IPlan[] = plans.data || [];
  const plan: IPlan | undefined = list.filter(p => p.planId === input.planId)[0];
  const set = <K extends keyof IJoinInput>(k: K, v: IJoinInput[K]): void => { setInput(x => ({ ...x, [k]: v })); setShown([]); };
  const go = (n: number): void => {
    if (n > step) {
      const errs: string[] = stepErrors(step, input, list);
      if (errs.length > 0) { setShown(errs); return; }
    }
    setShown([]); setOutcome(undefined); setDir(n >= step ? 1 : -1); setStep(Math.max(0, Math.min(last, n)));
  };

  const send = (): void => {
    if (busy) { return; }
    const e = joinErrors(input, list, required);
    const msgs: string[] = Object.keys(e).map(k => e[k as keyof IJoinInput] as string);
    if (msgs.length > 0) { setShown(msgs); return; }
    if (props.onMockPay) { props.onMockPay(); return; }
    const id: string = newSubmissionId('join');
    setBusy(true); setOutcome(undefined);
    let tries: number = 0;
    // No payment needed: the host answers with an outcome and no checkout link; the member then lands in onboarding.
    const pollFree = (): void => {
      tries += 1;
      source.listMyHostRequests().then(rs => {
        if (!live.current) { return; }
        const r: IMyHostRequest | undefined = rs.filter(x => x.requestId === id)[0];
        if (r && r.outcome) {
          if (!ALREADY.test(r.outcome)) { setBusy(false); }
          if (/^Refused: Payment day/i.test(r.outcome)) {
            // Stale switch: payment is required after all. Show the payment steps and re-read the settings.
            setForced(true); setStep(2); setOutcome('Payment is required now. Please choose your payment due date and method.');
            if (props.onStaleSwitch) { props.onStaleSwitch(); }
          } else if (/^Refused: payment is required but Stripe billing is switched off/i.test(r.outcome)) { setPaused(true); setOutcome('Joining is paused. Please contact Flavors Culinary Hub | Hyattsville.'); }
          else if (NOT_SET_UP.test(r.outcome)) { setPaused(true); setOutcome(NOT_SET_UP_NOTE); }
          else if (ALREADY.test(r.outcome)) { finish('Your earlier request is already being set up. Opening your account…'); }
          else if (r.outcome.indexOf('Refused') === 0) { setOutcome(r.outcome); }
          else if (/^(Try again|Error)/i.test(r.outcome)) { setOutcome('Please try again in a minute.'); }
          else { finish(NO_PAYMENT_NOTE); }
          return;
        }
        if (tries < POLL_TRIES) { window.setTimeout(pollFree, pollMs); } else { setBusy(false); setOutcome('Your request is still being processed. Press "Send my request" again in a minute.'); }
      }).catch(() => { if (!live.current) { return; } if (tries < POLL_TRIES) { window.setTimeout(pollFree, pollMs); } else { setBusy(false); setOutcome('Your request is still being processed. Press "Send my request" again in a minute.'); } });
    };
    const poll = (): void => {
      tries += 1;
      source.listMyHostRequests().then(rs => {
        if (!live.current) { return; }
        const r: IMyHostRequest | undefined = rs.filter(x => x.requestId === id)[0];
        const url: string | undefined = r ? safeLink(r.link, STRIPE_HOSTS.checkout) : undefined;
        if (url) { navigate(url); return; }
        if (r && (r.outcome || r.link)) {
          const o: string = r.outcome || '';
          // No checkout link and no refusal: the server finished the join without a payment page (test mode, or payment switched off).
          if (ALREADY.test(o)) { finish('Your earlier request is already being set up. Opening your account…'); }
          else if (NOT_SET_UP.test(o)) { setBusy(false); setPaused(true); setOutcome(NOT_SET_UP_NOTE); }
          else if (o && !r.link && !/^(Refused|Try again|Error)/i.test(o)) { finish(/^Test mode/i.test(o) ? 'Test mode: nothing was charged. Opening your account…' : 'Your membership is set up. Opening your account…'); }
          else { setBusy(false); setOutcome(/^(Try again|Error)/i.test(o) ? 'Please try again in a minute.' : o || 'The payment page could not be opened. Please try again.'); }
          return;
        }
        if (tries < POLL_TRIES) { window.setTimeout(poll, pollMs); } else { setBusy(false); setOutcome('Your payment page is still being prepared. Press "Continue to secure payment" again in a minute.'); }
      }).catch(() => { if (!live.current) { return; } if (tries < POLL_TRIES) { window.setTimeout(poll, pollMs); } else { setBusy(false); setOutcome('Your payment page is still being prepared. Press "Continue to secure payment" again in a minute.'); } });
    };
    source.submitHostRequest('Join', toJoinPayload(input, required), id)
      .then(() => { if (live.current) { window.setTimeout(required ? poll : pollFree, pollMs); } })
      .catch((err: Error) => { setBusy(false); setOutcome(err.message); });
  };

  // Before a method is chosen the bank price is used (never a card fee by default).
  const price: number | undefined = plan ? planPriceCents(plan, input.payMethod || 'Bank') : undefined;
  const preview = price !== undefined ? firstPaymentPreview(price, input.collectionDay, props.nowMs ?? Date.now()) : undefined;
  const discount: boolean = props.discountCouponOn === true;
  const resume: string | undefined = mine.data ? pendingLink(mine.data, Date.now()) : undefined;
  const animCls: string = reduced ? s.jnFade : dir === 1 ? s.cwInFwd : s.cwInBack;

  return (
    <section className={`${s.cw} ${s.jn}`} aria-label="Join Flavors Culinary Hub | Hyattsville">
      <header className={s.cwHead}>
        <div>
          <h1>Become a Member</h1>
          <p>Step {step + 1} of {steps.length}: {steps[step]}</p>
        </div>
        <ol className={s.jnRail} aria-hidden="true">
          {steps.map((t, k) => <li key={t} data-state={k < step ? 'done' : k === step ? 'on' : 'todo'}><i>{k < step ? '✓' : k + 1}</i><span>{t}</span></li>)}
        </ol>
      </header>

      {required && resume && step === 0 && !props.onMockPay && (
        <div className={s.jnResume} role="status">
          <span>You already started joining. Your secure payment page is ready.</span>
          <button type="button" className={s.cwYes} onClick={() => navigate(resume)}>Continue to Payment</button>
        </div>
      )}

      <div className={s.cwStage}>
        <div key={step} className={`${s.cwCard} ${animCls}`}>
          {step === 0 && (
            <>
              <span className={s.cwEyebrow}>Choose your plan</span>
              <h3 ref={heading} tabIndex={-1}>Which Plan Fits Your Kitchen Time?</h3>
              <Segmented<PlanGroup> label="Plan type" value={group} onChange={setGroup} items={GROUPS.map(g => ({ key: g, label: g }))} />
              {plans.error && <p className={s.cwErr} role="alert">Plans could not be loaded. {plans.error}</p>}
              {!plans.data && !plans.error && <p className={s.cwHelp} role="status"><WaveLoader />Loading plans…</p>}
              <div className={s.jnPlans} role="radiogroup" aria-label={`${group} plans`}>
                {list.filter(p => p.group === group).map(p => {
                  const on: boolean = p.planId === input.planId;
                  return (
                    <button key={p.planId} type="button" role="radio" aria-checked={on} className={`${s.jnPlan} ${on ? s.jnPlanOn : ''}`} onClick={() => set('planId', p.planId)}>
                      {on && <i className={s.jnCheck} aria-hidden="true">✓</i>}
                      <strong>{p.name}</strong>
                      <b>{p.priceCents !== undefined ? formatPrice(p.priceCents) : 'Price on request'}<small>/month</small></b>
                      <span>{p.monthlyHours !== undefined ? `${p.monthlyHours} hours a month` : 'Hours set by Flavors Culinary Hub | Hyattsville'}</span>
                      {p.extraHourRate !== undefined && <span>Additional Hours ${p.extraHourRate}/h</span>}
                    </button>
                  );
                })}
              </div>
              <p className={s.cwHelp}>Bank payments are at this price; card payments add 3%. Hours reset on the 1st and do not roll over.</p>
              <details className={o.more}>
                <summary>How Joining Works, Fees and Storage Rates</summary>
                <OnboardingInfo group={group === 'Mobile Kitchen' ? 'Mobile Kitchen' : 'Emerging'} steps storage />
              </details>
            </>
          )}
          {step === 1 && (
            <>
              <span className={s.cwEyebrow}>Your business</span>
              <h3 ref={heading} tabIndex={-1}>Tell Us About Your Business</h3>
              <div className={s.cwForm}>
                <label className={s.cwWide}>Business name<input value={input.businessName} maxLength={120} autoComplete="organization" onChange={e => set('businessName', e.target.value)} /></label>
                <label>Contact person<input value={input.contactName} maxLength={120} autoComplete="name" onChange={e => set('contactName', e.target.value)} /></label>
                <label>Phone<input value={input.phone} maxLength={24} type="tel" autoComplete="tel" onChange={e => set('phone', e.target.value)} /></label>
                <label>People on your team<input value={String(input.teamSize)} type="number" min={1} max={50} onChange={e => set('teamSize', Number(e.target.value))} /></label>
              </div>
              <p className={s.cwHelp}>Your account uses the e-mail you signed in with.</p>
            </>
          )}
          {required && step === 2 && (
            <>
              <span className={s.cwEyebrow}>Monthly payment due date</span>
              <h3 ref={heading} tabIndex={-1}>Which Day Each Month Is Your Payment Due?</h3>
              <div className={s.jnDays} role="radiogroup" aria-label="Payment due date">
                {Array.from({ length: 15 }, (_x, k) => k + 1).map(d => (
                  <button key={d} type="button" role="radio" aria-checked={input.collectionDay === d} aria-label={`${ordinal(d)} of the month`} className={`${s.jnDay} ${input.collectionDay === d ? s.jnDayOn : ''}`} onClick={() => set('collectionDay', d)}>{d}</button>
                ))}
              </div>
              {preview && <p className={s.jnDates}>Next payments due: {preview.charges.map(formatDate).join(', ')}</p>}
            </>
          )}
          {!required && step === last && (
            <>
              <span className={s.cwEyebrow}>Review</span>
              <h3 ref={heading} tabIndex={-1}>Check Your Details</h3>
              {plan && (
                <dl className={s.jnSum}>
                  <div><dt>Plan</dt><dd>{plan.name}{plan.monthlyHours !== undefined ? `, ${plan.monthlyHours} h a month` : ''}</dd></div>
                  <div><dt>Business</dt><dd>{input.businessName.trim()}</dd></div>
                  <div><dt>Annual Admin &amp; Technology Fee</dt><dd>{ADMIN_FEE_LINE}</dd></div>
                </dl>
              )}
              <p className={s.jnNote} role="status">{NO_PAYMENT_NOTE} Send your request and {CLIENT_NAME} takes you to onboarding.</p>
            </>
          )}
          {required && step === 3 && (
            <>
              <span className={s.cwEyebrow}>Review and pay</span>
              <h3 ref={heading} tabIndex={-1}>How Would You Like to Pay?</h3>
              <div className={s.jnMethods} role="radiogroup" aria-label="Payment method">
                {(['Bank', 'Card'] as PayMethod[]).map(m => {
                  const c: number | undefined = plan ? planPriceCents(plan, m) : undefined;
                  return (
                    <button key={m} type="button" role="radio" aria-checked={input.payMethod === m} className={`${s.jnPlan} ${input.payMethod === m ? s.jnPlanOn : ''}`} onClick={() => set('payMethod', m)}>
                      {input.payMethod === m && <i className={s.jnCheck} aria-hidden="true">✓</i>}
                      <strong>{m === 'Bank' ? 'Bank Account (ACH)' : 'Card, Apple Pay or Google Pay'}</strong>
                      <b>{c !== undefined ? formatPrice(c) : '-'}<small>/month</small></b>
                      <span>{m === 'Bank' ? 'No processing fee.' : plan && plan.cardPriceCents === plan.priceCents ? 'Fee already included.' : 'Includes a 3% card processing fee.'}</span>
                    </button>
                  );
                })}
              </div>
              {plan && (
                <dl className={s.jnSum}>
                  <div><dt>Plan</dt><dd>{plan.name}{plan.monthlyHours !== undefined ? `, ${plan.monthlyHours} h a month` : ''}</dd></div>
                  <div><dt>Business</dt><dd>{input.businessName.trim()}</dd></div>
                  <div><dt>Monthly Payment Due</dt><dd>{ordinal(input.collectionDay)} of each month</dd></div>
                  <div><dt>Annual Admin &amp; Technology Fee</dt><dd>{ADMIN_FEE_LINE}</dd></div>
                  {input.payMethod === 'Card' && price !== undefined && plan.priceCents !== undefined && price > plan.priceCents && <div><dt>Card Fee (3%)</dt><dd>{formatCents(price - plan.priceCents)} a month</dd></div>}
                  {preview && input.payMethod && discount && <div><dt>Discount (100%)</dt><dd>{`-${formatCents(preview.prorationCents)}`}</dd></div>}
                  {preview && input.payMethod && <div className={s.jnTotal}><dt>Due Today</dt><dd>{formatCents(discount ? 0 : preview.prorationCents)}</dd></div>}
                  {preview && input.payMethod && price !== undefined && <div><dt>Then</dt><dd>{formatCents(price)} on {formatDate(preview.anchorYmd)} and the {ordinal(input.collectionDay)} of every month</dd></div>}
                </dl>
              )}
              {props.onMockPay
                ? <p className={s.jnNote} role="status">{TEST_MODE_NOTE}. The button below takes you straight into Avenue.</p>
                : <>{PAYMENTS_TEST_MODE && <p className={s.testLine} role="note">{TEST_MODE_NOTE}</p>}<p className={s.cwHelp}>Today you pay for the days up to your first payment due date; Stripe shows the exact amount before you confirm. {input.payMethod === 'Card' ? 'The 3% card fee is shown on Stripe\'s page before you pay.' : ''} Payment opens on Stripe&apos;s secure page; Avenue never sees your card or bank details.</p></>}
            </>
          )}

          {shown.length > 0 && <ul className={s.cwErr} role="alert">{shown.map(m => <li key={m}>{m}</li>)}</ul>}
          {busy && !props.onMockPay && <div className={s.jnWait} role="status" aria-live="polite"><WaveLoader /><span>{waitText(waited)}</span></div>}
          {outcome && <p className={(outcome.indexOf('Refused') === 0 ? s.cwErr : s.jnNote)} role="status">{outcome}</p>}
        </div>
      </div>

      <footer className={s.cwNav}>
        <button type="button" className={s.cwSkip} disabled={step === 0 || busy || done} onClick={() => go(step - 1)}>Back</button>
        {done
          ? <button type="button" className={s.cwYes} onClick={props.onJoined}>Continue to Onboarding</button>
          : step < last
          ? <button type="button" className={s.cwYes} onClick={() => go(step + 1)}>Next</button>
          : !required
          ? <button type="button" className={s.cwYes} disabled={busy || paused} onClick={send}>{busy ? <><WaveLoader />Working…</> : outcome && outcome.indexOf('Please try again') === 0 ? 'Retry' : 'Send My Request'}</button>
          : <button type="button" className={s.cwYes} disabled={busy || paused} onClick={send}>{props.onMockPay ? 'Pay and Continue to Avenue' : busy ? <><WaveLoader />Working…</> : 'Continue to Secure Payment'}</button>}
      </footer>
    </section>
  );
}
