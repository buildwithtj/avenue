// Required documents for a new member: the client's "New Member Onboarding: Required Documents Checklist" (29 Nov 2026; same on
// 3 Dec 2026). Labels are the document's own titles (developer, 3 Dec).
// Section A is for every member, Section B only for food truck, trailer and mobile food service members. Left out on purpose
// (developer decision): item 6, the CIVICS account and login (no logins are collected in Avenue).
// The two duplicate lines in the document (items 8 and 9 repeat the FSM certificate and card) are shown once each.

import type { DocType, IMyMembership } from './contracts';
import { wizardSteps } from './compliance';

export type OnbSection = 'A' | 'B';

export interface IOnbDoc {
  key: string;
  type: DocType;
  section: OnbSection;
  label: string;
  /** Plain words for the member: what to send. */
  help: string;
  /** No expiry date on this kind of file: the upload form does not ask for dates (see NO_EXPIRY). */
  noExpiry?: boolean;
  /** Opens the HACCP form instead of a file upload. */
  haccp?: boolean;
  /** The minimum coverage table (COI). */
  coverage?: boolean;
}

/** [PROPOSED] AvenueDocumentSubmissions requires issue and expiry dates; a file with no expiry is sent as issued today, expiring on this date. */
export const NO_EXPIRY: string = '2099-12-31';

export const COI_COVERAGE: { type: string; limit: string }[] = [
  { type: 'Each Occurrence — Bodily Injury & Property Damage', limit: '$2,000,000' },
  { type: 'Personal and Advertising Injury', limit: '$2,000,000' },
  { type: 'General Aggregate', limit: '$2,000,000' },
  { type: 'Products / Completed Operations Aggregate', limit: '$2,000,000' },
  { type: 'Fire Damage Legal Liability', limit: '$300,000' },
  { type: 'Medical Payments (any one person)', limit: '$10,000' }
];

export const ONB_DOCS: IOnbDoc[] = [
  { key: 'dl-front', type: 'Government ID front', section: 'A', label: 'Government-Issued Photo ID — Driver\'s License (Front)', help: 'Upload a clear photo or scan of the FRONT of your driver\'s license or government-issued photo ID. Both front and back are required. Partial submissions will not be accepted.' },
  { key: 'dl-back', type: 'Government ID back', section: 'A', label: 'Government-Issued Photo ID — Driver\'s License (Back)', help: 'Upload a clear photo or scan of the BACK of your driver\'s license or government-issued photo ID.' },
  { key: 'wc', type: 'Workers comp or waiver', section: 'A', label: 'Worker\'s Compensation — Exclusion Certificate OR Certificate of Compliance', help: 'Send ONE of two. Option A (sole proprietors and exempt operators): the Certificate of Exemption or Exclusion from the Maryland Workers\' Compensation Commission portal. Option B (active policy): the Certificate of Compliance from your insurance carrier. Activation does not proceed until this is verified.' },
  { key: 'fsm-cert', type: 'Food safety manager', section: 'A', label: 'Food Service Manager (FSM) Certificate', help: 'Your FSM certificate. The certificate and the card are two separate uploads and both are required. If you do not have one yet, tell the Flavors Culinary Hub | Hyattsville Admin Team before you apply.' },
  { key: 'fsm-card', type: 'Food manager card', section: 'A', label: 'Food Service Manager (FSM) Card', help: 'The FSM card issued by the local health department. If you have finished your course but have no card yet, tell the Flavors Culinary Hub | Hyattsville Admin Team.' },
  { key: 'good-standing', type: 'MD good standing', section: 'A', label: 'Good Standing Screenshot — MD Business Express', help: 'Search for your registered business, then send a clear screenshot showing the business name, the entity ID and "Good Standing". Your business must be in Good Standing with the State of Maryland.' },
  { key: 'coi', type: 'Liability insurance', section: 'A', coverage: true, label: 'Business Insurance — Certificate of Insurance (COI) with Flavors, LLC as Additional Insured', help: 'Flavors, LLC must be listed as Additional Insured. A COI without that, or below the minimum coverage, is rejected.' },
  { key: 'haccp', type: 'HACCP questionnaire', section: 'A', haccp: true, noExpiry: true, label: 'Completed HACCP Intake Questionnaire', help: 'Fill it in here. It is saved and sent to Flavors Culinary Hub | Hyattsville for you.' },
  { key: 'logo', type: 'Business logo', section: 'A', noExpiry: true, label: 'Business Logo', help: 'Your logo as an image or PDF.' },
  { key: 'menu', type: 'Menu', section: 'A', noExpiry: true, label: 'Copy of Menu', help: 'Your full menu as a PDF or image.' },
  { key: 'vehicle', type: 'Vehicle registration', section: 'B', label: 'Food Truck / Trailer Vehicle Registration', help: 'Current registration that matches the vehicle you use. Expired registrations are not accepted. Your license plate number can be part of this document.' },
  { key: 'floor', type: 'Floor plan', section: 'B', noExpiry: true, label: 'Labeled Floor Plan of Food Truck / Trailer', help: 'Shows all major equipment, workstations and storage areas. PDF, PNG or JPG. The health department needs it for permitting; unlabeled or unreadable plans are returned.' }
];

export const docsFor = (section: OnbSection): IOnbDoc[] => ONB_DOCS.filter(d => d.section === section);
export const onbByType = (t: string | undefined): IOnbDoc | undefined => ONB_DOCS.filter(d => d.type === t)[0];

/** One active AvenueRequiredDocTypes row as staff set it (readSource.listRequiredDocTypes). Empty columns are left out. */
export interface IRequiredDocRow { type: DocType; section?: OnbSection; label?: string; help?: string }
/** A listed required document: a bare type (older callers and tests) or the staff row. */
export type RequiredEntry = DocType | IRequiredDocRow;

/**
 * The ONE required-documents set for Home, Documents and the profile: the active rows of AvenueRequiredDocTypes (`listed`), in
 * their order, with the staff's Label, HelpText and section (AppliesTo). A column staff left empty takes the bundled checklist
 * wording for that type (ONB_DOCS), else the type's own name, Section A. FALLBACK: the whole bundled checklist (ONB_DOCS) is
 * used only when that read failed (`listed` undefined); an empty list means Flavors requires nothing yet. The upload
 * behaviour (no expiry, HACCP form, coverage table) stays keyed to the type.
 */
export function requiredDocs(listed: RequiredEntry[] | undefined): IOnbDoc[] {
  if (!listed) { return ONB_DOCS; }
  const help = (t: DocType): string => (wizardSteps().filter(x => x.item.type === t)[0] || { item: { help: '' } }).item.help;
  return listed.map(e => {
    const row: IRequiredDocRow = typeof e === 'string' ? { type: e } : e;
    const t: DocType = row.type;
    const base: IOnbDoc = onbByType(t) || { key: t.toLowerCase().replace(/[^a-z0-9]+/g, '-'), type: t, section: 'A', label: t, help: help(t) };
    return { ...base, section: row.section || base.section, label: row.label || base.label, help: row.help || base.help };
  });
}

/** The documents that count for this member: Section A, plus Section B only for a mobile kitchen. */
export const countedDocs = (docs: IOnbDoc[], mobile: boolean | undefined): IOnbDoc[] => docs.filter(d => d.section === 'A' || mobile === true);

/** Required types for this member, as counted on Home, Documents and the profile. */
export const requiredTypesFor = (listed: RequiredEntry[] | undefined, m: IMyMembership | undefined): DocType[] => countedDocs(requiredDocs(listed), isMobileMember(m)).map(d => d.type);

const MOBILE: RegExp = /mobile|truck|trailer/i;

/**
 * Mobile-only documents apply to food trucks, trailers and mobile operators. Derived from the membership's plan (id or name);
 * undefined when the plan is not known, so the page shows Section B closed and does not count it.
 */
export function isMobileMember(m: IMyMembership | undefined): boolean | undefined {
  const plan: string = m ? `${m.planId || ''} ${m.planName || ''}`.trim() : '';
  return !plan ? undefined : MOBILE.test(plan);
}
