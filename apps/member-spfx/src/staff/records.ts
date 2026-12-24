// The record editor: any list row as form text, checked and turned back into SharePoint values (the generated editors of gen_crud.py).
import { SCHEMA, type ListName } from './schema.generated';
import type { IFieldMeta, IListMeta, IRow } from './types';
import { dayOf, toUtc } from './format';

export type RecordForm = Record<string, string | boolean>;
export type AnyRow = IRow & Record<string, unknown>;
/** The two libraries: a file has to be uploaded, so no row can be started here. */
export const LIBRARIES: ListName[] = ['AvenueDocumentFiles', 'AvenueSupportFiles'];
export const EDITABLE: ListName[] = (Object.keys(SCHEMA) as ListName[]).filter(l => !!SCHEMA[l].label);
export const metaOf = (l: ListName): IListMeta => SCHEMA[l];
/** The columns shown, the title first. The facility is set by the portal. */
export function fieldsOf(l: ListName): IFieldMeta[] {
  const m: IListMeta = SCHEMA[l]; const f: IFieldMeta[] = m.fields.filter(x => x.name !== 'FacilityId');
  return f.some(x => x.name === 'Title') ? f : [{ name: 'Title', label: m.titleLabel === 'Title' ? 'Title' : m.titleLabel, kind: 'text' as const, required: m.key === 'Title' }].concat(f as never[]);
}
const hm = (iso: string): string => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit' }).replace(/^24/, '00');
/** An empty BookableByMembers means yes: the portal offers the unit, so the switch must not say no. */
const asText = (f: IFieldMeta, v: unknown): string | boolean => (f.kind === 'bool' ? (f.name === 'BookableByMembers' ? v !== false : !!v) : v === null || v === undefined ? '' : f.kind === 'date' ? (/T00:00:00Z?$/.test(String(v)) ? String(v).slice(0, 10) : dayOf(String(v))) : f.kind === 'datetime' ? `${dayOf(String(v))}T${hm(String(v))}` : String(v));
export function formOf(l: ListName, row?: AnyRow): RecordForm {
  const r: RecordForm = {}; fieldsOf(l).forEach(f => { r[f.name] = row ? asText(f, row[f.name]) : f.name === 'Active' || f.name === 'BookableByMembers' ? true : f.kind === 'bool' ? false : ''; }); return r;
}
/** What is wrong, by column. A new or changed key has to be the only one. */
export function problemsOf(l: ListName, form: RecordForm, rows: AnyRow[], id?: number): Record<string, string> {
  const e: Record<string, string> = {}; const key: string = SCHEMA[l].key || 'Title';
  fieldsOf(l).forEach(f => {
    const v: string = typeof form[f.name] === 'string' ? (form[f.name] as string).trim() : '';
    if (f.kind === 'bool') { return; }
    if (!v) { if (f.required) { e[f.name] = `Enter ${f.label.toLowerCase()}.`; } return; }
    if (f.kind === 'number' && !isFinite(Number(v))) { e[f.name] = 'Enter a number.'; }
    if (f.kind === 'text' && v.length > 255) { e[f.name] = 'Use 255 characters or fewer.'; }
    if ((f.kind === 'date' && !/^\d{4}-\d\d-\d\d$/.test(v)) || (f.kind === 'datetime' && !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v))) { e[f.name] = 'Enter a date.'; }
  });
  const k: string = String(form[key] || '').trim().toLowerCase();
  if (k && !e[key] && rows.some(r => r.Id !== id && String(r[key] || '').toLowerCase() === k) && key !== 'Title') { e[key] = 'A row with this ID already exists.'; }
  return e;
}
/** The columns to write: all of them for a new row, only the changed ones for an old one. */
export function valuesOf(l: ListName, form: RecordForm, row?: AnyRow): Record<string, unknown> {
  const old: RecordForm = formOf(l, row); const out: Record<string, unknown> = {}; const key: string = SCHEMA[l].key || 'Title';
  fieldsOf(l).forEach(f => {
    const v: string | boolean = form[f.name]; if (row && v === old[f.name]) { return; }
    const s: string = typeof v === 'string' ? (f.kind === 'note' ? v : v.trim()) : '';
    out[f.name] = f.kind === 'bool' ? !!v : !s ? null : f.kind === 'number' ? Number(s) : f.kind === 'date' ? `${s}T12:00:00Z` : f.kind === 'datetime' ? toUtc(s.slice(0, 10), s.slice(11, 16)) : s;
  });
  if (!row && !out.Title) { out.Title = String(form[key] || '').trim().slice(0, 255) || null; }
  return out;
}
export const keyOf = (l: ListName, r: AnyRow): string => String(r[SCHEMA[l].key || 'Title'] || r.Title || '');
export const nameOf = (l: ListName, r: AnyRow): string => String((SCHEMA[l].name && r[SCHEMA[l].name as string]) || keyOf(l, r) || `Row ${r.Id}`);
/** Test and sample rows: the only ones that can be deleted from a critical list. */
export const isTest = (l: ListName, r: AnyRow): boolean => [keyOf(l, r), String(r.Title || '')].some(x => /^(gaptest-|demo-)/i.test(x));
export const canDelete = (l: ListName, r: AnyRow): boolean => !SCHEMA[l].critical || isTest(l, r);
