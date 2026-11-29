// Distinct plan definitions read from the client's member sheet "Current Members" (Dec 2026 base amounts), 29 Nov 2026. NO member data: one row per plan label.
// Derived by `node schema/members.map.mjs <sheet>`; static here so the repo holds no member sheet. Dollars are the sheet's December base amount per month.
// Every Legacy plan is OpenToNew = false (as in plans.seed.mjs). `hours` lists every value the sheet shows for the label; more than one value is a conflict (Q-S3).
export const SHEET_PLANS = [
  { planId: 'legacy-launch', label: 'Legacy: Launch', hours: [5], dollars: [424] },
  { planId: 'legacy: emerging-10a', label: 'Legacy: Emerging-10A', hours: [10], dollars: [742] },
  { planId: 'legacy: emerging-10b', label: 'Legacy: Emerging-10B', hours: [10], dollars: [515] },
  { planId: 'legacy: emerging-10c', label: 'Legacy: Emerging-10C', hours: [5, 10], dollars: [530] },
  { planId: 'legacy: emerging-10d', label: 'Legacy: Emerging-10D', hours: [10], dollars: [721] },
  { planId: 'legacy: emerging-10e', label: 'Legacy: Emerging-10E', hours: [10], dollars: [550] },
  { planId: 'legacy-mobile kitchen -10a', label: 'Legacy- Mobile Kitchen- 10A', hours: [10], dollars: [550] },
  { planId: 'legacy-mobile kitchen -10b', label: 'Legacy- Mobile Kitchen- 10B', hours: [10], dollars: [636] },
  { planId: 'legacy-mobile kitchen -10c', label: 'Legacy- Mobile Kitchen- 10C', hours: [10], dollars: [530] },
  { planId: 'legacy-mobile kitchen -10d', label: 'Legacy- Mobile Kitchen- 10D', hours: [10], dollars: [515] },
  { planId: 'emerging-10', label: 'Emerging-10', hours: [10], dollars: [824] },
  { planId: 'emerging-20', label: 'Emerging-20', hours: [20], dollars: [1100] }
];
/** A label with no plan definition in Avenue and no hours: not seeded, a question (Q-S4). */
export const UNPLANNED_LABELS = [{ label: 'New Owner', hours: [], dollars: [2000] }];

/** Questions, never rules: each says what the sheet shows and what we did NOT do. */
export const CONFLICTS = [
  { id: 'Q-S3', plan: 'legacy: emerging-10c', issue: 'The label shows 10 hours for two members and 5 for one, at the same amount.', done: 'Plan keeps 10 hours (the Avenue plan table). The 5-hour member is not changed; ask whether that member has 5 hours.' },
  { id: 'Q-S3b', plan: 'emerging-20', issue: 'Sheet amount (1,100) is below the Emerging-20 list price in Avenue (1,400) and equals the Mobile Kitchen-20 price.', done: 'Plan not changed. Ask which price applies to that member (special rate, wrong plan label, or typo).' },
  { id: 'Q-S3c', plan: 'emerging-10', issue: 'Sheet amount (824) is 800 + 3 %, i.e. the card price, while other rows are list prices.', done: 'Plan not changed. Ask whether the sheet column is card price for current plans and list price for Legacy.' },
  { id: 'Q-S3d', plan: 'legacy-launch', issue: 'One Launch member is noted "$424 + $135 monthly storage" (one amount cell with text).', done: 'No storage plan or add-on invented. Ask whether storage is a recurring add-on and how it is billed.' },
  { id: 'Q-S3e', plan: 'legacy: emerging-10e', issue: 'One row is noted "double billing for Nov & December".', done: 'No billing rule invented. Ask what is owed and whether it is a one-off.' },
  { id: 'Q-S4', plan: '(New Owner)', issue: 'One member row has the label "New Owner", 2,000 per month, no hours and a permit marked NEW; no such plan exists in Avenue.', done: 'No plan created. Ask what the label means before that member can be imported.' }
];
