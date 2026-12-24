// Facility-scoped read path over SharePoint REST.
//
// SECURITY NOTE: the access boundary is SharePoint permissions on each list, not
// this code. The proposed shared lists must contain no private data, and access grants must be
// verified in the tenant before use (schema/README.md). The FacilityId
// filter and the fail-closed row mapping below are scoping and defence in depth
// against misconfigured or malformed rows. They are not authorization.

import { type EventPackage, EVENT_PACKAGES, type IMyEventRequest, type IMyStorageRequest, type IMySupportMessage, type ITeamMember, type StorageItem, STORAGE_ITEMS, SUPPORT_CATEGORIES, type FlagReason, FLAG_REASONS, type IMyFlag, type CheckInKind, CHECKIN_KINDS, type EventChecklistKind, EVENT_CHECKLIST_KINDS, type IMyEventChecklist, type HostRequestKind, type IMyHostRequest, type IPlan, type PayMethod, DOC_TYPES, type DocType, type IBookingRequestInput, type ICalendarEntry, type IChecklistQuestion, type EquipmentCategory, EQUIPMENT_CATEGORIES, type IDiningTable, type IFacility,
  type IIntakeWriter, type IMyCheckIn, type IMyDocumentSubmission, type IMyExtension, type IMyMembership, type IMyRequest, type INotice, type IResource, NOTICE_CATEGORIES, RESERVATION_TYPE_CHOICES, docNumberLabel, type NoticeCategory, SPACES, type Space } from './contracts';
import { toCancelItem, toExtendItem, toIntakeItem, validateExtension, validateRequest } from './booking';
import { setChecklistText } from './checklistText';
import { type ICheckInInput, ISSUE_SLOT, MAX_PHOTOS_PER_SLOT, toCheckInItem, validateCheckIn, validatePhotos } from './checkin';
import { type IDocumentInput, safeFileName, toDocumentItem, validateDocument } from './documents';
import { type IFlagInput, toFlagItem, validateFlag } from './compliance';
import { parseOutcome } from './outcome';
import { SUPPORT_ATTACHMENTS_ENABLED, type ISupportInput, toSupportItem, validateAttachments, validateSupport } from './support';
import { EVENT_ADD_ONS, type IEventAddOn, type IEventInput, toEventItem, validateEvent } from './events';
import { type IStorageInput, toStorageItem, validateStorage } from './storage';
import { toTeamItem, validateTeamName } from './team';
import { withClientName } from './checklistText';
import { DEFAULT_MIN_PREP_TABLES } from './availability';
import type { IInvoice, IInvoiceLine, InvoiceStatus } from './billing';
import { planFromSheet, sheetPlans } from './join';
import type { IRequiredDocRow, OnbSection } from './onboardingDocs';

/** GETs a SharePoint REST URL and returns parsed JSON; rejects on non-2xx. Injected so tests and demo mode need no SPFx runtime. */
export type FetchJson = (url: string) => Promise<unknown>;

export const LISTS = {
  facilities: 'AvenueFacilities',
  resources: 'AvenueEquipment',
  diningTables: 'AvenueDiningTables',
  calendar: 'AvenueCalendar',
  requests: 'AvenueBookingRequests',
  documentSubmissions: 'AvenueDocumentSubmissions',
  checkInSubmissions: 'AvenueCheckInSubmissions',
  questions: 'AvenueChecklistQuestions',
  notices: 'AvenueNotices',
  myMembership: 'AvenueMyMembership',
  plans: 'AvenuePlans',
  complianceFlags: 'AvenueComplianceFlags',
  requiredDocTypes: 'AvenueRequiredDocTypes',
  invoices: 'AvenueInvoices',
  hostRequests: 'AvenueHostRequests',
  supportMessages: 'AvenueSupportMessages',
  eventRequests: 'AvenueEventRequests',
  storageRequests: 'AvenueStorageRequests',
  teamMembers: 'AvenueTeamMembers',
  /** [PROPOSED] Notices the member has read (own items), so read state follows them across devices. */
  noticeReads: 'AvenueNoticeReads',
  /** [PROPOSED] Member-visible mirror of AvenueMemberDocuments (one row per document, shared only with its member). */
  myDocuments: 'AvenueMyDocuments',
  /** [PROPOSED] Member-visible mirror of AvenueBookings, so bookings staff make for a member show up (A2). */
  myBookings: 'AvenueMyBookings',
  /** Member-visible monthly sum of the hours ledger (flow R5): HoursKey = lower-cased e-mail + "|" + Period (yyyy-MM). */
  myHours: 'AvenueMyHours',
  /** [PROPOSED] Staff-managed "About" choices for Messages with Flavors (R16). */
  supportCategories: 'AvenueSupportCategories',
  /** Paid items for private events; staff add items and fees (client, 24 Dec 2026). */
  eventItems: 'AvenueEventItems'
} as const;

/** Intake lists where each member reads only the items they wrote. */
const OWN_ITEMS: string[] = [LISTS.requests, LISTS.documentSubmissions, LISTS.checkInSubmissions, LISTS.complianceFlags, LISTS.hostRequests, LISTS.supportMessages, LISTS.eventRequests, LISTS.storageRequests, LISTS.teamMembers, LISTS.noticeReads];

/** PlanId is the sheet plan name in lower case ("mobile kitchen-10", "legacy: emerging-10a"); no quote can reach the OData filter. */
const PLAN_ID: RegExp = /^[A-Za-z0-9 :._-]{1,80}$/;
const HOST_KINDS: HostRequestKind[] = ['Join', 'PaymentPortal'];
const INVOICE_STATUSES: InvoiceStatus[] = ['draft', 'open', 'paid', 'void', 'uncollectible'];

const REF_ID: RegExp = /^[A-Za-z0-9_-]{1,80}$/;

/** A unique id for a member submission. Not secret; it only ties a request to the record a flow makes from it. */
export function newSubmissionId(prefix: string): string {
  const random: string = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

function ymd(value: string | undefined): string | undefined {
  return value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : undefined;
}

const SAFE_ID: RegExp = /^[A-Za-z0-9_-]{1,64}$/;
const PAGE_SIZE: number = 500;
// ponytail: hard page cap; a week of one facility's bookings is far below 25k rows.
// If this ever throws, narrow the query window rather than raising the cap.
const MAX_PAGES: number = 50;

type Row = Record<string, unknown>;

function text(row: Row, field: string): string | undefined {
  const value: unknown = row[field];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function instant(row: Row, field: string): string | undefined {
  const value: string | undefined = text(row, field);
  const ms: number = value ? Date.parse(value) : NaN;
  return isNaN(ms) ? undefined : new Date(ms).toISOString();
}

const EMAIL: RegExp = /^[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+$/;

/**
 * MemberId filter that tolerates the address's case: flows and the Stripe host write it lower-cased, but a row copied from the
 * sign-in (Author/Email) can keep its mixed case. The caller has already checked `email` against EMAIL (no quotes).
 */
export function memberIdFilter(email: string): string {
  const raw: string = email.trim();
  const lower: string = raw.toLowerCase();
  return raw === lower ? ` and MemberId eq '${lower}'` : ` and (MemberId eq '${lower}' or MemberId eq '${raw}')`;
}

/** Client-side check on a mirror row: its MemberId (if any) is the signed-in member, compared without case. */
const isMember = (row: Row, lower: string): boolean => { const m: string | undefined = text(row, 'MemberId'); return !m || m.toLowerCase() === lower; };

/** AvenueMyHours rows to { "yyyy-MM": used hours }. Only rows keyed to this member (lower-cased e-mail) count; undefined when none. */
export function toHoursByPeriod(rows: Row[], lowerEmail: string): Record<string, number> | undefined {
  const out: Record<string, number> = {};
  let any: boolean = false;
  rows.forEach(r => {
    const period: string | undefined = text(r, 'Period');
    const used: number | undefined = count(r, 'UsedHours', -10000, 10000);
    if (period && /^\d{4}-\d{2}$/.test(period) && used !== undefined && (text(r, 'HoursKey') || '').toLowerCase() === `${lowerEmail}|${period}`) {
      out[period] = Math.round(used * 100) / 100; any = true;
    }
  });
  return any ? out : undefined;
}

function count(row: Row | undefined, field: string, min: number, max: number): number | undefined {
  const value: unknown = row ? row[field] : undefined;
  const n: number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return isFinite(n) && n >= min && n <= max ? n : undefined;
}

/** Maps the member's membership row and (optional) plan row. Anything missing or out of range is left undefined. */
export function toMembership(row: Row, plan: Row | undefined): IMyMembership {
  const day: number | undefined = count(row, 'CollectionDay', 1, 15);
  return {
    businessName: text(row, 'BusinessName'),
    status: text(row, 'Status'),
    planId: text(row, 'PlanId'),
    planName: plan ? text(plan, 'Title') : undefined,
    monthlyHours: count(plan, 'MonthlyHours', 0.01, 10000),
    extraHourRate: count(plan, 'ExtraHourRate', 0, 10000),
    planPriceCents: count(plan, 'PriceCents', 1, 100000000),
    planCardPriceCents: count(plan, 'CardPriceCents', 1, 100000000) ?? count(plan, 'PriceCents', 1, 100000000),
    collectionDay: day !== undefined && Math.floor(day) === day ? day : undefined,
    paymentStatus: text(row, 'PaymentStatus'),
    payMethod: payMethodOf(text(row, 'PayMethod'))
  };
}

/** The mirror's PayMethod text: "Bank"/"Card" in any case, or a copied choice value such as {"Value":"Bank"}. Anything else is unknown. */
export function payMethodOf(m: string | undefined): PayMethod | undefined {
  const v: RegExpMatchArray | null = (m || '').match(/^\s*(?:\{.*"Value"\s*:\s*")?(bank|card)\b/i);
  return v ? (v[1].toLowerCase() === 'bank' ? 'Bank' : 'Card') : undefined;
}

function cents(row: Row, field: string): number {
  const n: number | undefined = count(row, field, -100000000, 100000000);
  return n !== undefined ? Math.round(n) : 0;
}

/** Maps an AvenueInvoices row (Stripe mirror). Unknown status or missing id drops the row; links are re-checked before use. */
export function toInvoice(row: Row): IInvoice | undefined {
  const invoiceId: string | undefined = text(row, 'InvoiceId');
  const status: string | undefined = text(row, 'Status');
  if (!invoiceId || !status || INVOICE_STATUSES.indexOf(status as InvoiceStatus) < 0) { return undefined; }
  const created: number | undefined = count(row, 'StripeCreated', 0, 1e11);
  const createdYmd: string | undefined = created ? new Date(created * 1000).toISOString().slice(0, 10) : undefined;
  const periodStart: string = ymd(text(row, 'PeriodStart')) || ymd(text(row, 'DueDate')) || createdYmd || '';
  let lines: IInvoiceLine[] = [];
  try {
    const parsed: unknown = JSON.parse(text(row, 'Lines') || '[]');
    lines = Array.isArray(parsed) ? parsed.filter((l: Row) => l && typeof l.description === 'string' && typeof l.amountCents === 'number')
      .map((l: Row) => ({ description: String(l.description), amountCents: Math.round(Number(l.amountCents)) })) : [];
  } catch { lines = []; }
  const kind: string | undefined = text(row, 'Kind');
  return {
    invoiceId, periodStart, periodEnd: ymd(text(row, 'PeriodEnd')) || periodStart, currency: 'usd',
    amountDueCents: cents(row, 'AmountDueCents'), amountPaidCents: cents(row, 'AmountPaidCents'), status: status as InvoiceStatus,
    dueDate: ymd(text(row, 'DueDate')) || '', isEstimate: false, lines, number: text(row, 'Number'),
    kind: kind === 'Membership' || kind === 'Overage' || kind === 'Event' ? kind : kind ? 'Other' : undefined,
    hostedUrl: text(row, 'HostedUrl'), pdfUrl: text(row, 'PdfUrl')
  };
}

/**
 * Maps an AvenuePlans row. Prices, hours and rate come only from the row (staff set them); an empty price leaves the plan
 * unpriced, so listPlans does not offer it. Only the group and "open to new" default from the plan's id or name when blank.
 */
export function toPlan(row: Row): IPlan | undefined {
  const planId: string | undefined = text(row, 'PlanId');
  if (!planId || !PLAN_ID.test(planId)) { return undefined; }
  const name: string = text(row, 'Title') || planId;
  const sheet = planFromSheet(planId, name);
  const g: string | undefined = text(row, 'PlanGroup');
  const open: boolean | undefined = flag(row, 'OpenToNew');
  const price: number | undefined = count(row, 'PriceCents', 1, 100000000);
  const card: number | undefined = count(row, 'CardPriceCents', 1, 100000000);
  const group = g === 'Emerging' || g === 'Mobile Kitchen' || g === 'Legacy' ? g : sheet.group;
  return {
    planId, name, group,
    monthlyHours: count(row, 'MonthlyHours', 0.01, 10000),
    extraHourRate: count(row, 'ExtraHourRate', 0, 10000),
    priceCents: price, cardPriceCents: card ?? price,
    openToNew: group !== 'Legacy' && (open ?? sheet.openToNew)
  };
}

/** AvenueRequiredDocTypes rows to required documents: known types only, first row per type, SortOrder first (blank last). */
export function toRequiredDocs(rows: Row[]): IRequiredDocRow[] {
  const seen: string[] = [];
  return rows.map((r, i) => ({ r, i, o: count(r, 'SortOrder', -1e9, 1e9) }))
    .sort((a, b) => (a.o ?? Infinity) - (b.o ?? Infinity) || a.i - b.i)
    .map(({ r }): IRequiredDocRow | undefined => {
      const t: string | undefined = text(r, 'DocType');
      if (!t || DOC_TYPES.indexOf(t as DocType) < 0 || seen.indexOf(t) >= 0) { return undefined; }
      seen.push(t);
      const applies: string | undefined = text(r, 'AppliesTo');
      const sec: string | undefined = text(r, 'Section');
      const section: OnbSection | undefined = applies === 'Mobile kitchen only' ? 'B' : applies === 'All members' ? 'A' : sec === 'A' || sec === 'B' ? sec : undefined;
      const out: IRequiredDocRow = { type: t as DocType };
      const label: string | undefined = text(r, 'Label');
      const help: string | undefined = text(r, 'HelpText');
      if (section) { out.section = section; }
      if (label) { out.label = label; }
      if (help) { out.help = help; }
      return out;
    }).filter(defined);
}

/** An unknown time zone name would make every date format throw, so a facility with one is treated as not configured. */
export function isTimeZone(zone: string): boolean {
  try { return !!new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone; } catch { return false; }
}

export function toFacility(row: Row, facilityId: string): IFacility | undefined {
  const title: string | undefined = text(row, 'Title');
  const timeZone: string | undefined = text(row, 'TimeZone');
  if (text(row, 'FacilityId') !== facilityId || !title || !timeZone || !isTimeZone(timeZone)) {
    return undefined;
  }
  const mins = (field: string): number | undefined => count(row, field, 1, 100000);
  const prep: number | undefined = count(row, 'MinPrepTables', 0, 100);
  return {
    facilityId, title, timeZone,
    minBookingMinutes: mins('MinBookingMinutes'), maxBookingMinutes: mins('MaxBookingMinutes'), bookingStepMinutes: mins('BookingStepMinutes'),
    maxCompaniesInKitchen: mins('MaxCompaniesInKitchen'), checkoutAlertMinutes: mins('CheckoutAlertMinutes'),
    minPrepTables: prep !== undefined && Math.floor(prep) === prep ? prep : DEFAULT_MIN_PREP_TABLES,
    entryGraceMinutes: count(row, 'EntryGraceMinutes', 0, 100000), exitGraceMinutes: count(row, 'ExitGraceMinutes', 0, 100000),
    earlyEntryMinutes: count(row, 'EarlyEntryMinutes', 0, 1440), cleanupMinutes: count(row, 'CleanupMinutes', 0, 1440),
    autoApproveWhenFree: flag(row, 'AutoApproveWhenFree') === true,
    paymentsRequired: flag(row, 'PaymentsRequired') === true,
    stripeBillingOn: flag(row, 'StripeBillingOn') === true,
    testToolsOn: flag(row, 'TestToolsOn') === true,
    discountCouponOn: flag(row, 'DiscountCouponOn') === true
  };
}

function flag(row: Row, field: string): boolean | undefined {
  const v: unknown = row[field];
  if (typeof v === 'boolean') { return v; }
  if (typeof v === 'number') { return v !== 0; }
  const t: string | undefined = text(row, field);
  return t === undefined ? undefined : /^(true|yes|1)$/i.test(t) ? true : /^(false|no|0)$/i.test(t) ? false : undefined;
}

export function toResource(row: Row, facilityId: string): IResource | undefined {
  const resourceId: string | undefined = text(row, 'EquipmentId');
  const title: string | undefined = text(row, 'Title');
  const kind: string | undefined = text(row, 'Kind');
  if (text(row, 'FacilityId') !== facilityId || !resourceId || !title || !kind) {
    return undefined;
  }
  const rawCat: string | undefined = text(row, 'Category');
  const category: EquipmentCategory | undefined = EQUIPMENT_CATEGORIES.filter(c => c === rawCat)[0];
  const groupId: string | undefined = text(row, 'GroupId');
  return {
    resourceId, title, kind, category, description: text(row, 'Description'), location: text(row, 'Location'), photoUrl: safeUrl(text(row, 'PhotoUrl')),
    sortOrder: count(row, 'SortOrder', -1000000, 1000000), bookable: flag(row, 'BookableByMembers') !== false,
    groupId: groupId && REF_ID.test(groupId) ? groupId : undefined
  };
}

/** Only http(s) or site-relative photo links are kept. */
function safeUrl(value: string | undefined): string | undefined {
  return value && /^(https:\/\/|\/)/i.test(value) ? value : undefined;
}

/** Maps a notice row. Returns undefined when it is incomplete or has expired at nowMs. */
export function toNotice(row: Row, nowMs: number): INotice | undefined {
  const title: string | undefined = text(row, 'Title');
  const publishedUtc: string | undefined = instant(row, 'PublishedAt');
  const expiresUtc: string | undefined = instant(row, 'ExpiresAt');
  // Scheduled for later (PublishAt in the future): not shown yet. An empty PublishAt means published now.
  const publishAt: string | undefined = instant(row, 'PublishAt');
  if (typeof row.Id !== 'number' || !title || !publishedUtc || (expiresUtc && Date.parse(expiresUtc) <= nowMs) || (publishAt && Date.parse(publishAt) > nowMs)) {
    return undefined;
  }
  const rawCat: string | undefined = text(row, 'Category');
  const category: NoticeCategory = NOTICE_CATEGORIES.filter(c => c === rawCat)[0] || 'General';
  return { id: row.Id, title, body: text(row, 'Body') || '', publishedUtc, category, pinned: flag(row, 'Pinned') === true, expiresUtc, audience: text(row, 'Audience') };
}

/** Pinned first, then newest. */
export function sortNotices(list: INotice[]): INotice[] {
  return list.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedUtc.localeCompare(a.publishedUtc));
}

/** Allowlist mapping: copies only shared-calendar fields; drops rows that are foreign, incomplete or inverted. */
export function toCalendarEntry(row: Row, facilityId: string): ICalendarEntry | undefined {
  const bookingId: string | undefined = text(row, 'BookingId');
  const rawSpace: string | undefined = text(row, 'Space');
  const space: Space | undefined = SPACES.filter(s => s === rawSpace)[0];
  const resourceId: string = text(row, 'ResourceId') || '';
  // A reservation is never hidden for want of a company name (the publish flow writes "Member" when it has none; 20 Dec 2026 test: approved reservations missing from the Calendar).
  const memberName: string = text(row, 'MemberDisplayName') || 'Member';
  const startUtc: string | undefined = instant(row, 'StartUtc');
  const endUtc: string | undefined = instant(row, 'EndUtc');
  if (text(row, 'FacilityId') !== facilityId || !bookingId || (!resourceId && !space) || !startUtc || !endUtc || endUtc <= startUtc) {
    return undefined;
  }
  const equipmentIds: string[] = (text(row, 'EquipmentIds') || '').split(';').map(s => s.trim()).filter(Boolean);
  const reservationType: string | undefined = text(row, 'ReservationType');
  return { bookingId, resourceId, space, equipmentIds, memberName, startUtc, endUtc, ...(reservationType ? { reservationType } : {}) };
}

/** What a flow answered, with the full client name (client, 24 Dec 2026): the flows still write the short one. */
const outcomeOf = (r: Row): string | undefined => { const o: string | undefined = text(r, 'Outcome'); return o ? withClientName(o) : o; };

function defined<T>(value: T | undefined): value is T {
  return value !== undefined;
}

/** Expanded AttachmentFiles (array, or {results} in verbose OData); only site-relative or https links are kept. */
export function attachmentFiles(row: Row): { name: string; url: string }[] {
  const raw: unknown = row.AttachmentFiles;
  const list: unknown[] = Array.isArray(raw) ? raw : raw && Array.isArray((raw as Row).results) ? (raw as Row).results as unknown[] : [];
  return list.map(f => {
    const name: string | undefined = f && typeof f === 'object' ? text(f as Row, 'FileName') : undefined;
    const url: string | undefined = f && typeof f === 'object' ? safeUrl(text(f as Row, 'ServerRelativeUrl')) : undefined;
    return name && url ? { name, url } : undefined;
  }).filter(defined);
}

/** [PROPOSED] Maps an AvenueMyBookings row to the member's booking shape. Foreign, incomplete or inverted rows are dropped. */
export function toMirrorBooking(row: Row, facilityId: string): IMyRequest | undefined {
  const requestId: string | undefined = text(row, 'BookingId');
  const space: string | undefined = text(row, 'Space');
  const startUtc: string | undefined = instant(row, 'StartUtc');
  const endUtc: string | undefined = instant(row, 'EndUtc');
  const status: string | undefined = text(row, 'Status');
  if (text(row, 'FacilityId') !== facilityId || !requestId || !REF_ID.test(requestId) || !space || SPACES.indexOf(space as Space) < 0 || !startUtc || !endUtc || endUtc <= startUtc) {
    return undefined;
  }
  // Same reading as the echoed Outcome, so "Cancelled (hours kept)" is Cancelled with the hours kept (audit 8 Dec 2026), not "not answered yet".
  const parsed = parseOutcome(status);
  return {
    requestId, space: space as Space, equipmentIds: (text(row, 'EquipmentIds') || '').split(';').map(x => x.trim()).filter(Boolean),
    startUtc, endUtc, cancelSent: false, cancelRequested: false,
    status: parsed.status, ...(parsed.hoursKept ? { hoursKept: true } : {})
  };
}

/** Adds mirror bookings the member's own requests do not already have (the member's own row wins: it carries the echoed note). */
export function mergeMirrorBookings(own: IMyRequest[], mirror: IMyRequest[], cancelled: string[] = []): IMyRequest[] {
  const have: string[] = own.map(r => r.requestId);
  const extra: IMyRequest[] = mirror.filter(m => have.indexOf(m.requestId) < 0)
    .map(m => (cancelled.indexOf(m.requestId) >= 0 ? { ...m, cancelSent: true } : m));
  return own.concat(extra.filter((m, i) => extra.findIndex(x => x.requestId === m.requestId) === i));
}

/** [PROPOSED] Maps an AvenueMyDocuments row. Its Outcome is phrased so the existing review states read it ("Received…" / "Not accepted…"). */
export function toMirrorDocument(row: Row): IMyDocumentSubmission | undefined {
  const docType: string | undefined = text(row, 'DocType');
  const expiryDate: string | undefined = ymd(text(row, 'ExpiryDate'));
  if (typeof row.Id !== 'number' || !docType || DOC_TYPES.indexOf(docType as DocType) < 0 || !expiryDate) { return undefined; }
  const status: string | undefined = text(row, 'Status');
  const verified: boolean = flag(row, 'Verified') === true;
  const rejected: boolean = /^(rejected|not accepted)/i.test(status || '');
  return {
    submissionId: `record-${row.Id}`, docType: docType as DocType, issueDate: ymd(text(row, 'IssueDate')) || '', expiryDate,
    outcome: rejected ? 'Not accepted by Flavors Culinary Hub | Hyattsville. Please send it again.' : 'Received. Flavors Culinary Hub | Hyattsville will verify it.',
    fromRecord: true, verified: verified && !rejected, recordStatus: status
  };
}

/** Records first; a submission that is the same document as a record is dropped so it is not listed twice. Same document: type + expiry, or type +
 * issue date when Flavors corrected the expiry (22 Dec 2026: the old submission hid an expired record as "Waiting for verification"). */
export function mergeDocuments(records: IMyDocumentSubmission[], submissions: IMyDocumentSubmission[]): IMyDocumentSubmission[] {
  const key = (d: IMyDocumentSubmission): string => `${d.docType}|${d.expiryDate}`;
  const same = (r: IMyDocumentSubmission, d: IMyDocumentSubmission): boolean => key(r) === key(d) || (r.docType === d.docType && !!r.issueDate && r.issueDate === d.issueDate);
  // The mirror has no DocNumber (B4): a record keeps the number the member gave with the same upload.
  const withNumber: IMyDocumentSubmission[] = records.map(r => {
    const n: string | undefined = r.docNumber || (submissions.filter(d => same(r, d) && d.docNumber)[0] || {}).docNumber;
    return n ? { ...r, docNumber: n } : r;
  });
  return withNumber.concat(submissions.filter(d => !records.some(r => same(r, d))));
}

/**
 * Adds `item` plus the Part 2 columns in `extra` (empty values left out). Until the schema run creates those columns SharePoint answers
 * 400 and creates nothing, so the item is then added once more without them: the request is never lost and never doubled.
 */
export async function addWithNewFields(writer: IIntakeWriter, list: string, item: Record<string, unknown>, extra: Record<string, unknown>): Promise<number> {
  const add: Record<string, unknown> = {};
  Object.keys(extra).forEach(k => { if (extra[k] !== undefined && extra[k] !== '') { add[k] = extra[k]; } });
  if (Object.keys(add).length === 0) { return writer.add(list, item); }
  return writer.add(list, { ...item, ...add }).catch((e: Error) => {
    if (/returned 400\b/.test(e.message)) { return writer.add(list, item); }
    throw e;
  });
}

/** The Answers text of a check-in item: [{ q, a, v? }]; anything else reads as no answers. */
export function parseAnswers(raw: string | undefined): { q: string; a: string; v?: string }[] | undefined {
  if (!raw) { return undefined; }
  try {
    const x: unknown = JSON.parse(raw);
    return Array.isArray(x) ? x.filter((e): e is { q: string; a: string; v?: string } => !!e && typeof (e as { q?: unknown }).q === 'string').map(e => ({ q: e.q, a: String(e.a === undefined ? '' : e.a), ...(typeof e.v === 'string' ? { v: e.v } : {}) })) : undefined;
  } catch { return undefined; }
}

export class AvenueReadSource {
  private readonly _webUrl: string;
  private readonly _fetchJson: FetchJson;
  private readonly _writer: IIntakeWriter | undefined;
  public readonly facilityId: string;
  private readonly _authorId: number | undefined;
  private readonly _memberEmail: string | undefined;
  /** The sign-in spelling of the same address (may be mixed case), for lists that may hold either. */
  private readonly _memberEmailRaw: string | undefined;

  /** `authorId`: the signed-in user's SharePoint id. Own-items lists are also filtered by it, because site owners and admins
   * bypass the list's "read own items only" setting and would otherwise see every member's requests as their own. */
  /** `memberEmail`: the signed-in member; needed to read the mirror lists (no e-mail = mirrors are not read, fail closed). */
  public constructor(webUrl: string, facilityId: string, fetchJson: FetchJson, writer?: IIntakeWriter, authorId?: number, memberEmail?: string) {
    if (!SAFE_ID.test(facilityId)) {
      // Fail closed, and keeps the id safe to embed in an OData filter.
      throw new Error('Avenue: facility id is missing or invalid.');
    }
    this._webUrl = webUrl.replace(/\/+$/, '');
    this.facilityId = facilityId;
    this._fetchJson = fetchJson;
    this._writer = writer;
    this._authorId = typeof authorId === 'number' && Number.isInteger(authorId) && authorId > 0 ? authorId : undefined;
    const email: string = (memberEmail || '').trim().toLowerCase();
    this._memberEmail = EMAIL.test(email) ? email : undefined;
    this._memberEmailRaw = this._memberEmail ? (memberEmail || '').trim() : undefined;
  }

  public async getFacility(): Promise<IFacility> {
    const base: string = 'FacilityId,Title,TimeZone,MinBookingMinutes,MaxBookingMinutes,BookingStepMinutes,MaxCompaniesInKitchen,CheckoutAlertMinutes,MinPrepTables,EntryGraceMinutes,ExitGraceMinutes,EarlyEntryMinutes,CleanupMinutes,AutoApproveWhenFree';
    // SharePoint answers 400 when $select names a column that does not exist yet. Newest switch first (1 Dec), then the three 30 Nov switches, then none (missing = OFF).
    const sw: string = `${base},PaymentsRequired,StripeBillingOn,TestToolsOn`;
    const rows: Row[] = await this._items(LISTS.facilities, `${sw},DiscountCouponOn`, '')
      .catch(() => this._items(LISTS.facilities, sw, ''))
      .catch(() => this._items(LISTS.facilities, base, ''));
    const matches: IFacility[] = rows.map(r => toFacility(r, this.facilityId)).filter(defined);
    if (matches.length !== 1) {
      throw new Error('Avenue: facility configuration not found or ambiguous.');
    }
    return matches[0];
  }

  public async listResources(): Promise<IResource[]> {
    const rows: Row[] = await this._items(LISTS.resources, 'FacilityId,EquipmentId,Title,Kind,Category,Description,Location,PhotoUrl,SortOrder,BookableByMembers,GroupId', ' and Active eq 1');
    return rows.map(r => toResource(r, this.facilityId)).filter(defined);
  }

  public async listDiningTables(): Promise<IDiningTable[]> {
    const rows: Row[] = await this._items(LISTS.diningTables, 'FacilityId,TableId,Seats', ' and Active eq 1');
    return rows.map(r => {
      const tableId: string | undefined = text(r, 'TableId');
      const seats: number = typeof r.Seats === 'number' ? r.Seats : NaN;
      return text(r, 'FacilityId') === this.facilityId && tableId && seats > 0 ? { tableId, seats } : undefined;
    }).filter(defined);
  }

  /**
   * Sends a booking request to the intake list. The request is only a request: management approves every booking
   * (client call 11 Nov). Validation here is for the member's benefit; the processing flow must validate again.
   */
  public async submitRequest(input: IBookingRequestInput, requestId: string, catalog: { equipmentIds: string[]; totalSeats?: number; timeZone?: string }, nowMs: number): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) {
      throw new Error('Avenue: request is for a different facility.');
    }
    const errors: string[] = validateRequest(input, { ...catalog, nowMs });
    if (errors.length > 0) {
      throw new Error(errors.join(' '));
    }
    const type: string | undefined = RESERVATION_TYPE_CHOICES.indexOf(input.reservationType || '') >= 0 ? input.reservationType : undefined;
    await addWithNewFields(writer, LISTS.requests, toIntakeItem(input, requestId), { ReservationType: type });
  }

  /**
   * The signed-in member's own booking requests (the list only returns their own items to a member), each with its
   * latest extra-time request. An approved extension moves the displayed end, as the booking itself was moved by the flow.
   */
  public async listMyRequests(): Promise<IMyRequest[]> {
    // ReservationType (Part 2 B2) may not exist yet: SharePoint answers 400 for an unknown $select column, so fall back to the old select.
    const select: string = 'FacilityId,RequestId,Space,EquipmentIds,StartUtc,EndUtc,CancelBookingId,ExtendBookingId,Outcome';
    const rows: Row[] = (await this._items(LISTS.requests, `${select},ReservationType`, '').catch(() => this._items(LISTS.requests, select, '')))
      .filter(r => text(r, 'FacilityId') === this.facilityId);
    const cancelled: string[] = rows.map(r => text(r, 'CancelBookingId')).filter(defined);
    const extensions: IMyExtension[] = [];
    for (const r of rows) {
      const requestId: string | undefined = text(r, 'RequestId');
      const bookingId: string | undefined = text(r, 'ExtendBookingId');
      const endUtc: string | undefined = text(r, 'EndUtc');
      if (requestId && bookingId && endUtc && !isNaN(Date.parse(endUtc))) {
        extensions.push({ requestId, bookingId, endUtc: new Date(endUtc).toISOString(), outcome: outcomeOf(r) });
      }
    }
    const result: IMyRequest[] = [];
    for (const r of rows) {
      const requestId: string | undefined = text(r, 'RequestId');
      const space: string | undefined = text(r, 'Space');
      const startUtc: string | undefined = instant(r, 'StartUtc');
      const endUtc: string | undefined = instant(r, 'EndUtc');
      if (!text(r, 'CancelBookingId') && !text(r, 'ExtendBookingId') && requestId && space && SPACES.indexOf(space as Space) >= 0 && startUtc && endUtc && endUtc > startUtc) {
        const outcome = parseOutcome(outcomeOf(r));
        const mine: IMyExtension[] = extensions.filter(e => e.bookingId === requestId);
        const approved: IMyExtension[] = mine.filter(e => (e.outcome || '').indexOf('Extension approved') === 0);
        const shownEnd: string = approved.reduce((end, e) => (e.endUtc > end ? e.endUtc : end), new Date(endUtc).toISOString());
        result.push({
          requestId, space: space as Space, equipmentIds: (text(r, 'EquipmentIds') || '').split(';').map(x => x.trim()).filter(Boolean),
          startUtc: new Date(startUtc).toISOString(), endUtc: shownEnd,
          cancelSent: cancelled.indexOf(requestId) >= 0, status: outcome.status, note: outcome.note, cancelRequested: outcome.cancelRequested, hoursKept: outcome.hoursKept,
          extension: mine[mine.length - 1],
          ...(text(r, 'ReservationType') ? { reservationType: text(r, 'ReservationType') } : {})
        });
      }
    }
    // A2: bookings staff made for the member live only in the mirror. A missing or failing mirror changes nothing.
    const mirror: IMyRequest[] = await this.listMyBookingsMirror().catch((): IMyRequest[] => []);
    return mergeMirrorBookings(result, mirror, cancelled).sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  }

  /**
   * [PROPOSED] The member's rows of AvenueMyBookings (each shared only with its member; the e-mail filter keeps a staff preview
   * to their own). Rejects when the list does not exist; empty without a member e-mail.
   */
  public async listMyBookingsMirror(): Promise<IMyRequest[]> {
    if (!this._memberEmail) { return []; }
    const lower: string = this._memberEmail;
    const rows: Row[] = await this._items(LISTS.myBookings, 'FacilityId,BookingId,Space,EquipmentIds,StartUtc,EndUtc,Status,MemberId', memberIdFilter(this._memberEmailRaw || lower));
    return rows.filter(r => isMember(r, lower)).map(r => toMirrorBooking(r, this.facilityId)).filter(defined);
  }

  /**
   * The signed-in member's own membership, or undefined until Flavors has set up the account. SharePoint shares each
   * row only with its member; the e-mail filter also keeps a staff preview to the viewer's own row.
   */
  public async getMyMembership(memberEmail: string): Promise<IMyMembership | undefined> {
    const raw: string = (memberEmail || '').trim();
    const email: string = raw.toLowerCase();
    if (!EMAIL.test(email)) {
      return undefined;
    }
    const filter: string = memberIdFilter(raw);
    // The payment columns arrive with the Stripe release; until they exist the old select still shows the membership.
    const rows: Row[] = await this._items(LISTS.myMembership, 'MemberId,BusinessName,PlanId,CollectionDay,Status,PaymentStatus,PayMethod', filter)
      .catch(() => this._items(LISTS.myMembership, 'MemberId,BusinessName,PlanId,CollectionDay,Status', filter));
    if (rows.length !== 1) {
      return undefined;
    }
    const planId: string | undefined = text(rows[0], 'PlanId');
    let plan: Row | undefined;
    if (planId && PLAN_ID.test(planId)) {
      const one: string = ` and PlanId eq '${planId}' and Active eq 1`;
      // The price columns let a legacy plan (never in listPlans) show its AvenuePlans price; the old select if they are missing.
      const plans: Row[] = await this._items(LISTS.plans, 'PlanId,Title,MonthlyHours,ExtraHourRate,PriceCents,CardPriceCents', one)
        .catch(() => this._items(LISTS.plans, 'PlanId,Title,MonthlyHours,ExtraHourRate', one));
      plan = plans.length === 1 ? plans[0] : undefined;
    }
    // Hours used per month from the hours ledger mirror (R5). Missing list or any error: the screens count bookings, as before.
    const hoursByPeriod: Record<string, number> | undefined = await this._items(LISTS.myHours, 'HoursKey,Period,UsedHours', ` and startswith(HoursKey,'${email}|')`)
      .then(rs => toHoursByPeriod(rs, email)).catch(() => undefined);
    return { ...toMembership(rows[0], plan), ...(hoursByPeriod ? { hoursByPeriod } : {}) };
  }

  /**
   * Plans a new member may choose from (open, not legacy, priced), from AvenuePlans. FALLBACK: only when that read fails or
   * returns no open priced plan, the client sheet's plans (sheetPlans, join.ts PLAN_PRICES) are shown so the join screen is
   * never empty; the host checks the chosen plan against AvenuePlans again either way.
   */
  public async listPlans(): Promise<IPlan[]> {
    const rows: Row[] = await this._items(LISTS.plans, 'PlanId,Title,MonthlyHours,ExtraHourRate,PriceCents,CardPriceCents,PlanGroup,OpenToNew', ' and Active eq 1')
      .catch((): Row[] => []);
    const open: IPlan[] = rows.map(toPlan).filter(defined).filter(p => p.openToNew && p.priceCents !== undefined);
    return open.length > 0 ? open : sheetPlans();
  }

  /** The member's own invoices (each row is shared only with its member; the e-mail filter keeps a staff preview to their own). */
  public async listMyInvoices(memberEmail: string): Promise<IInvoice[]> {
    const email: string = (memberEmail || '').trim().toLowerCase();
    if (!EMAIL.test(email)) { return []; }
    const rows: Row[] = await this._items(LISTS.invoices, 'InvoiceId,MemberId,Number,Kind,Status,AmountDueCents,AmountPaidCents,DueDate,PeriodStart,PeriodEnd,HostedUrl,PdfUrl,Lines,StripeCreated', memberIdFilter(memberEmail));
    // 20 Dec 2026 test (#7): one row per Stripe invoice. A mirror that wrote the same InvoiceId twice shows it once (the last row).
    const byId: Record<string, IInvoice> = {};
    rows.map(toInvoice).filter(defined).forEach(inv => { byId[inv.invoiceId] = inv; });
    return Object.keys(byId).map(k => byId[k]);
  }

  /** Asks the Stripe host for something (a checkout or payment-method page). The flow adds who asked and whether they may. */
  public async submitHostRequest(kind: HostRequestKind, payload: Record<string, unknown>, requestId: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (HOST_KINDS.indexOf(kind) < 0 || !REF_ID.test(requestId)) { throw new Error('Avenue: invalid request.'); }
    await writer.add(LISTS.hostRequests, { Title: kind, FacilityId: this.facilityId, RequestId: requestId, Kind: kind, Payload: JSON.stringify(payload) });
  }

  /** The member's own host requests, newest first. */
  public async listMyHostRequests(): Promise<IMyHostRequest[]> {
    const rows: Row[] = await this._items(LISTS.hostRequests, 'Id,FacilityId,RequestId,Kind,Outcome,Link,Created', '');
    return rows.map(r => {
      const requestId: string | undefined = text(r, 'RequestId');
      const kind: string | undefined = text(r, 'Kind');
      return requestId && kind ? { id: typeof r.Id === 'number' ? r.Id : 0, requestId, kind, outcome: outcomeOf(r), link: text(r, 'Link'), createdUtc: instant(r, 'Created') } : undefined;
    }).filter(defined).sort((a, b) => b.id - a.id).map(({ id: _id, ...x }) => x);
  }

  /** Asks Flavors for extra time on one of the member's approved bookings (BKG-08). */
  public async submitExtension(booking: IMyRequest, newEndUtc: string, requestId: string, nowMs: number): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    const problems: string[] = validateExtension(booking, newEndUtc, nowMs);
    if (problems.length > 0) {
      throw new Error(problems.join(' '));
    }
    if (!REF_ID.test(booking.requestId) || !REF_ID.test(requestId)) {
      throw new Error('Avenue: invalid reservation id.');
    }
    await writer.add(LISTS.requests, toExtendItem(this.facilityId, requestId, booking, newEndUtc));
  }

  /** Asks to cancel one of the member's bookings. The booking id is the request id it was made with. */
  public async submitCancel(bookingId: string, requestId: string, message?: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (!REF_ID.test(bookingId)) {
      throw new Error('Avenue: invalid reservation id.');
    }
    await writer.add(LISTS.requests, toCancelItem(this.facilityId, requestId, bookingId, message));
  }

  /** Active checklist questions for this facility, in order. */
  public async listChecklistQuestions(): Promise<IChecklistQuestion[]> {
    const rows: Row[] = await this._items(LISTS.questions, 'Id,FacilityId,Kind,Question,SortOrder', ' and Active eq 1');
    const out: IChecklistQuestion[] = rows.map(r => {
      const kind: string | undefined = text(r, 'Kind');
      const question: string | undefined = text(r, 'Question');
      return typeof r.Id === 'number' && CHECKIN_KINDS.indexOf(kind as CheckInKind) >= 0 && question
        ? { id: r.Id, kind: kind as CheckInKind, text: question, order: typeof r.SortOrder === 'number' ? r.SortOrder : 0 }
        : undefined;
    }).filter(defined).sort((a, b) => a.order - b.order || a.id - b.id);
    setChecklistText(out);   // the checklist's document text (welcome, notes, protocol, attestation, faces) is rows of this list (checklistText.ts)
    return out;
  }

  /** The member's own checklist submissions. */
  public async listMyCheckIns(): Promise<IMyCheckIn[]> {
    const rows: Row[] = await this._items(LISTS.checkInSubmissions, 'FacilityId,SubmissionId,BookingId,Kind,Outcome,PersonName,Answers,Created', '')
      .catch(() => this._items(LISTS.checkInSubmissions, 'FacilityId,SubmissionId,BookingId,Kind,Outcome,PersonName,Created', ''))
      .catch(() => this._items(LISTS.checkInSubmissions, 'FacilityId,SubmissionId,BookingId,Kind,Outcome,Created', ''));
    return rows.map(r => {
      const submissionId: string | undefined = text(r, 'SubmissionId');
      const bookingId: string | undefined = text(r, 'BookingId');
      const kind: string | undefined = text(r, 'Kind');
      return submissionId && bookingId && CHECKIN_KINDS.indexOf(kind as CheckInKind) >= 0
        ? { submissionId, bookingId, kind: kind as CheckInKind, outcome: outcomeOf(r), personName: text(r, 'PersonName'), createdUtc: instant(r, 'Created'), answers: parseAnswers(text(r, 'Answers')) }
        : undefined;
    }).filter(defined);
  }

  /**
   * Part 2 §6.3: `photos` per slot (Check-Out item number or "issue"). With photos: the Messages sequence (item marked "Uploading"
   * → attach each photo → clear the mark), so the flow sees the item only with every photo on it. The photo counts recorded in
   * the answers and PhotoCount come from the files attached here, never from the caller.
   */
  public async submitCheckIn(input: ICheckInInput, questions: IChecklistQuestion[], submissionId: string, photos: Record<string, Array<Blob & { name: string }>> = {}): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) {
      throw new Error('Avenue: checklist is for a different facility.');
    }
    const slots: string[] = Object.keys(photos).filter(k => photos[k].length > 0);
    const counts: Record<string, number> = {};
    slots.forEach(k => { counts[k] = photos[k].length; });
    const full: ICheckInInput = { ...input, photos: counts };
    const errors: string[] = validateCheckIn(full, questions)
      .concat(slots.some(k => !/^(issue|\d{1,3}A?)$/.test(k) || photos[k].length > MAX_PHOTOS_PER_SLOT) ? ['Avenue: too many photos.'] : [])
      .concat(validatePhotos(slots.reduce<Array<Blob & { name: string }>>((a, k) => a.concat(photos[k]), [])));
    if (errors.length > 0) {
      throw new Error(errors.join(' '));
    }
    if (slots.length === 0) {
      await writer.add(LISTS.checkInSubmissions, toCheckInItem(full, questions, submissionId));
      return;
    }
    const id: number = await writer.add(LISTS.checkInSubmissions, { ...toCheckInItem(full, questions, submissionId), Outcome: 'Uploading' });
    for (const k of slots) {
      // File names say what each photo is for: item-74-1.jpg, issue-2.png (unique by construction).
      for (let n: number = 0; n < photos[k].length; n++) {
        const f: Blob & { name: string } = photos[k][n];
        const ext: string = ((/\.([A-Za-z0-9]{1,5})$/.exec(f.name) || ['', 'jpg'])[1]).toLowerCase();
        await writer.attach(LISTS.checkInSubmissions, id, safeFileName(`${k === ISSUE_SLOT ? 'issue' : `item-${k}`}-${n + 1}.${ext}`), f);
      }
    }
    await writer.update(LISTS.checkInSubmissions, id, { Outcome: null });
  }

  /** [PROPOSED] The member's own event arrival and departure checklists (same intake list; BookingId holds the event request id). */
  public async listMyEventChecklists(): Promise<IMyEventChecklist[]> {
    const rows: Row[] = await this._items(LISTS.checkInSubmissions, 'FacilityId,SubmissionId,BookingId,Kind,Outcome,Created', '');
    return rows.map(r => {
      const submissionId: string | undefined = text(r, 'SubmissionId');
      const eventRequestId: string | undefined = text(r, 'BookingId');
      const kind: string | undefined = text(r, 'Kind');
      return submissionId && eventRequestId && EVENT_CHECKLIST_KINDS.indexOf(kind as EventChecklistKind) >= 0
        ? { submissionId, eventRequestId, kind: kind as EventChecklistKind, outcome: outcomeOf(r), createdUtc: instant(r, 'Created') }
        : undefined;
    }).filter(defined);
  }

  /** [PROPOSED] Sends an event arrival or departure checklist. The questions are the bundled event document (eventChecklist.ts). */
  public async submitEventChecklist(input: ICheckInInput, questions: IChecklistQuestion[], submissionId: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) { throw new Error('Avenue: checklist is for a different facility.'); }
    if (input.kind !== 'EventArrival' && input.kind !== 'EventDeparture') { throw new Error('Avenue: not an event checklist.'); }
    const errors: string[] = validateCheckIn(input, questions);
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    await writer.add(LISTS.checkInSubmissions, toCheckInItem(input, questions, submissionId));
  }

  /** The member's own document submissions and what happened to each. */
  public async listMyDocuments(): Promise<IMyDocumentSubmission[]> {
    // DocNumber (Part 2 B4) may not exist yet (400 on an unknown column): fall back to the old select.
    const docSelect: string = 'FacilityId,SubmissionId,DocType,IssueDate,ExpiryDate,Outcome';
    const rows: Row[] = await this._items(LISTS.documentSubmissions, `${docSelect},DocNumber`, '').catch(() => this._items(LISTS.documentSubmissions, docSelect, ''));
    const submissions: IMyDocumentSubmission[] = rows.map(r => {
      const submissionId: string | undefined = text(r, 'SubmissionId');
      const docType: string | undefined = text(r, 'DocType');
      const issueDate: string | undefined = ymd(text(r, 'IssueDate'));
      const expiryDate: string | undefined = ymd(text(r, 'ExpiryDate'));
      return submissionId && docType && DOC_TYPES.indexOf(docType as DocType) >= 0 && issueDate && expiryDate
        ? { submissionId, docType: docType as DocType, issueDate, expiryDate, outcome: outcomeOf(r), ...(text(r, 'DocNumber') ? { docNumber: text(r, 'DocNumber') } : {}) }
        : undefined;
    }).filter(defined);
    // [PROPOSED] AvenueMyDocuments: verified records incl. staff uploads. Missing list or any error = submissions only, as before.
    const lower: string | undefined = this._memberEmail;
    const records: IMyDocumentSubmission[] = lower
      ? await this._items(LISTS.myDocuments, 'Id,FacilityId,DocType,IssueDate,ExpiryDate,Status,Verified,FileUrl,MemberId', memberIdFilter(this._memberEmailRaw || lower))
        .then(rs => rs.filter(r => isMember(r, lower)).map(toMirrorDocument).filter(defined)).catch((): IMyDocumentSubmission[] => [])
      : [];
    return mergeDocuments(records, submissions).sort((a, b) => b.expiryDate.localeCompare(a.expiryDate));
  }

  /**
   * Sends a document: creates the submission marked "Uploading" (the flow ignores it), attaches the file, then clears
   * the mark so the flow processes it with the file present.
   */
  /** `docNumber`: the Permit Number / Certificate Number for the types docNumberLabel names (Part 2 B4), sent as DocNumber. The Documents form
   * requires it; it is not enforced here because the step-by-step compliance check (ComplianceWizard) does not ask for it yet. */
  public async submitDocument(input: IDocumentInput, file: Blob & { name: string }, submissionId: string, docNumber?: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) {
      throw new Error('Avenue: document is for a different facility.');
    }
    const numberLabel: string | undefined = docNumberLabel(input.docType);
    const errors: string[] = validateDocument(input);
    if (errors.length > 0) {
      throw new Error(errors.join(' '));
    }
    const id: number = await addWithNewFields(writer, LISTS.documentSubmissions, toDocumentItem(input, submissionId), { DocNumber: numberLabel ? (docNumber || '').trim().slice(0, 100) : undefined });
    await writer.attach(LISTS.documentSubmissions, id, safeFileName(file.name), file);
    await writer.update(LISTS.documentSubmissions, id, { Outcome: null });
  }

  /**
   * Documents Flavors requires (active rows of AvenueRequiredDocTypes), in SortOrder, with the staff's Label, HelpText and
   * AppliesTo (Section when AppliesTo is empty). Empty when none are configured; a failed read throws and the caller falls
   * back to the bundled checklist (requiredDocs). A DocType the portal cannot send (not in DOC_TYPES) is left out.
   */
  public async listRequiredDocTypes(): Promise<IRequiredDocRow[]> {
    const rows: Row[] = await this._items(LISTS.requiredDocTypes, 'FacilityId,DocType,Active,Section,AppliesTo,Label,HelpText,SortOrder', ' and Active eq 1')
      .catch(() => this._items(LISTS.requiredDocTypes, 'FacilityId,DocType,Active', ' and Active eq 1'));
    return toRequiredDocs(rows);
  }

  /** The member's own compliance flags, newest first, with staff's echoed outcome. */
  public async listMyFlags(): Promise<IMyFlag[]> {
    const rows: Row[] = await this._items(LISTS.complianceFlags, 'Id,FacilityId,SubmissionId,DocType,Reason,Note,Outcome', '');
    return rows.map(r => {
      const submissionId: string | undefined = text(r, 'SubmissionId');
      const docType: string | undefined = text(r, 'DocType');
      const reason: string | undefined = text(r, 'Reason');
      return submissionId && docType && DOC_TYPES.indexOf(docType as DocType) >= 0 && reason && FLAG_REASONS.indexOf(reason as FlagReason) >= 0
        ? { id: typeof r.Id === 'number' ? r.Id : 0, submissionId, docType: docType as DocType, reason: reason as FlagReason, note: text(r, 'Note'), outcome: outcomeOf(r) }
        : undefined;
    }).filter(defined).sort((a, b) => b.id - a.id).map(({ id: _id, ...f }) => f);
  }

  /** Raises a compliance flag for staff. Identity is the item author; nothing here decides anything. */
  public async submitFlag(input: IFlagInput, submissionId: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) { throw new Error('Avenue: flag is for a different facility.'); }
    const errors: string[] = validateFlag(input);
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    await writer.add(LISTS.complianceFlags, toFlagItem(input, submissionId));
  }

  /** The member's own messages to Flavors (any thread), with the echoed Outcome and staff Reply. An unreadable list is an empty one. */
  public async listMySupportMessages(): Promise<IMySupportMessage[]> {
    const select: string = 'Id,FacilityId,MessageId,ThreadId,Category,Subject,Body,Outcome,Reply,Created';
    // Attachments come with the item ($expand=AttachmentFiles); if that read fails, the messages still show without them.
    const rows: Row[] = await this._items(LISTS.supportMessages, `${select},AttachmentFiles`, '', 'AttachmentFiles')
      .catch(() => this._items(LISTS.supportMessages, select, ''));
    return rows.map(r => {
      const messageId: string | undefined = text(r, 'MessageId'), threadId: string | undefined = text(r, 'ThreadId') || text(r, 'MessageId'), category: string | undefined = text(r, 'Category'), subject: string | undefined = text(r, 'Subject');
      const attachments: { name: string; url: string }[] = attachmentFiles(r);
      // Any non-empty category is kept: categories are staff-managed, and a retired one must not hide a conversation.
      return typeof r.Id === 'number' && messageId && threadId && subject && category
        ? { id: r.Id, messageId, threadId, category, subject, body: text(r, 'Body') || '', outcome: outcomeOf(r), reply: text(r, 'Reply'), ...(text(r, 'Created') ? { created: text(r, 'Created') as string } : {}), ...(attachments.length ? { attachments } : {}) }
        : undefined;
    }).filter(defined);
  }

  /** Active paid items for private events in SortOrder; the built-in items when the list is missing or unreadable. No fee = quoted. */
  public async listEventItems(): Promise<IEventAddOn[]> {
    const rows: Row[] | undefined = await this._items(LISTS.eventItems, 'FacilityId,Title,ItemId,ItemGroup,FeeCents,AllowQuantity,SortOrder', ' and Active eq 1').catch((): undefined => undefined);
    if (!rows) { return EVENT_ADD_ONS.slice(); }
    const seen: string[] = [];
    return rows.slice().sort((a, b) => (count(a, 'SortOrder', -1e6, 1e6) ?? 1e6) - (count(b, 'SortOrder', -1e6, 1e6) ?? 1e6)).map((r): IEventAddOn | undefined => {
      const id: string | undefined = text(r, 'ItemId');
      const title: string | undefined = text(r, 'Title');
      const group: string | undefined = text(r, 'ItemGroup');
      if (text(r, 'FacilityId') !== this.facilityId || !id || seen.indexOf(id) >= 0 || !title || (group !== 'Equipment' && group !== 'Services')) { return undefined; }
      seen.push(id);
      // A fee that is not a whole number of cents is shown as quoted, never as a wrong price.
      const blank: boolean = r.FeeCents === null || r.FeeCents === undefined;
      return { id, group, title, quantity: r.AllowQuantity === true, feeCents: blank ? undefined : count(r, 'FeeCents', 0, 1e8) };
    }).filter(defined);
  }

  /** [PROPOSED] Active "About" choices from AvenueSupportCategories in SortOrder; the built-in list when it is missing, empty or unreadable. */
  public async listSupportCategories(): Promise<string[]> {
    const rows: Row[] = await this._items(LISTS.supportCategories, 'FacilityId,Title,SortOrder,Active', ' and Active eq 1').catch((): Row[] => []);
    const out: string[] = [];
    rows.slice().sort((a, b) => (count(a, 'SortOrder', -1e6, 1e6) ?? 0) - (count(b, 'SortOrder', -1e6, 1e6) ?? 0))
      .forEach(r => { const t: string | undefined = text(r, 'Title'); if (t && t.length <= 60 && out.indexOf(t) < 0) { out.push(t); } });
    return out.length > 0 ? out : SUPPORT_CATEGORIES.slice();
  }

  /** Sends one message. `threadId` is the thread being answered, or undefined to start a new one (the thread id is then the message id). */
  /**
   * With files: the same three steps as a document (item marked "Uploading" → attach each → clear the mark), so the flow
   * processes the message only once every file is on it. `categories`: the choices offered (default the built-in list).
   */
  public async submitSupportMessage(input: ISupportInput, messageId: string, threadId?: string, files: Array<Blob & { name: string }> = [], categories?: string[]): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) { throw new Error('Avenue: message is for a different facility.'); }
    if (!REF_ID.test(messageId) || (threadId !== undefined && !REF_ID.test(threadId))) { throw new Error('Avenue: invalid message id.'); }
    const errors: string[] = validateSupport(input, categories).concat(validateAttachments(files));
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    // Staff edit the topics (AvenueSupportCategories) and the flow refuses one that is not there: automatic messages name "Reservation", so use a live topic.
    const topics: string[] = await this.listSupportCategories();
    input = topics.indexOf(input.category) >= 0 ? input : { ...input, category: topics[0] };
    if (!SUPPORT_ATTACHMENTS_ENABLED || files.length === 0) {
      await writer.add(LISTS.supportMessages, toSupportItem(input, messageId, threadId));
      return;
    }
    const id: number = await writer.add(LISTS.supportMessages, { ...toSupportItem(input, messageId, threadId), Outcome: 'Uploading' });
    const used: string[] = [];
    for (const f of files) {
      // Two files with the same safe name would collide on the item: number the repeats.
      const base: string = safeFileName(f.name);
      let name: string = base;
      for (let n: number = 2; used.indexOf(name.toLowerCase()) >= 0; n++) { name = base.replace(/(\.[^.]*)?$/, `-${n}$1`); }
      used.push(name.toLowerCase());
      await writer.attach(LISTS.supportMessages, id, name, f);
    }
    await writer.update(LISTS.supportMessages, id, { Outcome: null });
  }

  /** The member's own event requests, newest first. */
  public async listMyEventRequests(): Promise<IMyEventRequest[]> {
    const rows: Row[] = await this._items(LISTS.eventRequests, 'Id,FacilityId,RequestId,Package,EventDate,Guests,Notes,Outcome,Reply', '');
    return rows.map(r => {
      const requestId: string | undefined = text(r, 'RequestId'), pkg: string | undefined = text(r, 'Package'), eventDate: string | undefined = ymd(text(r, 'EventDate'));
      return typeof r.Id === 'number' && requestId && eventDate && EVENT_PACKAGES.indexOf(pkg as EventPackage) >= 0
        ? { id: r.Id, requestId, pkg: pkg as EventPackage, eventDate, guests: typeof r.Guests === 'number' ? r.Guests : 0, notes: text(r, 'Notes'), outcome: outcomeOf(r), reply: withClientName(text(r, 'Reply') || '') || undefined }
        : undefined;
    }).filter(defined).sort((a, b) => b.id - a.id);
  }

  public async submitEventRequest(input: IEventInput, requestId: string, todayYmd: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) { throw new Error('Avenue: request is for a different facility.'); }
    if (!REF_ID.test(requestId)) { throw new Error('Avenue: invalid request id.'); }
    const errors: string[] = validateEvent(input, todayYmd);
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    await addWithNewFields(writer, LISTS.eventRequests, toEventItem(input, requestId), { ExtraHours: input.extraHours || undefined });
  }

  /** The member's own storage requests, newest first. */
  public async listMyStorageRequests(): Promise<IMyStorageRequest[]> {
    const rows: Row[] = await this._items(LISTS.storageRequests, 'Id,FacilityId,RequestId,Item,Quantity,Portion,RentalPeriod,Notes,Outcome,Reply', '');
    return rows.map(r => {
      const requestId: string | undefined = text(r, 'RequestId'), item: string | undefined = text(r, 'Item');
      return typeof r.Id === 'number' && requestId && STORAGE_ITEMS.indexOf(item as StorageItem) >= 0
        ? { id: r.Id, requestId, item: item as StorageItem, quantity: typeof r.Quantity === 'number' ? r.Quantity : 1, portion: text(r, 'Portion'), rentalPeriod: text(r, 'RentalPeriod'), notes: text(r, 'Notes'), outcome: outcomeOf(r), reply: withClientName(text(r, 'Reply') || '') || undefined }
        : undefined;
    }).filter(defined).sort((a, b) => b.id - a.id);
  }

  public async submitStorageRequest(input: IStorageInput, requestId: string): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (input.facilityId !== this.facilityId) { throw new Error('Avenue: request is for a different facility.'); }
    if (!REF_ID.test(requestId)) { throw new Error('Avenue: invalid request id.'); }
    const errors: string[] = validateStorage(input);
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    await writer.add(LISTS.storageRequests, toStorageItem(input, requestId));
  }

  /** The member's own team roster, including people made inactive (so a name can be brought back). */
  public async listMyTeam(): Promise<ITeamMember[]> {
    // IsFSM and CertNumber (Part 2 B4) may not exist yet (400 on an unknown column): fall back to the old select.
    const teamSelect: string = 'Id,FacilityId,TeamMemberId,PersonName,Role,Active';
    const rows: Row[] = await this._items(LISTS.teamMembers, `${teamSelect},IsFSM,CertNumber`, '').catch(() => this._items(LISTS.teamMembers, teamSelect, ''));
    return rows.map(r => {
      const teamMemberId: string | undefined = text(r, 'TeamMemberId'), personName: string | undefined = text(r, 'PersonName'), certNumber: string | undefined = text(r, 'CertNumber');
      return typeof r.Id === 'number' && teamMemberId && personName
        ? { id: r.Id, teamMemberId, personName, role: text(r, 'Role') === 'Lead' ? 'Lead' : 'Member', active: flag(r, 'Active') !== false,
          ...(flag(r, 'IsFSM') === true ? { isFSM: true } : {}), ...(certNumber ? { certNumber } : {}) } as ITeamMember
        : undefined;
    }).filter(defined);
  }

  /** `fsm` (Part 2 B4): the person holds the FSM certificate; its number is required then. Sent as IsFSM and CertNumber. */
  public async addTeamMember(name: string, role: 'Lead' | 'Member', teamMemberId: string, existing: ITeamMember[], fsm?: { certNumber: string }): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    if (!REF_ID.test(teamMemberId)) { throw new Error('Avenue: invalid id.'); }
    const cert: string = fsm ? fsm.certNumber.trim().slice(0, 100) : '';
    const errors: string[] = validateTeamName(name, existing).concat(fsm && !cert ? ['Enter the FSM Certificate Number.'] : []);
    if (errors.length > 0) { throw new Error(errors.join(' ')); }
    // Without the new columns the person is still added (no FSM details): the request is not lost.
    await addWithNewFields(writer, LISTS.teamMembers, toTeamItem(this.facilityId, name, role, teamMemberId), fsm ? { IsFSM: true, CertNumber: cert } : {});
  }

  /** Part 2 B4: marks an existing person as the FSM holder with their certificate number, or clears it. */
  public async setTeamMemberFsm(id: number, isFSM: boolean, certNumber: string): Promise<void> {
    const cert: string = certNumber.trim().slice(0, 100);
    if (isFSM && !cert) { throw new Error('Enter the FSM Certificate Number.'); }
    await this._requireWriter().update(LISTS.teamMembers, id, { IsFSM: isFSM, CertNumber: isFSM ? cert : null });
  }

  /** "Removing" a person turns them off; the row stays so history is not lost. Only the member's own rows can be changed (item permissions). */
  public async setTeamMemberActive(id: number, active: boolean): Promise<void> {
    await this._requireWriter().update(LISTS.teamMembers, id, { Active: active });
  }

  /** Published, unexpired notices: pinned first, then newest. */
  public async listNotices(nowMs: number = Date.now()): Promise<INotice[]> {
    // PublishAt may not exist on the live list yet: fall back to the old select rather than lose every notice.
    const rows: Row[] = await this._items(LISTS.notices, 'Id,FacilityId,Title,Body,PublishedAt,Category,Pinned,ExpiresAt,Audience,PublishAt', ' and Active eq 1')
      .catch(() => this._items(LISTS.notices, 'Id,FacilityId,Title,Body,PublishedAt,Category,Pinned,ExpiresAt,Audience', ' and Active eq 1'));
    return sortNotices(rows.map(r => toNotice(r, nowMs)).filter(defined));
  }

  /** [PROPOSED] Ids of notices the member has read on any device (own items). Rejects when the list does not exist yet. */
  public async listMyNoticeReads(): Promise<number[]> {
    const rows: Row[] = await this._items(LISTS.noticeReads, 'FacilityId,NoticeId', '');
    return rows.map(r => r.NoticeId).filter((n): n is number => typeof n === 'number');
  }

  /** [PROPOSED] Records notices as read, one own item per notice. Display convenience only; nothing trusts it. */
  public async markNoticesRead(ids: number[]): Promise<void> {
    const writer: IIntakeWriter = this._requireWriter();
    for (const id of ids.filter(n => Number.isInteger(n) && n > 0)) {
      await writer.add(LISTS.noticeReads, { Title: `Notice ${id}`, FacilityId: this.facilityId, NoticeId: id });
    }
  }

  private _requireWriter(): IIntakeWriter {
    if (!this._writer) {
      throw new Error('Avenue: requests cannot be sent from this page.');
    }
    return this._writer;
  }

  /** Confirmed bookings overlapping [fromUtc, toUtc). All pages are followed; never silently truncated. */
  public async listCalendar(fromUtc: string, toUtc: string): Promise<ICalendarEntry[]> {
    const from: string = new Date(fromUtc).toISOString();
    const to: string = new Date(toUtc).toISOString();
    const select: string = 'FacilityId,BookingId,ResourceId,Space,EquipmentIds,MemberDisplayName,StartUtc,EndUtc';
    const when: string = ` and StartUtc lt datetime'${to}' and EndUtc gt datetime'${from}'`;
    // ReservationType (Part 2 B2) may not exist yet (400 on an unknown column): fall back to the old select.
    const rows: Row[] = await this._items(LISTS.calendar, `${select},ReservationType`, when).catch(() => this._items(LISTS.calendar, select, when));
    return rows.map(r => toCalendarEntry(r, this.facilityId)).filter(defined);
  }

  private async _items(list: string, select: string, extraFilter: string, expand?: string): Promise<Row[]> {
    const own: string = this._authorId !== undefined && OWN_ITEMS.indexOf(list) >= 0 ? ` and AuthorId eq ${this._authorId}` : '';
    const filter: string = encodeURIComponent(`FacilityId eq '${this.facilityId}'${extraFilter}${own}`);
    let url: string | undefined =
      `${this._webUrl}/_api/web/lists/getbytitle('${list}')/items?$select=${select}${expand ? `&$expand=${expand}` : ''}&$filter=${filter}&$top=${PAGE_SIZE}`;
    const rows: Row[] = [];
    for (let page: number = 0; url; page++) {
      if (page >= MAX_PAGES) {
        throw new Error(`Avenue: ${list} query exceeded ${MAX_PAGES} pages; refusing to show a partial result.`);
      }
      const body: Row = ((await this._fetchJson(url)) || {}) as Row;
      if (!Array.isArray(body.value)) {
        throw new Error(`Avenue: unexpected response reading ${list}.`);
      }
      rows.push(...(body.value as Row[]));
      const next: unknown = body['@odata.nextLink'] || body['odata.nextLink'];
      url = typeof next === 'string' ? next : undefined;
    }
    return rows;
  }
}
