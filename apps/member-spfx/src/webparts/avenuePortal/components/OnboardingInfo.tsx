import * as React from 'react';
import { FEES, FSM_COURSES, HIGH_PRIORITY_NOTE, RATE_INCREASE, REQUIREMENTS, STEPS, feesFor, type FeeGroup } from '../../../avenue/onboardingFees';
import { BUNDLE_NOTE, OFFERS } from '../../../avenue/storage';
import { formatPrice } from '../../../avenue/billing';
import o from './OnboardingInfo.module.scss';

export interface IOnboardingInfoProps {
  /** Plan kind chosen on Join or held on Membership; undefined shows both permit fees. */
  group?: FeeGroup;
  /** Show the steps and requirements (Join); Membership shows fees and storage only. */
  steps?: boolean;
  /** Show storage rates. */
  storage?: boolean;
}

/** Fees, steps and storage rates from the client's "New Member Onboarding" document (3 Dec 2026). Information only. */
export default function OnboardingInfo(props: IOnboardingInfoProps): React.ReactElement {
  const fees = props.group ? feesFor(props.group) : FEES;
  return (
    <div className={o.wrap}>
      {props.steps && (
        <>
          <p className={o.lead}>{REQUIREMENTS}</p>
          <ol className={o.steps}>{STEPS.map(x => <li key={x.title}><strong>{x.title}.</strong> {x.text}</li>)}</ol>
        </>
      )}
      <table className={o.table} aria-label="Fees to get started">
        <thead><tr><th scope="col">Fee</th><th scope="col">Amount</th><th scope="col">Paid to</th><th scope="col">When</th></tr></thead>
        <tbody>
          {fees.map(f => (
            <tr key={f.label}><td data-h="Fee">{f.label}</td><td data-h="Amount" className={o.amt}>{formatPrice(f.cents)}</td><td data-h="Paid to">{f.payee}</td><td data-h="When">{f.when}</td></tr>
          ))}
        </tbody>
      </table>
      <p className={o.small}>Avenue&apos;s payment covers your membership only. Fees paid to the county or WSSC are paid to them, not to Flavors.</p>
      {props.group !== 'Mobile Kitchen' && <p className={o.small}>{HIGH_PRIORITY_NOTE}</p>}
      <p className={o.small}>{FSM_COURSES}</p>
      <p className={o.small}><strong>{RATE_INCREASE}</strong></p>
      {props.storage && (
        <>
          <table className={o.table} aria-label="Food storage rates">
            <thead><tr><th scope="col">Food storage (optional)</th><th scope="col">Price</th><th scope="col">Per</th><th scope="col">Note</th></tr></thead>
            <tbody>
              {OFFERS.map(x => <tr key={x.item}><td data-h="Storage">{x.label}</td><td data-h="Price" className={o.amt}>{x.cents !== undefined ? formatPrice(x.cents) : 'On request'}</td><td data-h="Per">{x.per}</td><td data-h="Note">{x.note || ''}</td></tr>)}
            </tbody>
          </table>
          <p className={o.small}>{BUNDLE_NOTE}</p>
        </>
      )}
    </div>
  );
}
