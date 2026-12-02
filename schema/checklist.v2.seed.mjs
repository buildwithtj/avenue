// [PROPOSED] Client checklists of 29 Nov 2026 as seed rows for AvenueChecklistQuestions (needs the columns added in lists.v2.json on 30 Nov,
// not yet on the live site). PURE: builds and validates rows, writes nothing. Data: checklist.v2.data.json, generated from references/client-2026-11-29
// by checklist.v2.build.mjs. Four SEPARATE sets, told apart by ChecklistId; upsert key is QuestionKey (not Kind + SortOrder as in checklist.seed.mjs).
import { readFileSync } from 'node:fs';

export const CHECKLISTS = {
  'member-session': { title: 'Member check-in & food safety (replaces the Entry and Exit lists)', audience: 'Member', kinds: ['Entry', 'Exit'] },
  event: { title: 'Dining-room event arrival & departure', audience: 'Member/Staff', kinds: ['Arrival', 'Departure'] },
  'food-compliance': { title: 'Pre-operation food safety compliance (staff)', audience: 'Staff', kinds: ['Preop'] },
  'kos-daily': { title: 'Kitchen Operations Specialist daily operations (staff)', audience: 'Staff', kinds: ['Shift'] }
};
export const ANSWER_TYPES = ['YesNo', 'PassFailNA', 'Temperature', 'Acknowledge', 'Choice', 'Text', 'CNcNaCos', 'Task', 'TemperatureLog', 'Supply', 'TimeAndChoice'];
export const AUDIENCES = ['Member', 'Staff', 'Both'];
export const MAX_QUESTION = 500;

const data = JSON.parse(readFileSync(new URL('./checklist.v2.data.json', import.meta.url), 'utf8'));

/** All rows for one ChecklistId (or all four), as AvenueChecklistQuestions fields. Rows are staged INACTIVE unless {active:true}. */
export function buildChecklistRows({ checklistId, active = false, facilityId = 'flavors-hyattsville' } = {}) {
  return Object.entries(data).filter(([id]) => !checklistId || id === checklistId).flatMap(([, rows]) => rows.map(r => ({
    key: r.QuestionKey,
    fields: { Title: r.QuestionKey, FacilityId: facilityId, QuestionKey: r.QuestionKey, ChecklistId: r.ChecklistId, Audience: r.Audience, Kind: r.Kind, Part: r.Part, Section: r.Section,
      ItemNo: r.Number, Question: r.Question, SortOrder: r.SortOrder, AnswerType: r.AnswerType, Critical: r.Critical, ...(r.Options ? { Options: JSON.stringify(r.Options) } : {}),
      ...(r.Unit || r.Required || r.Reading || r.NamedItem ? { Extra: JSON.stringify({ unit: r.Unit, required: r.Required, reading: r.Reading, namedItem: r.NamedItem }) } : {}), AppliesWhen: r.AppliesWhen, Active: active }
  })));
}

/** Returns the list of problems (empty = valid). */
export function validateChecklistRows(rows = buildChecklistRows()) {
  const errors = [], keys = new Set(), order = new Set();
  for (const { key, fields: f } of rows) {
    const at = key;
    if (keys.has(key)) errors.push(`${at}: duplicate QuestionKey`); keys.add(key);
    if (!CHECKLISTS[f.ChecklistId]) errors.push(`${at}: unknown ChecklistId`);
    else if (!CHECKLISTS[f.ChecklistId].kinds.includes(f.Kind)) errors.push(`${at}: Kind ${f.Kind} not allowed for ${f.ChecklistId}`);
    if (!AUDIENCES.includes(f.Audience)) errors.push(`${at}: Audience`);
    if (!ANSWER_TYPES.includes(f.AnswerType)) errors.push(`${at}: AnswerType`);
    if (!f.Question || f.Question.length > MAX_QUESTION) errors.push(`${at}: Question empty or over ${MAX_QUESTION}`);
    if (/\b\d{4}\b.*\bcode\b|\bcode\b.*\b\d{4}\b/i.test(f.Question)) errors.push(`${at}: looks like an access code`);
    if (!Number.isInteger(f.SortOrder) || f.SortOrder < 1) errors.push(`${at}: SortOrder`);
    const o = `${f.ChecklistId}|${f.Kind}|${f.SortOrder}`; if (order.has(o)) errors.push(`${at}: SortOrder reused`); order.add(o);
    if (['Choice', 'TimeAndChoice', 'TemperatureLog'].includes(f.AnswerType) && !f.Options) errors.push(`${at}: ${f.AnswerType} needs Options`);
  }
  return errors;
}

export const counts = () => Object.fromEntries(Object.entries(data).map(([id, rows]) => [id, { total: rows.length, critical: rows.filter(r => r.Critical).length,
  byKind: rows.reduce((a, r) => ({ ...a, [r.Kind]: (a[r.Kind] || 0) + 1 }), {}) }]));

// ---- Mode B: no schema change. The member portal (apps/member-spfx/src/avenue/checklistModel.ts) reads structure from the Question text:
// "<part>|<section>|<yn|pf|tf>[+unit]|<c|->|<text>". Only the member Entry/Exit set can use it (Kind must be Entry or Exit, the only columns used exist today).
const PORTAL_TYPE = { YesNo: 'yn', PassFailNA: 'pf', Temperature: 'tf' };
/** Rows for the EXISTING AvenueChecklistQuestions columns (Title, FacilityId, Kind, Question, SortOrder, Active). Upsert by Title (= QuestionKey). */
export function buildPortalRows({ active = false, facilityId = 'flavors-hyattsville' } = {}) {
  return data['member-session'].map(r => {
    const t = PORTAL_TYPE[r.AnswerType], unit = r.Unit ? `+${r.Unit}` : '';
    const part = `Part ${r.Part.split(' ')[0]}`, section = r.Section.replace(' — ', ' ');
    return { key: r.QuestionKey, fields: { Title: r.QuestionKey, FacilityId: facilityId, Kind: r.Kind, Question: `${part}|${section}|${t}${unit}|${r.Critical ? 'c' : '-'}|${r.Question}`, SortOrder: r.SortOrder, Active: active } };
  });
}

// ---- Staff sets for the separate list AvenueStaffChecklistItems proposed in schema/staff-checklists.proposed.json (not on the site, not merged into lists.v2.json).
const STAFF_RESPONSE = { CNcNaCos: 'CNC', Task: 'YesNo', Temperature: 'Temp', TemperatureLog: 'Temp', Supply: 'YesNo', Choice: 'Text', Text: 'Text', TimeAndChoice: 'Text' };
export function buildStaffItemRows({ facilityId = 'flavors-hyattsville', active = false } = {}) {
  return [['kos-daily', 'KOS'], ['food-compliance', 'FoodCompliance']].flatMap(([id, ChecklistKey]) => data[id].map(r => ({
    key: r.QuestionKey,
    fields: { Title: r.QuestionKey, FacilityId: facilityId, ChecklistKey, ItemKey: r.QuestionKey, Section: r.Section, ItemNo: r.Number, Prompt: r.Question, Critical: r.Critical,
      Response: STAFF_RESPONSE[r.AnswerType], SortOrder: r.SortOrder, Active: active }
  })));
}
