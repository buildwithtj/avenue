import test from 'node:test';
import assert from 'node:assert/strict';
import { excelSerialToYmd, parsePermit, parseAmount, planKey, parseSheet, summarise, buildMemberRows } from './members.map.mjs';

test('Excel serials convert (1900 system)', () => {
  assert.equal(excelSerialToYmd(45658), '2025-01-01');
  assert.equal(excelSerialToYmd(46477), '2027-03-31');
  assert.throws(() => excelSerialToYmd(12.5)); assert.throws(() => excelSerialToYmd(0));
});
test('permit cell: serial, m/d/yyyy, suffix kept apart, NEW, blank, junk', () => {
  assert.deepEqual(parsePermit('46387'), { kind: 'date', ymd: '2026-12-31' });
  assert.deepEqual(parsePermit('9/30/2027-FCH'), { kind: 'date', ymd: '2027-09-30', suffix: 'FCH' });
  assert.deepEqual(parsePermit('2/31/2027'), { kind: 'unparsed' });
  assert.deepEqual([parsePermit('NEW').kind, parsePermit('').kind, parsePermit(undefined).kind, parsePermit('soon').kind], ['new', 'blank', 'blank', 'unparsed']);
});
test('amount: plain number only, notes are flagged not guessed', () => {
  assert.deepEqual(parseAmount('424'), { dollars: 424 });
  assert.deepEqual(parseAmount('575.50* $424 + $135 monthly storage'), { flagged: true });
});
test('sheet labels map to the existing plan ids, spacing and punctuation ignored; unknown label is null', () => {
  assert.equal(planKey('Legacy: Launch'), 'legacy-launch');
  assert.equal(planKey('Legacy- Mobile Kitchen- 10A'), 'legacy-mobile kitchen -10a');
  assert.equal(planKey('Legacy: Emerging-10C'), 'legacy: emerging-10c');
  assert.equal(planKey('Emerging-20'), 'emerging-20');
  assert.equal(planKey('New Owner'), null);
});
const SHEET = ['## x', 'A=1 | B=New Owner | C=Catering | D=P One | E=Co One | G=2000 | H=NEW', 'A=2 | B=Legacy: Launch | C=Food Truck | D=P Two | E=Co Two - double billing | F=5 | G=424 | H=46477',
  'A=3 | B=Emerging-10 | C=Catering | D=P Three | E=Co Three | F=10 | G=824 | H=9/30/2027-FCH', 'A=4 | B=Emerging-10 | C=Catering | D=P Four | E=Co Four | F=10 | G=824 | H='].join('\n');
test('summary is aggregate only and notices the missing e-mail column', () => {
  const s = summarise(parseSheet(SHEET));
  assert.equal(s.members, 4); assert.equal(s.emailColumn, false); assert.deepEqual(s.unmatchedLabels, ['New Owner']);
  assert.deepEqual(s.permit, { date: 2, new: 1, blank: 1, unparsed: 0, withSuffix: 1 });
  assert.ok(!/P One|Co Two/.test(JSON.stringify(s)));
});
test('member rows: skips rows without e-mail, plan or with duplicates; derives Mobile; no invitation fields', () => {
  const r = buildMemberRows(parseSheet(SHEET), { 1: 'a@example.invalid', 2: 'B@Example.invalid', 3: 'b@example.invalid', 4: 'not-an-email' });
  assert.deepEqual(r.skipped.map(x => [x.n, x.why]), [['1', 'no plan decided'], ['3', 'duplicate e-mail'], ['4', 'no valid e-mail']]);
  assert.equal(r.members.length, 1);
  const m = r.members[0];
  assert.equal(m.fields.MemberId, 'b@example.invalid'); assert.equal(m.fields.Mobile, true); assert.equal(m.review, true); assert.equal(m.fields.PlanId, 'legacy-launch');
  assert.equal(r.permits[0].fields.ExpiryDate, '2027-03-31'); assert.equal(r.permits[0].fields.Verified, false);
  assert.ok(!('CollectionDay' in m.fields) && !('StripeCustomerId' in m.fields));
});
