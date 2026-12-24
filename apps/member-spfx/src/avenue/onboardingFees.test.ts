import { CUSTOM_RULE, FEES, feesFor, isCustomPlan, STEPS } from './onboardingFees';

describe('New Member Onboarding (client document, 3 Dec 2026)', () => {
  it('lists every fee with its amount, payee and timing exactly as the document states', () => {
    expect(FEES.map(f => [f.label, f.cents, f.payee])).toEqual([
      ['Annual Membership Admin & Technology Fee', 50000, 'Flavors Culinary Hub | Hyattsville'],
      ['HACCP Development Fee', 50000, 'Flavors Culinary Hub | Hyattsville'],
      ['Prince George\'s County Annual Permit Fee (Food Service Facility Mobile Unit)', 50820, 'Prince George\'s County'],
      ['Prince George\'s County Annual Permit Fee (High-Priority Food Service Facility)', 100300, 'Prince George\'s County'],
      ['Food Service Manager\'s Card', 15300, 'Prince George\'s County'],
      ['Fats, Oils, and Grease (FOG) Fee', 22000, 'WSSC']
    ]);
  });
  it('shows the mobile permit fee to mobile members and the high-priority fee to kitchen members', () => {
    expect(feesFor('Mobile Kitchen').map(f => f.cents)).toEqual([50000, 50000, 50820, 15300, 22000]);
    expect(feesFor('Emerging').map(f => f.cents)).toEqual([50000, 50000, 100300, 15300, 22000]);
    expect(feesFor(undefined)).toHaveLength(6);
  });
  it('keeps the document\'s order of steps and the custom plan\'s overage rule', () => {
    expect(STEPS.map(s => s.title)).toEqual(['Step 1: Membership and Fees', 'Step 2: Documents']);
    expect(CUSTOM_RULE).toBe('Additional hours are added at $75/hr or you may scale up to the next tier, whichever is less expensive.');
    expect(isCustomPlan('custom emerging-15')).toBe(true);
    expect(isCustomPlan('emerging-10', 'Emerging-10')).toBe(false);
  });
});
