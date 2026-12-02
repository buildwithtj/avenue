# Provisioning on the shared site, 30 Nov 2026

Site `https://bstreethq.sharepoint.com/sites/Avenue`. Run by REST from a browser tab signed in as `automations@` (IsSiteAdmin true; the developer chose this account). Scope: `docs/CONTRACT_30NOV.md` (add lists, columns, choices, inactive or staff-only rows; no change to existing behaviour). No e-mail, no member created, no flow opened. All Boolean columns were created with default No (the proposed helper `fieldXml` would default them to Yes; deliberately not used for Booleans).

## 1. AvenueFacilities
Columns created: `PaymentsRequired` (No), `StripeBillingOn` (No), `TestToolsOn` (Yes). Row `flavors-hyattsville` (Id 1) set to No / No / Yes. This is the only existing row changed. Previous Modified: `2026-11-27T07:50:48Z`; new Modified `2026-11-29T20:40:21Z`. After the update no list showed unexpected new rows (item counts of bookings, check-ins, submissions, support lists unchanged).

## 2. New lists (versioning on, staff only)
`AvenueStaffChecklistItems` (10 columns), `AvenueStaffChecklistRuns` (18), `AvenueStaffChecklistAnswers` (9), `AvenueEventChecklists` (12), `AvenueHaccpAnswers` (15). Internal names equal the names in `schema/staff-checklists.proposed.json`; read back and matching. Indexed: FacilityId, RunId, ItemKey, SubmissionId, MemberId where the JSON says so; unique: `AvenueStaffChecklistItems.ItemKey`, `AvenueStaffChecklistRuns.RunId`.

## 3. Permissions (read back)
Inheritance broken, nothing copied, same three assignments as `AvenueSupportCases`: `Avenue Automations` (user, principal 6) Full Control, `Avenue Flavors Staff` (group 10) Contribute, `Avenue Flavors Owner` (group 11) Contribute. Members: no access. Note: the shared `access.private` class in `lists.v2.json` lists only Staff and Owner; the live private lists also carry the Automations Full Control assignment, which is what was copied.

## 4. Columns and choices on existing lists
| List | Change |
|---|---|
| AvenueMemberDocuments | columns `VerifiedBy`, `VerifiedAt`, `RejectedAt`, `RejectedBy`, `RejectedReason` |
| AvenueCheckInSubmissions.Kind | + `EventArrival`, `EventDeparture` (now 5 values) |
| DocType on AvenueDocumentSubmissions, AvenueMemberDocuments, AvenueDocumentFiles, AvenueRequiredDocTypes | + 8 values from `schema/doctypes.seed.mjs` (11 to 19): Government ID front, Government ID back, HACCP questionnaire, Business logo, Menu, Vehicle registration, License plate number, Floor plan |
| AvenueRequiredDocTypes | columns `Section`, `AppliesTo`, `Label`, `HelpText`, `InputKind`, `SortOrder` (needed to load the seed) |
| AvenueChecklistQuestions | columns `QuestionKey` (indexed), `ChecklistId`, `Audience`, `Part`, `Section`, `ItemNo`, `AnswerType`, `Critical` (No), `Options`, `Extra`, `AppliesWhen`; Kind + `Arrival`, `Departure`, `Preop`, `Shift` |

Mismatch to align: `staff-checklists.proposed.json` `addChoices` lists "Government photo ID" and the other names; the seed file has "Government ID front" and "Government ID back". Per the orchestrator only the seed names were added; the staff agent should use these. Existing choice values were kept (read, appended, written back). DocType choices on `AvenueComplianceFlags` and `AvenueComplianceCases` were NOT changed live (`lists.v2.json` already shows the 8 values there: not applied, so those two entries are ahead of the site). `ExpiryDate` on the document lists is not required (unchanged).

## 5. Seed (report first, then applied)
Report counts matched `docs/SEED_29NOV_DRYRUN.md`: 141 staff items, 8 new doc types, member 105 (70 Entry, 35 Exit) and event 49 (24 Arrival, 25 Departure). Loaded through a local file server on this Mac read by the tab (`127.0.0.1`, stopped afterwards); upsert by key, no existing key found, no failures.
| List | Rows added | State |
|---|---|---|
| AvenueStaffChecklistItems | 141 (KOS 70, FoodCompliance 71) | Active = Yes (staff-only list; the dry run said inactive, the task said active) |
| AvenueChecklistQuestions | 154 (member 105, event 49) | Active = No. Mode A. The food-compliance and KOS sets were NOT put here (they are in the staff list instead). |
| AvenueRequiredDocTypes | 8 new types | Active = No |
Existing rows not touched. Before and after: `AvenueChecklistQuestions` had 18 rows (Ids 6-23: "Kitchen Clean?" plus 17 `demo-md-q-*`; the brief said 6 "Sample:" rows, the live list actually held these 18), all Active, unchanged, and Active = Yes is still exactly Ids 6-23 of 172 rows. `AvenueRequiredDocTypes` Ids 1-7 still the only active rows (15 total). The live portal reads `Active eq 1` on both lists (`apps/member-spfx/src/avenue/readSource.ts` lines 528 and 627), so the new rows are invisible to it. The 5 existing doc types were not given Section/AppliesTo/Label/HelpText/SortOrder (the dry run proposed it; left for a later step). Not loaded: HACCP rows (no seed), AvenueEventChecklists/Runs/Answers/HaccpAnswers rows (flows write them).

**Update 1 Dec 2026:** the member (105) and event (49) rows of `AvenueChecklistQuestions` are now ACTIVE, the 105 member rows rewritten to the sectioned Question form, and 7 of the 8 new `AvenueRequiredDocTypes` rows are active (License plate number still inactive). See `docs/REAL_DATA_AUDIT_1DEC.md`.

## 6. Not done
No members, invitations, flows, Power Automate, e-mail. Not checked: that no flow triggers on the newly loaded lists (Power Automate was not opened; only the item counts of other lists were compared).

## 7. Rollback (one id at a time, recycle)
1. Rows: recycle the 141 items of `AvenueStaffChecklistItems` (or delete the list); the 154 `AvenueChecklistQuestions` rows with Ids above 23 (QuestionKey `mc-q*`, `ev-*`); the 8 `AvenueRequiredDocTypes` rows with Ids above 7.
2. Delete the 5 new lists.
3. Delete columns: Facilities `PaymentsRequired`, `StripeBillingOn`, `TestToolsOn` (set the row back; Modified cannot be restored); MemberDocuments 5 columns; RequiredDocTypes 6 columns; ChecklistQuestions 11 columns.
4. Remove the added choices (Kind: EventArrival, EventDeparture, Arrival, Departure, Preop, Shift; the 8 DocType values) only if no row uses them.

## 8. 1 Dec 2026 (R5 switches, `docs/SWITCHES_CONTRACT.md`), by REST as `automations@` ("Avenue Automations")
Columns created on `AvenueFacilities` (internal name = display name; `createfieldasxml`, read back):
| Column | Type | Default | Row `flavors-hyattsville` (Id 1) |
|---|---|---|---|
| `MemberEmailsOn` | Yes/No | Yes | Yes |
| `RenewalRemindersOn` | Yes/No | No | No |
| `StripeEmailsOn` | Yes/No | No | No |
| `DiscountCouponOn` | Yes/No | Yes | Yes |
| `OverageBillingOn` | Yes/No | No | No |
| `SensorsOn` | Yes/No | Yes | Yes |
| `StripeAccountId` | Single line text | none | empty |
| `StripeDetailsSubmitted`, `StripeChargesEnabled`, `StripePayoutsEnabled` | Yes/No | No | No |
| `StripeStatusAt` | Date and time | none | empty |
| `StripeStatusNote` | Multiple lines, plain text | none | empty |
| `ReplyToEmail` | Single line text | none | empty (not set) |
| `FromName` | Single line text | none | `Flavors Culinary Hub` |
`StaffAlertEmail` was not touched (still empty). The row's existing values were left as found (at the time: PaymentsRequired Yes, StripeBillingOn Yes, TestToolsOn Yes, set by someone else after section 1).
Choice added: `AvenueHostRequests.Kind` + `ConnectStatus` (now Join, PaymentPortal, AccountLink, EventInvoice, CancelSubscription, ConnectStatus).
Power BI read access (developer approved "Yes, read-only"): site user 13 (`developer@poweredbyavenue.com`, existing site user, no `ensureuser`) given Read (1073741826) at list level on `AvenueInvoices`, `AvenueCheckIns`, `AvenueMemberDocuments` (all three already had unique permissions; no inheritance broken, no item touched). Read back: Automations Full Control, Flavors Staff Contribute, Flavors Owner Contribute, Avenue Developer Read. Rollback: `lists/getbytitle('<list>')/roleassignments/removeroleassignment(principalid=13,roledefid=1073741826)` on each.
Rollback: delete each new column (`fields/getbyinternalnameortitle('<name>')/deleteobject()`); remove `ConnectStatus` from the Kind choices only if no row uses it. A flow that reads a deleted switch treats it as missing (MemberEmailsOn = ON, the others OFF), so deleting is safe for the flows.
