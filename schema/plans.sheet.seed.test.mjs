import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlans } from './plans.seed.mjs';
import { SHEET_PLANS, UNPLANNED_LABELS, CONFLICTS } from './plans.sheet.seed.mjs';
import { planKey } from './members.map.mjs';

const live = new Map(buildPlans().map(p => [p.key, p.fields]));

test('12 distinct plans; every one is already an Avenue plan with the same id', () => {
  assert.equal(SHEET_PLANS.length, 12); assert.equal(new Set(SHEET_PLANS.map(p => p.planId)).size, 12);
  for (const p of SHEET_PLANS) { assert.ok(live.has(p.planId), p.planId); assert.equal(planKey(p.label), p.planId, p.label); }
});
test('sheet amounts equal the Avenue price for 10 Legacy-style plans; differences are exactly the flagged conflicts', () => {
  const diffs = SHEET_PLANS.filter(p => live.get(p.planId).PriceCents !== p.dollars[0] * 100).map(p => p.planId).sort();
  assert.deepEqual(diffs, ['emerging-10', 'emerging-20']); // 824 is the card price (list 800), 1100 vs 1400
  assert.equal(live.get('emerging-10').CardPriceCents, 82400);
  const hourDiffs = SHEET_PLANS.filter(p => p.hours.some(h => h !== live.get(p.planId).MonthlyHours)).map(p => p.planId);
  assert.deepEqual(hourDiffs, ['legacy: emerging-10c']);
});
test('Legacy plans stay closed to new members; unplanned labels are not plans', () => {
  for (const p of SHEET_PLANS.filter(p => p.planId.startsWith('legacy'))) assert.equal(live.get(p.planId).OpenToNew, false);
  assert.equal(planKey(UNPLANNED_LABELS[0].label), null);
});
test('every conflict is a question with a "done" statement; no member name or e-mail in the file', () => {
  assert.equal(CONFLICTS.length, 6);
  for (const c of CONFLICTS) assert.ok(c.id && c.issue && c.done);
  assert.ok(!/@/.test(JSON.stringify([SHEET_PLANS, UNPLANNED_LABELS, CONFLICTS])));
});
