import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { buildChecklistRows, validateChecklistRows, counts, CHECKLISTS } from './checklist.v2.seed.mjs';
import { build } from './checklist.v2.build.mjs';

const defs = JSON.parse(readFileSync(new URL('./lists.v2.json', import.meta.url)));
const list = defs.lists.find(l => l.title === 'AvenueChecklistQuestions');
const REF = new URL('../references/client-2026-11-29/', import.meta.url);
const all = buildChecklistRows();
const of = id => all.filter(r => r.fields.ChecklistId === id);

test('counts per set match the client documents (105 / 49 / 71 / 70)', () => {
  const c = counts();
  assert.deepEqual(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.total])), { 'member-session': 105, event: 49, 'food-compliance': 71, 'kos-daily': 70 });
  assert.equal(c['member-session'].critical, 44); assert.equal(c['food-compliance'].critical, 42); assert.equal(c['kos-daily'].critical, 5);
  assert.deepEqual(c['member-session'].byKind, { Entry: 70, Exit: 35 });
});
test('data file is current: rebuilding from references/ gives the same rows', { skip: !existsSync(new URL('Flavors_Event_Arrival_Departure_Checklist.txt', REF)) }, () => {
  assert.deepEqual(build(), JSON.parse(readFileSync(new URL('./checklist.v2.data.json', import.meta.url), 'utf8')));
});
test('all rows validate; keys unique; every field exists in lists.v2.json; Kind choices include the new kinds', () => {
  assert.deepEqual(validateChecklistRows(), []);
  const names = new Set(['Title', ...list.fields.map(f => f.name)]);
  for (const r of all) for (const k of Object.keys(r.fields)) assert.ok(names.has(k), `${k} not in schema`);
  const kinds = list.fields.find(f => f.name === 'Kind').choices;
  for (const id of Object.keys(CHECKLISTS)) for (const k of CHECKLISTS[id].kinds) assert.ok(kinds.includes(k), k);
  assert.ok(list.fields.find(f => f.name === 'QuestionKey').unique);
});
test('member rule: Part 1 and 2 are Entry, Part 3 is Exit; numbers 1..105 in order; last-person and HACCP sections are conditional', () => {
  const m = of('member-session');
  assert.deepEqual(m.map(r => Number(r.fields.ItemNo)), Array.from({ length: 105 }, (_, i) => i + 1));
  for (const r of m) assert.equal(r.fields.Kind, Number(r.fields.ItemNo) <= 70 ? 'Entry' : 'Exit', r.key);
  assert.deepEqual(m.filter(r => r.fields.AppliesWhen === 'last-person-on-site').map(r => r.fields.ItemNo), ['100', '101', '102', '103']);
  assert.deepEqual(m.filter(r => r.fields.AppliesWhen === 'haccp-plan-required').map(r => r.fields.ItemNo), ['60', '61', '62', '63']);
  assert.ok(m.find(r => r.fields.ItemNo === '54').fields.Extra.includes('"ppm"') && m.find(r => r.fields.ItemNo === '28').fields.AnswerType === 'Temperature');
});
test('text is the client\'s: every question appears in the source text (minus the CRITICAL marker and the keypad code)', { skip: !existsSync(new URL('Flavors_Event_Arrival_Departure_Checklist.txt', REF)) }, () => {
  const src = f => readFileSync(new URL(f, REF), 'utf8').replace(/\s+/g, ' ');
  const files = { 'member-session': 'Flavors_Member_CheckIn_Food_Safety_Checklist_replaced_entry_and_exit_.txt', 'food-compliance': 'Flavors_Food_Compliance_Checklist.txt', 'kos-daily': 'Flavors_KOS_Daily_Operations_Checklist.txt', event: 'Flavors_Event_Arrival_Departure_Checklist.txt' };
  const bad = [];
  for (const r of all) {
    if (['Choice', 'Text', 'TimeAndChoice'].includes(r.fields.AnswerType) || /keypad code/.test(r.fields.Question) || r.key.startsWith('ev-H')) continue;
    const q = r.fields.Question.replace(/\s+/g, ' ').replace(/ \(name the item\)$/, '');
    if (!src(files[r.fields.ChecklistId]).includes(q.split(' _')[0])) bad.push(r.key);
  }
  assert.deepEqual(bad, []);
});
test('no access code or secret in any seeded text (the client\'s keypad code is replaced)', () => {
  assert.ok(!/access code\D{0,40}\d{3,}/i.test(JSON.stringify(all)));
  assert.equal(all.filter(r => /keypad code/.test(r.fields.Question)).length, 2);
});
test('rows are staged inactive by default; event and staff kinds are not ones the live portal reads', () => {
  assert.ok(all.every(r => r.fields.Active === false));
  assert.ok(buildChecklistRows({ active: true }).every(r => r.fields.Active === true));
  const live = new Set(['Entry', 'Exit', 'Wellness']);
  for (const id of ['event', 'food-compliance', 'kos-daily']) assert.ok(of(id).every(r => !live.has(r.fields.Kind)), id);
});
test('event set: Arrival A-C, Departure E-H; attendant-only items are Staff; B-9 offers the two alcohol statements', () => {
  const e = of('event');
  assert.deepEqual([...new Set(e.filter(r => r.fields.Kind === 'Arrival').map(r => r.fields.Section[0]))], ['A', 'B', 'C']);
  assert.deepEqual([...new Set(e.filter(r => r.fields.Kind === 'Departure').map(r => r.fields.Section[0]))], ['E', 'F', 'G', 'H']);
  assert.ok(e.filter(r => r.fields.Section.startsWith('F')).every(r => r.fields.Audience === 'Staff'));
  assert.equal(JSON.parse(e.find(r => r.key === 'ev-B-9').fields.Options).length, 2);
});
test('staff sets: Audience Staff; KOS path items carry their condition; temperature logs list the three intervals', () => {
  for (const id of ['food-compliance', 'kos-daily']) assert.ok(of(id).every(r => r.fields.Audience === 'Staff'));
  const k = of('kos-daily');
  assert.equal(k.filter(r => r.fields.AppliesWhen === 'kos-last-person').length, 9);
  assert.equal(k.filter(r => r.fields.AppliesWhen === 'members-remaining').length, 3);
  assert.deepEqual(JSON.parse(k.find(r => r.fields.AnswerType === 'TemperatureLog').fields.Options), ['Opening', 'Midday', 'Closing']);
  assert.equal(of('food-compliance').filter(r => r.fields.AnswerType === 'Temperature').length, 11);
});
test('validator rejects a bad row', () => {
  const bad = structuredClone(all.slice(0, 2)); bad[1].key = bad[0].key; bad[0].fields.Kind = 'Arrival'; bad[1].fields.Audience = 'x';
  assert.ok(validateChecklistRows(bad).length >= 3);
});

import { buildPortalRows, buildStaffItemRows } from './checklist.v2.seed.mjs';
const META = /^([^|]{1,40})\|([^|]{1,80})\|(yn|pf|tf)(?:\+([^|]{1,6}))?\|(c|-)\|([\s\S]+)$/; // copy of apps/member-spfx/src/avenue/checklistModel.ts

test('mode B (no schema change): 105 member rows use only existing columns and parse with the portal\'s own pattern', () => {
  const rows = buildPortalRows(), oldCols = new Set(['Title', ...list.fields.filter(f => ['FacilityId', 'Kind', 'Question', 'SortOrder', 'Active'].includes(f.name)).map(f => f.name)]);
  assert.equal(rows.length, 105);
  for (const r of rows) {
    assert.deepEqual(Object.keys(r.fields).sort(), [...oldCols].sort());
    const m = META.exec(r.fields.Question); assert.ok(m, r.key);
    assert.ok(['Entry', 'Exit'].includes(r.fields.Kind)); assert.equal(r.fields.Active, false);
  }
  const q = n => META.exec(rows[n - 1].fields.Question);
  assert.deepEqual([q(3)[3], q(3)[5], q(28)[3], q(28)[4], q(54)[3], q(54)[4], q(11)[3]], ['yn', 'c', 'tf', '°F', 'pf', 'ppm', 'pf']);
  assert.equal(q(1)[1], 'Part 1'); assert.equal(rows.filter(r => META.exec(r.fields.Question)[5] === 'c').length, 44);
});
test('staff items for AvenueStaffChecklistItems: 141 rows, fields and Response values exist in the proposal', () => {
  const p = JSON.parse(readFileSync(new URL('./staff-checklists.proposed.json', import.meta.url))).lists.find(l => l.title === 'AvenueStaffChecklistItems');
  const rows = buildStaffItemRows(), names = new Set(['Title', ...p.fields.map(f => f.name)]);
  assert.equal(rows.length, 141); assert.equal(new Set(rows.map(r => r.fields.ItemKey)).size, 141);
  for (const r of rows) { for (const k of Object.keys(r.fields)) assert.ok(names.has(k), k); assert.ok(p.fields.find(f => f.name === 'Response').choices.includes(r.fields.Response), r.key); }
  assert.deepEqual([...new Set(rows.map(r => r.fields.ChecklistKey))], ['KOS', 'FoodCompliance']);
});
