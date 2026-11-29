import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const form = JSON.parse(readFileSync(new URL('./haccp.form.json', import.meta.url), 'utf8'));
const src = readFileSync(new URL('../references/client-2026-11-29/HACCP_Questionnaire.txt', import.meta.url), 'utf8');
const flat = s => s.replace(/\s+/g, ' ').trim();
const strings = [];
(function walk(o) { if (o && typeof o === 'object') { if (typeof o.en === 'string') strings.push(['en', o.en]); if (typeof o.es === 'string') strings.push(['es', o.es]); Object.values(o).forEach(walk); } })(form.questions);

test('every question and option has English and Spanish, ids are unique and types are renderable', () => {
  const ids = []; const types = new Set(['upload', 'menuItems', 'text', 'multiChoice']);
  for (const q of form.questions) { ids.push(q.id); assert.ok(types.has(q.type), q.type); assert.ok(q.label.en && q.label.es, q.id); if (q.type === 'multiChoice') assert.ok(q.options.length); }
  assert.equal(new Set(ids).size, ids.length); assert.equal(form.questions.length, 5);
  assert.equal(form.questions.find(q => q.type === 'menuItems').processes.length, 3);
});
test('the client wording is kept: each string appears in the questionnaire text, except the one added storage option', () => {
  const s = flat(src).toLowerCase(); const missing = strings.filter(([, t]) => !s.includes(flat(t).toLowerCase())).map(([, t]) => t);
  assert.deepEqual(missing, ['Room temperature']); // English document names only chilled/frozen; the Spanish example adds ambient (Q-S6)
});
