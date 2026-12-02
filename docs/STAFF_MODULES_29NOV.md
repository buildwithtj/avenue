# Staff console modules from the client documents (29 Nov 2026)

Status (30 Nov): generated and validated (`python3 gen.py && python3 check.py`: OK, 2270 controls in 30 files). See the sections at the end for the responsive layout, switches and reset. Studio paste/run status is in `apps/staff-powerapps/HANDOFF_30NOV.md` and CHANGELOG. Staging app only ("Avenue Staff Console (Staging)"); the client's live app is untouched. No mail, no flows, no SharePoint writes. Formulas are written offline and unverified.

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

## Responsive layout (30 Nov 2026)
Every screen is generated from design coordinates (1366 wide) by `apps/staff-powerapps/responsive.py`; four layouts are chosen by formula so rotation and resizing work: phone `App.Width < 600`, tablet `< 1024`, laptop `< 1280`, desktop `>= 1280`. Page container width is `Min(App.Width, 1500)`; X and Width are formulas of `Parent.Width` (`Parent.TemplateWidth` inside a gallery row), Y and Height are numbers per layout. Below 1024 the six navigation buttons are a bottom bar (56 px) and the tabs are full-width; from 1024 up it is the top bar. Buttons and inputs are at least 44 px high on phone and tablet; side-by-side panes stack (list first, then detail); galleries use the full width with their row template re-flowed.
**Set by hand in Studio (YAML paste cannot set them):** Settings > Display: Scale to fit OFF, Lock aspect ratio OFF, Lock orientation OFF. Without this the app still shows the fixed layout scaled.
`check.py` fails on any literal `X` / `Width` above 640 in a generated screen. Limits: Schedule month cells are narrow on phone; overlapping alternatives (empty-state label over a gallery) stay overlapped by design.

## Switches (Settings screen, Screen10)
One toggle per column of `docs/SWITCHES_CONTRACT.md` on the `AvenueFacilities` row `flavors-hyattsville`, saved at once (Patch, Refresh, error notify and reset), grouped: **Payments** (`PaymentsRequired`, `StripeBillingOn`, `DiscountCouponOn`, `OverageBillingOn`), **E-mail** (`MemberEmailsOn`, `RenewalRemindersOn`, `StripeEmailsOn`, and the `StaffAlertEmail` text field with its own Save; empty = no staff alerts), **Other** (`SensorsOn`, `TestToolsOn`). Each shows an ON/OFF chip and one "When on" sentence. Blank = contract default (`MemberEmailsOn` ON, others OFF). Confirmation strip at the top of the card (`varSwConfirm`, `varSwTo`): turning ON `PaymentsRequired`, `StripeBillingOn`, `OverageBillingOn`, `RenewalRemindersOn`, `StripeEmailsOn`; turning `DiscountCouponOn` or `MemberEmailsOn` ON or OFF (coupon OFF says members will be charged the plan price). Under Payments, while `StripeBillingOn` is ON: "Stripe account" block (status in words from the `Stripe*` columns, button Set up / Continue setup / Update details = host request `AccountLink` then "Open Stripe" launches the returned `Link`; "Refresh status" = `ConnectStatus`; answer can take up to two minutes, "Check again"). Payments (Screen13) shows the same status line and links to Settings. Under E-mail: `StaffAlertEmail`, `ReplyToEmail` (e-mail or empty) and `FromName` text fields, each with Save. The new columns (`docs/SWITCHES_CONTRACT.md`) must exist on the list before Screen10/13 are pasted (a missing column is a Studio formula error). Gate: capability Manage members (owner always); usability only, the list permission is the boundary (Q-15). "Plans and billing" lists `AvenuePlans` with Active and Open-to-new toggles.

## Reset member (testing) (Member admin tab, `RESET_MEMBER_ON` in gen.py)
Visible only when `TestToolsOn` is Yes. Types the member's e-mail, refuses owner e-mails, `AvenueStaffCapabilities` rows and your own e-mail, then writes ONE row to the staff-only list `AvenueResetRequests` (MemberId, Status "Requested", Outcome; RequestedBy = author). A flow recycles the member's rows (site recycle bin) and echoes Outcome; the screen shows it (Refresh). No Power Apps `Remove` is used (it is permanent). The flow re-checks the target. **Flag is OFF until the list and flow exist on the staging site** (then set `RESET_MEMBER_ON = True`, regenerate, repaste Screen23 `memberadmin`). While OFF, Screen23 keeps the old demo reset block (permanent RemoveIf).

## Data sources to add in the staging app
New lists: `AvenueStaffChecklistItems`, `AvenueStaffChecklistRuns`, `AvenueStaffChecklistAnswers`, `AvenueEventChecklists`, `AvenueHaccpAnswers`; `AvenueResetRequests` only when the reset flag is ON. Refresh `AvenueFacilities` (new columns), `AvenuePlans`, `AvenueMemberDocuments`, `AvenueCheckIns`, `AvenueMembers`. Staff cannot write to (UNKNOWN until tested): own-items intake lists (item-level permissions), `AvenueComplianceOverrides` (staff are Read).

## Paste order in the staging app ("Avenue Staff Console (Staging)")
Prerequisites: the five lists and columns exist; data sources added; Display settings above set. Paste ONE screen first, preview at phone and desktop width, then batches, running App checker after each. Clear and repaste each screen (Cmd+A, Delete; control names are app-wide unique).
1. Screen12 `more.pa.yaml` (shell and bottom bar test). 2. Screen3 `dashboard`. 3. Screen1 `requests`. 4. Screen10 `settings`. 5. Screen23 `memberadmin`. 6. New screens, named exactly: Screen25 `kosrun`, Screen26 `foodrun`, Screen27 `sessions`, Screen28 `eventchecks`, Screen29 `onboarding`, Screen30 `haccp`. 7. The rest (Screen2, 4 to 9, 11, 13 to 22, 24).
If a screen breaks, fix `responsive.py`, regenerate, repaste; do not hand-edit in Studio.

## Test script
Phone (about 390 wide) and desktop (1366): 1. Shell: bottom bar on phone, top bar on desktop; every tab opens. 2. Each screen: nothing clipped, list then detail stacked on phone, buttons tappable, page scrolls. 3. Settings: toggle each switch, Refresh, state chip and toggle read back; ON for Payments required / Stripe billing / Bill extra hours / Renewal reminders / Stripe e-mails, and either direction for the coupon and Member e-mails, asks first; Cancel leaves it unchanged; plan toggles read back. 4. Six module screens: create one `gaptest-` row (start a run, answer an item, sign off; document verify/reject; HACCP accept/return; session follow-up), remove by explicit id on Data admin. 5. Reset tab (only when flag ON and TestToolsOn Yes): refuses staff/owner e-mail, wrong e-mail keeps the button disabled, request row appears, Outcome echoes.

## End-to-end test fixes (30 Nov 2026, late; generated, not pasted)
- Facility time: every time shown or typed in the staff app is facility (Eastern) time, one rule in `gen.py` (`east_text` rewrites `Text(<instant>, fmt)`, `e_at` converts typed HH:MM, `E_TODAY`, `E_MS`/`E_NM` for the facility day and month). Screens showing times say "All times Eastern" in the title. Q-E5.
- Required documents: active `AvenueRequiredDocTypes` rows; Section B types only for mobile plans; on file = non-superseded document of that stored DocType, e-mails lower-cased (`req_types`, `doc_on_file`). The literal `OB_TBL` matrix is gone; Onboarding, Members and Setup use the same rule.
- Responsive engine: each tab/view is laid out together with the shared controls; shared controls take their place from the tallest tab.
- Refresh on show: the page timer of Dashboard, Requests, Approved and Insights refreshes their lists (`ON_SHOW`).
Paste order, hand steps and the on-screen checks: `apps/staff-powerapps/HANDOFF_30NOV.md` Update 3.
