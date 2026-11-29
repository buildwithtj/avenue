import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDocTypes, NEW_DOC_TYPES, NOT_IN_CLIENT_LIST, EXISTING_ACTIVE } from './doctypes.seed.mjs';

const defs = JSON.parse(readFileSync(new URL('./lists.v2.json', import.meta.url)));
const req = defs.lists.find(l => l.title === 'AvenueRequiredDocTypes');
const rows = buildDocTypes();
const ref = readFileSync(new URL('../references/client-2026-11-29/Flavors_Onboarding_Required_Documents.txt', import.meta.url), 'utf8');

test('13 rows: Section A all members (10), Section B mobile only (3); FSM certificate and card are separate; ID front and back are separate', () => {
  assert.equal(rows.length, 13);
  assert.equal(rows.filter(r => r.fields.Section === 'A').length, 10);
  assert.ok(rows.filter(r => r.fields.Section === 'B').every(r => r.fields.AppliesTo === 'Mobile kitchen only'));
  assert.ok(rows.filter(r => r.fields.Section === 'A').every(r => r.fields.AppliesTo === 'All members'));
  for (const t of ['Food safety manager', 'Food manager card', 'Government ID front', 'Government ID back']) assert.ok(rows.some(r => r.key === t), t);
  assert.equal(new Set(rows.map(r => r.key)).size, 13);
  assert.equal(new Set(rows.map(r => r.fields.SortOrder)).size, 13);
});
test('no CIVICS item and no third-party login anywhere', () => {
  assert.match(ref, /CIVICS/); // the source still has it; we drop it on purpose
  assert.ok(!/civics|login|password/i.test(JSON.stringify(rows)));
});
test('every field and DocType choice exists in lists.v2.json; new types are staged inactive, existing ones keep their value', () => {
  const names = new Set(['Title', ...req.fields.map(f => f.name)]);
  const choices = req.fields.find(f => f.name === 'DocType').choices;
  for (const r of rows) {
    for (const k of Object.keys(r.fields)) assert.ok(names.has(k), `${k} not in schema`);
    assert.ok(choices.includes(r.fields.DocType), `${r.fields.DocType} not a DocType choice`);
    assert.equal(r.fields.Active, !NEW_DOC_TYPES.includes(r.key));
    assert.equal(r.isNew, !EXISTING_ACTIVE.includes(r.key));
  }
  assert.equal(rows.filter(r => r.isNew).length, 8);
});
test('coverage minimums are in the COI help text, copied from the client document', () => {
  const coi = rows.find(r => r.key === 'Liability insurance').fields.HelpText;
  for (const a of ['$2,000,000', '$300,000', '$10,000']) { assert.ok(coi.includes(a)); assert.ok(ref.includes(a)); }
  assert.match(coi, /Additional Insured/);
});
test('the two live types the client list omits are reported, not touched', () => assert.deepEqual(NOT_IN_CLIENT_LIST, ['County food permit', 'Food handler card']));
