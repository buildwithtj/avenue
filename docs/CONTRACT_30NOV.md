# Shared contract for the 30 Nov 2026 build round

Every agent in this round reads this file first and builds against these names. If a name here cannot work, stop and report to the orchestrator; do not invent a different one.

## Standing rules (developer, 29-30 Nov 2026)
- Staging only: the staging member page (`Member-portal-staging.aspx`, solution "Avenue member portal staging") and the staging staff app "Avenue Staff Console (Staging)" (id 2637a8df-0f29-435b-b4bf-c52a98fb3baf). Never touch the client's live member page, the live member solution, or the client's live staff app (05e28a9d-…).
- No e-mail to anyone: add no mail step, trigger no invitation, do not set `StaffAlertEmail`. Test only with the test members TDDAdmin and automations@ (their own mailboxes may receive flow mail; no other address may).
- SharePoint lists and Power Automate flows are shared with the live portal. Allowed on them in this round: adding new lists, adding new columns/choices, loading rows that are inactive or staff-only, and flow changes that only ADD acceptance of new formats. Existing behaviour for the live portal must not change.
- No secrets in files, logs or reports. Test data uses `gaptest-` ids and is removed one id at a time (recycle, never bulk delete).
- Never claim something works unless you ran it; say what you did not check.

## Names

### Settings (one switch each, on `AvenueFacilities`, row FacilityId `flavors-hyattsville`)
| Column | Type | Meaning |
|---|---|---|
| `PaymentsRequired` | Yes/No, default No | ON: a new member must complete Stripe checkout before onboarding continues. OFF: join skips payment (applicant and member go to Onboarding with the note "Payment not required"). |
| `StripeBillingOn` | Yes/No, default No | ON: plans, invoices, checkout and overage billing run through Stripe. OFF: the portal shows plans and hours but no payment actions, and the server creates no Stripe objects. |
| `TestToolsOn` | Yes/No, default Yes on staging | Shows the staff "Reset member (testing)" action. |

Readers: the staff app Settings screen writes them (owner/staff only). The member portal reads them through the facility read (`IFacility.paymentsRequired`, `stripeBillingOn`). The integration host reads them through the bridge on each join/checkout request (cache at most 60 s) and they override the `PAYMENTS_REQUIRED` environment value; with a live key and `StripeBillingOn` OFF the host must create nothing in Stripe.

### Member reset (testing only)
"Delete a user" = remove every row that belongs to one member so they start again from onboarding. Implementation: recycle (site recycle bin, restorable), one id at a time, the same list set as `schema/memberreset.browser.js` (`OWN` and `INTAKE` arrays) plus the new lists below. Refuses staff/owner accounts. Does not delete the Entra guest or the SharePoint site user. The staff app calls it through a flow or direct list deletes it is permitted to do; if the staff user cannot delete from a list, report that list. In Stripe TEST mode the host may also cancel the test subscription and delete the test customer; in live mode it must not touch Stripe (report instead).
After a reset the member portal must show the Join/onboarding path for that sign-in.

### New lists (from `schema/staff-checklists.proposed.json`, staff-only permissions, members have no access)
`AvenueStaffChecklistItems`, `AvenueStaffChecklistRuns`, `AvenueStaffChecklistAnswers`, `AvenueEventChecklists`, `AvenueHaccpAnswers`.

### Member submissions (intake lists stay the only place members write)
| What | Intake list | Marker | Authoritative copy (written by the flow) |
|---|---|---|---|
| Check-in v2 (sections, notes, critical, session info) | `AvenueCheckInSubmissions` | `Kind` Entry / Exit, longer `Answers` JSON | `AvenueCheckIns` |
| Event arrival / departure | `AvenueCheckInSubmissions` | `Kind` EventArrival / EventDeparture, `BookingId` = event request id | `AvenueEventChecklists` |
| HACCP questionnaire | `AvenueDocumentSubmissions` | `DocType` "HACCP questionnaire", text attachment | `AvenueMemberDocuments` + `AvenueHaccpAnswers` |
| New document types | `AvenueDocumentSubmissions` | `DocType` values in `schema/doctypes.seed.mjs` | `AvenueMemberDocuments` |

### Seed data
`schema/seed29nov.load.browser.js` loads: member checklist v2 rows (inactive), event checklist rows (inactive), staff checklist items (active, staff-only list), document types (inactive until the developer says so). The member portal on staging already renders the bundled client checklist while the list holds only "Sample:" rows.

## Reference docs (read only what your task needs)
`docs/STAFF_MODULES_29NOV.md`, `docs/MEMBER_MODULES_29NOV.md`, `docs/SEED_29NOV_DRYRUN.md`, `docs/GO_LIVE_RUNBOOK_29NOV.md`, `flows/expressions.md`, `docs/DATA_AND_ACCESS.md`, `schema/lists.v2.json`.
