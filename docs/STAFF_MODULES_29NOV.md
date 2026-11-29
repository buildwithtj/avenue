# Staff console modules from the client documents (29 Nov 2026)

Status: generated and validated (`python3 gen.py && python3 check.py`: OK, 2209 controls in 30 files). **Not pasted into Studio, not run, no data written.** Staging app only ("Avenue Staff Console (Staging)"); the client's live app is untouched. No mail, no flows, no SharePoint writes. Formulas are written offline and unverified.

Sources: `references/client-2026-11-29/` (KOS daily operations, Food compliance, Member check-in / food-safety, Event arrival / departure, Onboarding required documents, HACCP questionnaire). Generator: `apps/staff-powerapps/gen_modules.py` (run from the end of `gen.py`). Proposed schema: `schema/staff-checklists.proposed.json` (lists.v2.json not edited).

## Screens added (all reached from More; capability gate `ManageDocuments`, usability only, Q-15)
| Screen | File | What it does |
|---|---|---|
| Screen25 KOS daily operations | `kosrun.pa.yaml` | Start today's run (facility status, members on site, prior open issues, incident log reviewed), answer items by section (Yes / No / N/A, Pass / Fail with temperature, note), progress and finding counts, sign off with `User().Email`, run history. |
| Screen26 Food compliance | `foodrun.pa.yaml` | Same pattern per operator (member picked at start). C / NC / COS / NA buttons, result Cleared to operate / with conditions / Not cleared. A critical NC blocks "Cleared to operate". |
| Screen27 Member session checklists | `sessions.pa.yaml` | Sessions from `AvenueCheckIns` (failed first, filter All / Needs follow-up / Failed). Answers listed with critical No first; log follow-up and resolve. |
| Screen28 Event checklists | `eventchecks.pa.yaml` | Arrival and departure checklists per event, same answers panel, Mark reviewed with note. |
| Screen29 Onboarding documents | `onboarding.pa.yaml` | Member list; required-list matrix (Section A all members, Section B only when the plan group is "Mobile Kitchen", no CIVICS item), status Missing / To verify / Verified / Rejected / Expired, Verify and Reject with required reason. |
| Screen30 HACCP answers | `haccp.pa.yaml` | The 4 questions (menu, raw ingredients by Process 1/2/3, packaging, shelf life, storage) per member; Accept or Return with note. |

Also: six cards on More (Screen12), four read / delete-test-rows rows on Data admin (Screen24), `check.py` allowlists (Screen1..30, five data sources, `Distinct`), `release.py` module mapping (KOS, Food, Sessions = checkin; Events = events; Onboarding, HACCP = documents).

## Lists and columns
Existing: `AvenueCheckIns` (Answers JSON q/a, AllPassed, ResolvedAt/By/Note, PersonName), `AvenueMembers`, `AvenuePlans` (PlanGroup), `AvenueMemberDocuments` (DocType, Verified, SupersededBy, UploadedBy, ExpiryDate, DocStatus), `AvenueStaffCapabilities`, `AvenueFacilities`.

[PROPOSED] new lists (all staff-only, see the JSON for full columns):
- `AvenueStaffChecklistItems`: ChecklistKey (KOS, FoodCompliance), ItemKey, Section, ItemNo, Prompt, Critical, Response (YesNo, PassFail, Temp, CNC, Text), SortOrder, Active. Seeded by the data agent from the two documents.
- `AvenueStaffChecklistRuns`: RunId, ChecklistKey, RunDay (text yyyy-mm-dd, facility time), StaffEmail, Status (Open, Signed off), OperatorMemberId/Name, FacilityStatus, MembersOnSite, PriorOpenIssues, IncidentLogReviewed, Result, Notes, IssueCount, CriticalCount, SignedOffBy/At.
- `AvenueStaffChecklistAnswers`: RunId, ItemKey, Section, Critical, Answer, Value, AnsweredBy/At (one row per run and item, upserted).
- `AvenueEventChecklists`: SubmissionId, CaseId, MemberId, Phase (Arrival, Departure), Answers (JSON), AllPassed, SubmittedAt, PersonName, ReviewedAt/By, ReviewNote. Written by a flow from a member-side intake list (owned by the member-side agent); UNKNOWN whether it will reuse this name or `AvenueCheckIns` with new Kinds.
- `AvenueHaccpAnswers`: MemberId, MenuText, RawP1, RawP2, RawP3, Packaging, ShelfLife, Storage, SubmittedAt, ReviewStatus (Submitted, Accepted, Returned), ReviewedBy/At, ReviewNote. Same intake note as above.

[PROPOSED] additions to existing lists:
- `AvenueMemberDocuments`: VerifiedBy, VerifiedAt, RejectedAt, RejectedBy, RejectedReason.
- DocType choices (MemberDocuments, DocumentSubmissions, DocumentFiles): Government photo ID, HACCP questionnaire, Business logo, Menu, Vehicle registration, License plate number, Floor plan. Matrix mapping to the existing choices: Workers comp or waiver, Food safety manager (certificate), Food manager card, MD good standing, Liability insurance (COI).
- `AvenueCheckIns.Answers` JSON optional keys: n (note), t (temperature), c ("true" = critical). Without them the screen still flags a question containing "CRITICAL" and answers No / Fail / NC / blank.

Assumptions: the required-document matrix is a literal table in `gen_modules.py` (`OB_TBL`) taken from the client list (items 8 and 9 merged into A3, which the client lists twice); move it to `AvenueRequiredDocTypes` plus an AppliesTo column if the client wants it editable. KOS and Food tables (temperature log, inventory, incident log, signatures) are modelled as item rows (Temp or Text), not as free-form tables. Rejecting or returning sends no e-mail; telling the member is a manual step until a flow is approved.

## Paste order in the staging app ("Avenue Staff Console (Staging)")
Prerequisite: the [PROPOSED] lists and columns exist on the staging site (an admin step, not done) and the data sources are added in Studio: `AvenueStaffChecklistItems`, `AvenueStaffChecklistRuns`, `AvenueStaffChecklistAnswers`, `AvenueEventChecklists`, `AvenueHaccpAnswers`; refresh `AvenueMemberDocuments`, `AvenueCheckIns`, `AvenueMembers`, `AvenuePlans`.
1. Add blank screens in this order and set their names exactly: Screen25, Screen26, Screen27, Screen28, Screen29, Screen30.
2. For each: click the canvas, paste the file: Screen25 `kosrun.pa.yaml`, Screen26 `foodrun.pa.yaml`, Screen27 `sessions.pa.yaml`, Screen28 `eventchecks.pa.yaml`, Screen29 `onboarding.pa.yaml`, Screen30 `haccp.pa.yaml`.
3. Clear and repaste `more.pa.yaml` on Screen12 (new cards; Cmd+A, Delete first, control names are app-wide unique). Optionally repaste `dataadmin.pa.yaml` on Screen24 the same way.
4. Fix formula errors Studio shows (likely: `Distinct` dropdown `.Selected.Result`, `ParseJSON` rows in the answers gallery, `Classic/Toggle` in the KOS start panel).
5. Test on the staging site with `gaptest-` data only; remove test rows by explicit id (Data admin, "Staff checklist runs" etc.). No forms are generated here (no `Layout` paste issue).
6. Check by hand: sign-off blocked until every item answered; critical NC blocks "Cleared to operate"; Reject disabled without a reason; Section B shows only for a Mobile Kitchen plan.
