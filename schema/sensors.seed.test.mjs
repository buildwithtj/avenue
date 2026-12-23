import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSensors } from './sensors.seed.mjs';

const schema = JSON.parse(readFileSync(new URL('./lists.v2.json', import.meta.url)));
const list = schema.lists.find(l => l.title === 'AvenueSensors');
const rows = buildSensors();

test('8 sensors, unique Swift ids and names, fields exist in the schema', () => {
  assert.equal(rows.length, 8);
  assert.equal(new Set(rows.map(r => r.key)).size, 8);
  assert.equal(new Set(rows.map(r => r.fields.UnitName)).size, 8, 'the two Complimentary Refrigerator units must not share a name');
  const names = new Set(['Title', ...list.fields.map(f => f.name)]);
  for (const r of rows) for (const k of Object.keys(r.fields)) assert.ok(names.has(k), `${k} not in schema`);
});

test('ranges: fridges 32-41 F, freezers -20-0 F, the two offline units keep the sheet range', () => {
  for (const { key, fields: f } of rows) assert.deepEqual([f.MinF, f.MaxF], ['A00L4N', 'A00JP7'].includes(key) ? [36, 40] : f.UnitType === 'Fridge' ? [32, 41] : [-20, 0]);
  assert.deepEqual(rows.filter(r => r.fields.UnitType === 'Freezer').map(r => r.key), ['A00JN6', 'A00JRF']);
});
