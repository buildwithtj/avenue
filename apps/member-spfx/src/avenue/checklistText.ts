// The checklist's member-facing document text, read from AvenueChecklistQuestions (Kind Entry rows in the special sections below, same
// `PART|Section|type|c|text` encoding, type ack) with the bundled copy in checklistDoc.ts as FALLBACK ONLY (developer, 8 Dec 2026:
// nothing member-facing stays hard-coded). Rows are Kind Entry whichever screen shows them: Exit rows are all asked as items and
// Wellness rows are all asked as questions. readSource.listChecklistQuestions() calls setChecklistText() on every read, so every
// screen sees the same text. Format and ranges: docs/DATA_AND_ACCESS.md section 5.
//
// Keyed sections put their key in the FIRST field (PART): a part ("PART 1") or a section code ("1C"). A row present with blank text
// blanks that field on purpose (the bundled text returns only when there is no active row).

import type { IChecklistQuestion } from './contracts';
import { parseQuestion } from './checklistModel';
import { CLIENT_NAME } from './copy';
import {
  ATTEST, ATTEST_LEAD, ATTEST_TITLE, FACE_CHOICES, PARTS, PROTOCOL, RECORD_NOTE, SECTIONS, WELCOME_TEXT, WELCOME_TITLE, WELLNESS_FACES,
  type IPartDoc, type ISectionDoc
} from './checklistDoc';

export const TX: Record<string, string> = {
  welcomeTitle: 'Welcome Title', welcomeText: 'Welcome Text', names: 'Wellness Names', faces: 'Wellness Faces',
  partTitle: 'Part Title', partNote: 'Part Note', partWarn: 'Part Warning', secNote: 'Section Note', secWarn: 'Section Warning',
  protocolTitle: 'Protocol Title', protocolLines: 'Protocol Lines', attestTitle: 'Attestation Title', attestLead: 'Attestation Lead',
  attest: 'Attestation', record: 'Record Note'
};
/** Every special section here is document text, never an item. */
export const TEXT_SECTIONS: string[] = Object.keys(TX).map(k => TX[k].toLowerCase());

export interface IChecklistText {
  welcomeTitle: string; welcomeText: string;
  /** The three Wellness names (stored as the answer labels) and the face choices (stored value + shown face). */
  faceNames: string[]; faces: { value: string; face: string }[];
  protocol: { title: string; lines: string[] };
  attestTitle: string; attestLead: string; attest: string[]; recordNote: string;
  part: (part: string) => IPartDoc | undefined;
  section: (title: string) => ISectionDoc;
}

export function buildText(rows: IChecklistQuestion[]): IChecklistText {
  const parsed = rows.filter(q => q.kind === 'Entry').sort((a, b) => a.order - b.order || a.id - b.id).map(parseQuestion).filter(p => p.structured);
  const pick = (sec: string): typeof parsed => parsed.filter(p => p.section.trim().toLowerCase() === sec.toLowerCase());
  const lines = (sec: string, fb: string[]): string[] => { const r = pick(sec); return r.length ? r.map(p => p.text).filter(Boolean) : fb; };
  const one = (sec: string, fb: string): string => { const r = pick(sec); return r.length ? r[0].text : fb; };
  const keyed = (sec: string, key: string, fb: string | undefined): string | undefined => {
    const r = pick(sec).filter(p => p.part.trim().toUpperCase() === key.toUpperCase());
    return r.length ? r.map(p => p.text).join(' ') : fb;
  };
  const faces = pick(TX.faces).map(p => { const i: number = p.text.indexOf('|'); return i < 0 ? { value: p.text, face: p.text } : { value: p.text.slice(0, i).trim(), face: p.text.slice(i + 1).trim() }; }).filter(f => f.value);
  return {
    welcomeTitle: one(TX.welcomeTitle, WELCOME_TITLE), welcomeText: one(TX.welcomeText, WELCOME_TEXT),
    faceNames: lines(TX.names, WELLNESS_FACES), faces: faces.length ? faces : FACE_CHOICES,
    protocol: { title: one(TX.protocolTitle, PROTOCOL.title), lines: lines(TX.protocolLines, PROTOCOL.lines) },
    attestTitle: one(TX.attestTitle, ATTEST_TITLE), attestLead: one(TX.attestLead, ATTEST_LEAD), attest: lines(TX.attest, ATTEST), recordNote: one(TX.record, RECORD_NOTE),
    part: (part: string): IPartDoc | undefined => {
      const k: string = part.trim().toUpperCase();
      const fb: IPartDoc | undefined = PARTS[k];
      const title: string | undefined = keyed(TX.partTitle, k, fb && fb.title);
      return title === undefined ? undefined : { title, note: keyed(TX.partNote, k, fb && fb.note) || '', warn: keyed(TX.partWarn, k, fb && fb.warn) || undefined };
    },
    section: (title: string): ISectionDoc => {
      const m: RegExpExecArray | null = /^(\d[A-H])\s/.exec(title.trim());
      const k: string = m ? m[1] : '';
      const fb: ISectionDoc = SECTIONS[k] || {};
      return { note: (k && keyed(TX.secNote, k, fb.note)) || undefined, warn: (k && keyed(TX.secWarn, k, fb.warn)) || undefined, lastPerson: fb.lastPerson };
    }
  };
}

let current: IChecklistText = buildText([]);
/** Called by the reader with every active question row; the text of the screens follows the list. */
export const setChecklistText = (rows: IChecklistQuestion[]): void => { current = buildText(rows); };
export const checklistText = (): IChecklistText => current;

/**
 * Display only (client 24 Dec 2026: "always use the full client name"): list rows still hold the old short name. Never use it on a
 * stored answer, a key or a comparison.
 */
export const withClientName = (t: string): string => t
  .replace(/the Flavor[s] shared commercial kitchen/g, CLIENT_NAME)
  .replace(/(^|[^A-Za-z_])Flavor[s](?![A-Za-z_]| Culinary Hub|, LLC)/g, `$1${CLIENT_NAME}`);
