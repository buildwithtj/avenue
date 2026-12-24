// Made-up data and a pretend SharePoint, for the tests and the local preview (scripts/preview-staff.mjs). Not part of the web part.
import type { ILists, ListName } from './schema.generated';
import type { ITransport } from './store';

type Row = Record<string, unknown>;
export interface ISample extends ITransport { data: Record<string, Row[]>; log: { path: string; body: unknown; method: string }[]; fail?: string }
export const SAMPLE_FACILITY: string = 'flavors-hyattsville';

/** One SharePoint site held in memory: reads with the filters the store sends, and every write it makes. */
export function sampleSite(seed: { [K in ListName]?: Partial<ILists[K]>[] }): ISample {
  let next: number = 1000; const data: Record<string, Row[]> = {};
  Object.keys(seed).forEach(l => { data[l] = ((seed as Record<string, Row[]>)[l]).map((r, i) => ({ FacilityId: SAMPLE_FACILITY, Created: new Date(Date.now() - (i + 1) * 3600000).toISOString(), Id: i + 1, ...r })); });
  const parse = (p: string): { list: string; id?: number; rest: string } => { const m: RegExpExecArray | null = /^lists\/getbytitle\('(\w+)'\)\/items(?:\((\d+)\))?(.*)$/.exec(p); if (!m) { throw new Error(`Unexpected request: ${p}`); } return { list: m[1], id: m[2] ? Number(m[2]) : undefined, rest: m[3] }; };
  const site: ISample = {
    data, log: [],
    get: async path => {
      const { list, id, rest } = parse(path); if (site.fail === list) { throw new Error('SharePoint returned 500.'); } const rows: Row[] = data[list] || [];
      if (rest.indexOf('/File') === 0) { return { Name: 'sample.pdf', ServerRelativeUrl: `/sites/Avenue/${list}/sample ${id}.pdf` }; }
      if (rest.indexOf('/AttachmentFiles') === 0) { return { value: [] }; }
      const f: string = decodeURIComponent((/\$filter=([^&]*)/.exec(rest) || ['', ''])[1]);
      const cuts: RegExpMatchArray | [] = f.match(/(\w+) (ge|lt|gt|le) datetime'[^']+'/g) || [];
      // Text filters are obeyed only on the narrow reads (a run's answers); FacilityId is on every row.
      const eq: [string, string][] = []; f.replace(/(\w+) eq '((?:[^']|'')*)'/g, (all: string, c: string, v: string) => { if (c !== 'FacilityId') { eq.push([c, v.replace(/''/g, "'")]); } return all; });
      return { value: rows.filter(r => eq.every(([c, v]) => String(r[c]) === v) && (cuts as string[]).every(c => { const [col, op, at] = c.split(' '); const a: number = Date.parse(String(r[col])); const b: number = Date.parse(at.slice(9, -1)); return op === 'ge' ? a >= b : op === 'gt' ? a > b : op === 'lt' ? a < b : a <= b; })).sort((a, b) => Number(b.Id) - Number(a.Id)).map(r => ({ ...r })) };
    },
    post: async (path, body, headers) => {
      const { list, id, rest } = parse(path); const method: string = rest.indexOf('/recycle') === 0 ? 'recycle' : rest.indexOf('/AttachmentFiles') === 0 ? 'attach' : id ? 'update' : 'add';
      if (site.fail === list) { throw new Error('This account does not have access to this.'); }
      site.log.push({ path: list, body, method }); const rows: Row[] = data[list] || (data[list] = []);
      if (method === 'recycle') { data[list] = rows.filter(r => r.Id !== id); return {}; }
      if (method === 'attach') { return {}; }
      if (method === 'update') { if (!headers || headers['X-HTTP-Method'] !== 'MERGE') { throw new Error('Not a merge.'); } data[list] = rows.map(r => (r.Id === id ? { ...r, ...(body as Row), Modified: new Date().toISOString() } : r)); return {}; }
      const row: Row = { ...(body as Row), Id: ++next, Created: new Date().toISOString() }; rows.push(row); return row;
    }
  };
  return site;
}

const H: number = 3600000; const hour: number = Math.floor(Date.now() / H) * H;
const at = (h: number): string => new Date(hour + h * H).toISOString();
const day = (d: number): string => `${new Date(Date.now() + d * 24 * H).toISOString().slice(0, 10)}T12:00:00Z`;
const PEOPLE: [string, string, string][] = [['Bright Bowl Kitchen', 'bright@example.com', 'cook-30'], ['La Mesa Catering', 'lamesa@example.com', 'cook-60'], ['Oak & Ember Barbecue Company of Prince George\'s County', 'a.very.long.address.for.oak.and.ember.barbecue@example.com', 'mobile-food'], ['Tierra', 'tierra@example.com', 'cook-30'], ['Sunday Pie', 'sunday@example.com', 'cook-30'], ['Noor Foods', 'noor@example.com', 'cook-60']];
/** A busy day at a made-up kitchen. */
export function sampleData(): { [K in ListName]?: Partial<ILists[K]>[] } {
  const M = (i: number): string => PEOPLE[i][1]; const F: string = SAMPLE_FACILITY;
  const answers = (bad: boolean): string => JSON.stringify([{ q: 'Handwashing sinks are stocked', a: 'Yes' }, { q: 'Fridge temperature', a: bad ? '46' : '38', ok: !bad }]);
  return {
    AvenueFacilities: [{ FacilityId: F, Title: 'Flavors Culinary Hub | Hyattsville', TimeZone: 'America/New_York', EntryGraceMinutes: 15, ExitGraceMinutes: 15, EarlyEntryMinutes: 15, CleanupMinutes: 30, MinBookingMinutes: 120, MaxBookingMinutes: 720, BookingStepMinutes: 30, MaxCompaniesInKitchen: 6, CheckoutAlertMinutes: 30, MinPrepTables: 1, StaffAlertEmail: '', StripeBillingOn: true, SensorsOn: true, TestToolsOn: true, StripeAccountId: 'acct_sample', StripeChargesEnabled: false, StripeStatusNote: 'bank account missing' }],
    AvenueStaffCapabilities: [{ StaffEmail: 'helper@example.com', Title: 'helper@example.com', ApproveBookings: true, ManageDocuments: true, ViewPayments: false, ManageMembers: false, PostNotices: true, ManageEquipment: false, ViewEnvironment: true }],
    AvenueEquipment: ([['Gas Stove #1', 'Stove'], ['Gas Stove #2', 'Stove'], ['Convection Oven #1', 'Oven'], ['Flat Top Grill', 'Grill'], ['Prep Table #1', 'Prep table'], ['Prep Table #2', 'Prep table'], ['Reach-In Fridge', 'Fridge']] as [string, string][]).map(([Title, Category], i) => ({ Title, Category, EquipmentId: Title.toLowerCase().replace(/ /g, '-'), Kind: Category === 'Prep table' ? 'Prep table' : 'Equipment', SortOrder: i * 10, Active: i !== 6, BookableByMembers: true, Location: 'Main kitchen' })),
    AvenueEventItems: ([['Chairs', 'Equipment', null, true], ['Table Settings', 'Equipment', 450, true], ['Event Staff', 'Services', null, true]] as [string, string, number | null, boolean][]).map(([Title, ItemGroup, FeeCents, AllowQuantity], i) => ({ Title, ItemGroup, FeeCents, AllowQuantity, ItemId: Title.toLowerCase().replace(/ /g, '-'), SortOrder: i * 10, Active: i !== 2 })),
    AvenueDiningTables: [1, 2, 3].map(n => ({ Title: `t${n}`, TableId: `t${n}`, Seats: 4, Active: true })),
    AvenuePlans: [{ Title: 'Cook Station, 30 Hours', PlanId: 'cook-30', MonthlyHours: 30, ExtraHourRate: 35, PriceCents: 75000, CardPriceCents: 77250, OpenToNew: true, Active: true }, { Title: 'Cook Station, 60 Hours', PlanId: 'cook-60', MonthlyHours: 60, ExtraHourRate: 32, PriceCents: 130000, Active: true }, { Title: 'Mobile Kitchen', PlanId: 'mobile-food', MonthlyHours: 20, PriceCents: 50000, Active: true }],
    AvenueMembers: PEOPLE.map(([BusinessName, MemberId, PlanId], i) => ({ Title: BusinessName, BusinessName, MemberId, PlanId, CollectionDay: i + 1, Status: i === 4 ? 'Onboarding' : 'Active', PaymentStatus: i === 1 ? 'PastDue' : 'Current', PayMethod: i % 2 ? 'Card' : 'Bank', Created: at(-900 + i) })),
    AvenueBookings: [
      { BookingId: 'b1', MemberId: M(0), Space: 'Kitchen', EquipmentIds: 'gas-stove-#1;prep-table-#1', StartUtc: at(20), EndUtc: at(24), Status: 'Pending', RequestedAt: at(-3), ReservationType: 'Cook Station' },
      { BookingId: 'b2', MemberId: M(2), Space: 'Kitchen', EquipmentIds: 'gas-stove-#1', StartUtc: at(22), EndUtc: at(26), Status: 'Pending', RequestedAt: at(-2), ReservationType: 'Cook Station', OverlapNote: 'Overlaps another request' },
      { BookingId: 'b3', MemberId: M(1), Space: 'Kitchen', EquipmentIds: 'convection-oven-#1;prep-table-#2', StartUtc: at(-2), EndUtc: at(2), Status: 'Approved', RequestedAt: at(-50), DecidedAt: at(-48), ReservationType: 'Cook Station', ExtensionTo: at(4), ExtensionRequestedAt: at(-1) },
      { BookingId: 'b4', MemberId: M(3), Space: 'Kitchen', EquipmentIds: 'flat-top-grill', StartUtc: at(-3), EndUtc: at(3), Status: 'Approved', RequestedAt: at(-60), MissedCheckInAt: at(-2), ReservationType: 'Cook Station' },
      { BookingId: 'b5', MemberId: M(5), Space: 'Whole facility', EquipmentIds: '', PeopleCount: 40, StartUtc: at(70), EndUtc: at(78), Status: 'Approved', RequestedAt: at(-90), ReservationType: 'Private Event' },
      { BookingId: 'b6', MemberId: M(0), Space: 'Kitchen', EquipmentIds: 'gas-stove-#2', StartUtc: at(-12), EndUtc: at(-8), Status: 'Approved', RequestedAt: at(-90), ExitFlaggedAt: at(-7), ReservationType: 'Cook Station' },
      { BookingId: 'b7', MemberId: M(3), Space: 'Kitchen', EquipmentIds: 'gas-stove-#2', StartUtc: at(44), EndUtc: at(48), Status: 'Approved', RequestedAt: at(-20), CancelRequestedAt: at(-1), ReservationType: 'Cook Station' }],
    AvenueCheckIns: [{ BookingId: 'b3', MemberId: M(1), Kind: 'Entry', Answers: answers(true), AllPassed: false, CriticalFail: true, SubmittedAt: at(-2), SubmissionId: 'c1', PersonName: 'Ana' }, { BookingId: 'b6', MemberId: M(0), Kind: 'Entry', Answers: answers(false), AllPassed: true, SubmittedAt: at(-12), SubmissionId: 'c2', PersonName: 'Lee' }],
    AvenueEventChecklists: [{ SubmissionId: 'e1', CaseId: 'ev1', MemberId: M(5), Phase: 'Arrival', Answers: answers(false), AllPassed: true, SubmittedAt: at(-5), PersonName: 'Noor' }],
    AvenueStaffChecklistItems: ['KOS', 'FoodCompliance'].reduce<Partial<ILists['AvenueStaffChecklistItems']>[]>((a, k) => a.concat([['1', 'Opening', 'Exhaust hood is running', 'YesNo'], ['2', 'Opening', 'Walk-in temperature', 'Temp'], ['3', 'Safety', 'Fire extinguisher is in place', 'PassFail']].map(([ItemNo, Section, Prompt, Response], i) => ({ ChecklistKey: k, ItemKey: `${k}-${ItemNo}`, ItemNo, Section, Prompt, Response, Critical: i === 2, SortOrder: i, Active: true }))), []),
    AvenueStaffChecklistRuns: [{ RunId: 'r1', ChecklistKey: 'FoodCompliance', RunDay: day(0).slice(0, 10), StaffEmail: 'owner@example.com', Status: 'Open', OperatorMemberId: M(1), OperatorName: 'La Mesa Catering' }],
    AvenueMemberDocuments: [['County food permit', -5, 'Expired', true], ['Liability insurance', 12, 'Expiring', true], ['Food safety manager', 200, 'Current', false], ['Vehicle registration', 90, 'Current', false]].map(([DocType, d, DocStatus, Verified], i) => ({ MemberId: M(i === 3 ? 2 : i), DocType: DocType as string, ExpiryDate: day(d as number), IssueDate: day(-300), DocStatus: DocStatus as string, Verified: Verified as boolean, SourceSubmissionId: `s${i}` })),
    AvenueDocumentFiles: [{ SourceSubmissionId: 's0', Title: 'permit.pdf' }],
    AvenueRequiredDocTypes: [['County food permit', 'All members'], ['Liability insurance', 'All members'], ['Food safety manager', 'All members'], ['Vehicle registration', 'Mobile kitchen only']].map(([DocType, AppliesTo], i) => ({ Title: DocType, DocType, AppliesTo, Active: true, SortOrder: i })),
    AvenueComplianceCases: [{ MemberId: M(3), DocType: 'Liability insurance', Reason: 'The name on the certificate does not match', Status: 'Open', Active: false }, { MemberId: M(1), DocType: '', Reason: 'Permit under review', Status: 'Hold', Active: true }],
    AvenueComplianceOverrides: [{ MemberId: M(0), Reason: 'Renewal is at the county office', Active: true }],
    AvenueHaccpAnswers: [{ MemberId: M(0), SubmissionId: 'h1', MenuText: 'Rice bowls\nSalads', RawP1: 'No raw meat', Packaging: 'Paper bowls', ShelfLife: '2 days', Storage: 'Reach-in', SubmittedAt: at(-30), ReviewStatus: 'Submitted' }],
    AvenueApplicants: [{ ApplicantId: 'a1', Email: 'newplace@example.com', BusinessName: 'New Place', ContactName: 'Sam Ortiz', PlanId: 'cook-30', CollectionDay: 3, TeamSize: 2, Stage: 'Onboarding', PaidAt: at(-90), InviteSent: true }, { ApplicantId: 'a2', Email: 'wait@example.com', BusinessName: 'Waiting Co', ContactName: 'Kim', PlanId: 'mobile-food', Stage: 'InviteNeeded', PaidAt: at(-20) }, { ApplicantId: 'a3', Email: 'late@example.com', BusinessName: 'Late Co', Stage: 'PaymentPending', ExpiresAt: at(-20) }],
    AvenueHoursLedger: PEOPLE.map((p, i) => ({ EntryId: `l${i}`, ChargeKey: `l${i}`, MemberId: p[1], BookingId: `b${i}`, Period: new Date().toISOString().slice(0, 7), Hours: 6 + i * 6, Reason: 'Booking' })),
    AvenueInvoices: [['open', 77250, -4], ['paid', 130000, -20], ['open', 50000, 9]].map(([Status, AmountDueCents, d], i) => ({ InvoiceId: `in${i}`, MemberId: M(i), Number: `F-00${i}`, Kind: 'Plan', Status: Status as string, AmountDueCents: AmountDueCents as number, AmountPaidCents: Status === 'paid' ? AmountDueCents as number : 0, DueDate: day(d as number), HostedUrl: 'https://example.com/', StripeCreated: 1000 + i, Lines: '[{"description":"Cook Station, 30 Hours","amount":75000}]' })),
    AvenueSupportCategories: ['Billing', 'Kitchen', 'Reservations'].map((Title, i) => ({ Title, SortOrder: i * 10, Active: true })),
    AvenueSupportCases: [{ CaseId: 'q1', ThreadId: 't1', MemberId: M(0), Category: 'Kitchen', Subject: 'The oven door sticks', LastMessage: 'It does not close.', Status: 'Open', CreatedAt: at(-4) }, { CaseId: 'q2', ThreadId: 't2', MemberId: M(1), Category: 'Billing', Subject: 'Invoice question', LastMessage: 'Why two charges?', StaffReply: 'One is a hold.', RepliedAt: at(-20), RepliedBy: 'staff', Status: 'Answered', CreatedAt: at(-30) }],
    AvenueSupportMessages: [{ MessageId: 'm1', ThreadId: 't1', Subject: 'The oven door sticks', Body: 'It does not close.' }],
    AvenueNotices: [{ Title: 'Hood cleaning on Monday', Body: 'The hood is off from 6 to 8 AM.', PublishedAt: at(-30), Active: true, Category: 'Maintenance', Pinned: true, ExpiresAt: at(40) }],
    AvenueNoticeDrafts: [{ Title: 'Holiday hours', Body: 'We close at noon.', State: 'Draft', Category: 'General', ExpiresAt: at(20) }, { Title: 'Old news', Body: 'Gone', State: 'Withdrawn', WithdrawnAt: at(-50), WithdrawnBy: 'owner@example.com' }],
    AvenueStaffMessages: [{ Title: 'Reminder', Heading: 'Reminder', Message: 'Please label your shelves.', Audience: 'All active members', State: 'Sent', RecipientCount: 5, SentAt: at(-60), Outcome: 'Sent to 5 members.' }, { Title: 'Draft', Heading: 'Draft', Message: 'Later', Audience: 'All active members', State: 'Draft' }],
    AvenueEventCases: [{ CaseId: 'ev1', RequestId: 'r1', MemberId: M(5), Package: 'Opulence', EventDate: day(20), Guests: 40, Status: 'Requested', Notes: 'Reserves the entire facility.\nStart: 6:00 PM EST\nHours: 8 (Opulence 6 + 2 additional)\nDecor request: White and gold\nPaid equipment: Chairs x 20 ($40.00)\nKitchen equipment: Gas Stove #1, Prep Table #2\nMember notes: Birthday\nTotal: Opulence $1,200.00 + Additional Hours 2 x $100.00 + Event Cleaning $250.00 + Paid Add-Ons $40.00 = $1,690.00. Refundable deposit $500.00 (separate).' }, { CaseId: 'ev2', RequestId: 'r2', MemberId: M(0), Package: 'Simplicity', EventDate: day(40), Guests: 20, Status: 'Approved', QuoteCents: 90000 }],
    AvenueStorageCases: [{ CaseId: 'st1', RequestId: 'r3', MemberId: M(3), Item: 'Dry storage shelf', Quantity: 1, Status: 'Requested', RentalPeriod: 'Monthly', Portion: 'Full' }],
    AvenueSensors: [['Walk-In Cooler', 'Storage Room', 34, 41], ['Dish Machine', 'Sink Room', 120, 180], ['Freezer', 'Storage Room', -10, 5]].map(([UnitName, Room, MinF, MaxF], i) => ({ Title: UnitName as string, SensorId: `sw${i}`, UnitName: UnitName as string, UnitType: 'Unit', Room: Room as string, MinF: MinF as number, MaxF: MaxF as number, Active: true })),
    AvenueSensorLatest: [{ SensorId: 'sw0', ReadAt: new Date().toISOString(), ValueF: 44.2, Battery: 90 }, { SensorId: 'sw1', ReadAt: at(-1), ValueF: 150 }],
    AvenueSensorHourly: Array.from({ length: 20 }, (_, i) => ({ HourKey: `k${i}`, SensorId: 'sw0', HourUtc: at(-i), MinF: 37, MaxF: 39 + (i ? 0 : 6), AvgF: 38, Count: 12, OutOfRangeCount: i ? 0 : 3 })),
    AvenueTempExcursions: [{ ExcursionId: 'x1', SensorId: 'sw0', StartedAt: at(-1), PeakF: 45, State: 'Open' }],
    AvenueTeamMembers: [{ Title: 'Ana', PersonName: 'Ana Ruiz', Role: 'Cook', Active: true, IsFSM: true, CertNumber: '123', ...{ Author: { EMail: M(0) } } }],
    AvenueChecklistQuestions: ['Entry', 'Exit'].reduce<Partial<ILists['AvenueChecklistQuestions']>[]>((a, Kind) => a.concat([['Hands are washed', 'c'], ['Surfaces are clean', '-'], ['Fridge temperature', '-']].map(([t, c], i) => ({ Kind, SortOrder: (i + 1) * 10, Active: true, QuestionKey: `${Kind}${i}`, Question: `Part 1|Hygiene|yn|${c}|${t}` }))), [])
  };
}
