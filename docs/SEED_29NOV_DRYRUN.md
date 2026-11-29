# Seed dry run, 29/30 Nov 2026

Status: PREPARED, NOTHING EXECUTED. No write to any SharePoint list, flow or tenant setting; no browser; no e-mail or invitation; no secret. Staging and live portals share the lists on `https://bstreethq.sharepoint.com/sites/Avenue`, so every row below is also on the client's live site the moment it is written. No member name or per-member amount appears here. Live row counts are the ones recorded in [DATA_ALIGNMENT_27NOV.md](DATA_ALIGNMENT_27NOV.md) (not re-read today).

## 1. Mapping rules (checklists)

Source: `references/client-2026-11-29/`. Builder: `schema/checklist.v2.build.mjs` writes `schema/checklist.v2.data.json`; `schema/checklist.v2.seed.mjs` builds and validates the rows; a test rebuilds from the source text and compares.

| Rule | Decision |
|---|---|
| Entry vs Exit (member checklist) | The client replaced the two lists with one session checklist. Part 1 (facility entry) and Part 2 (food safety before prep) are asked before food prep: `Kind = Entry` (items 1-70). Part 3 (exit, cleaning, shutdown, check-out) is `Kind = Exit` (items 71-105). The attestation block is not a question: it is the member's confirmation when submitting (not seeded). `Wellness` is not used: the illness items 7-9 stay in Part 1 as the client wrote them. |
| Conditional sections | 3G "last person on-site" (items 100-103) = `AppliesWhen = last-person-on-site`; 2G "HACCP plan, if applicable" (60-63) = `haccp-plan-required`. Other "if ..." wording stays inside the client's text; their answer type is the client's YES/NO or Pass/Fail/N/A. |
| Text | Exactly the client's. Removed: the "CRITICAL" marker (becomes `Critical = true`) and the item number (`ItemNo`). Replaced: the facility keypad code (member item 92, KOS task 24), see Q-S1. |
| Ids | `QuestionKey`: `mc-q001..105` (client number), `ev-A-1`, `ev-C-01` (inspection tables numbered in order), `fc-q001..060`, `fc-t01..11` (temperature log rows), `kos-t01..32`, `kos-temp1..6`, `kos-sup01..13`, `kos-walk1..3`, `kos-s01..04`, `kos-pa1..3`, `kos-pb1..9`. Upsert key is QuestionKey; SortOrder runs in steps of 10 per ChecklistId and Kind. |
| Answer types | `YesNo`, `PassFailNA`, `Temperature` (reading + Pass/Fail), `Acknowledge` (renter acknowledgment), `Choice`, `Text`, `CNcNaCos` (Compliant / Non-Compliant / N/A / Corrected On-Site), `Task` (done, time and initials auto-filled, notes), `TemperatureLog` (Opening / Midday / Closing), `Supply` (par level, quantity, OK / Reorder), `TimeAndChoice`. Items 40 and 54 also take a reading (`Extra`). |
| Event checklist | `Kind = Arrival` (sections A-C) or `Departure` (E-H). Audience: renter items `Member`; joint pre-event inspection (C) `Both`; attendant items (A-3, F inspection, G-2, H deposit decision) `Staff`. B-9 offers the client's two statements (the source shows them as a garbled "u2610"). H offers the client's two checkboxes; the sign-off block also shows "Partial": Q-S8. |
| Staff sets | Food Compliance: `Kind = Preop`, `Audience = Staff`. KOS: `Kind = Shift`, `Audience = Staff`; Path A / Path B carry `AppliesWhen`. Not seeded: KOS 4C member log (derived from sessions), section 6 incident log (a log of records, not questions) and the signature blocks. |
| Two load modes | **A** `buildChecklistRows()`: all four sets with the proposed columns (needs the schema step). **B** `buildPortalRows()`: member Entry/Exit only, no schema change; part, section, type, critical flag are encoded in the Question text, the format `checklistModel.ts` already parses (parallel portal work, 29 Nov). **Staff** `buildStaffItemRows()`: the 141 Food Compliance and KOS rows in the shape of the proposed list `AvenueStaffChecklistItems` (`schema/staff-checklists.proposed.json`; Response mapped CNcNaCos to CNC, Task and Supply to YesNo, temperature types to Temp, Choice and TimeAndChoice to Text; coarser than A). Use A or B for the member set, not both. |
| Where it is used | Member set replaces the old Entry/Exit questions at release. Event set ties to event bookings. Staff sets are for the staff app. None of the portal or staff UIs renders the new answer types yet: see 4. |

## 2. Rows per list (would be added / changed / retired)

| List | Live now | Add | Change | Retire | Notes |
|---|---|---|---|---|---|
| AvenueChecklistQuestions | 18 (1 staff test, 17 `demo-md-q-*` samples) | **295** = member 105 (44 critical), event 49, Food Compliance 71 (42 critical), KOS 70 (5 critical) | 0 | 0 now; at release 1 deactivated (the staff test) and the 17 samples removed by `mdCleanup` one id at a time | All 295 loaded `Active = false` (staged). |
| AvenueStaffChecklistItems (only if that proposed list is created) | does not exist | 141 (KOS 70, Food Compliance 71), `Active = false` | 0 | 0 | Alternative to the staff rows in the first line; do not load both. |
| AvenueRequiredDocTypes | 7 | **8** new types (ID front, ID back, HACCP questionnaire, logo, menu, vehicle registration, plate number, floor plan), `Active = false` | **5** existing types get Section, AppliesTo, Label, HelpText, SortOrder, InputKind (Active unchanged) | 0 | 2 live types are not in the client list (County food permit, Food handler card): left as they are, Q-S2. 13 client rows = 10 Section A + 3 Section B; CIVICS left out; client items 8 and 9 merged into 3. |
| AvenuePlans | 18 | 0 | 0 | 0 | 12 distinct plans in the member sheet, all already present; 6 conflicts are questions (section 5). |
| AvenueMembers | live rows unchanged | 0 now | 0 | 0 | Up to 23 later (24 minus the "New Owner" row), only when e-mails exist: [MEMBER_IMPORT_PLAN.md](MEMBER_IMPORT_PLAN.md). |
| AvenueMemberDocuments | unchanged | 0 now; up to 21 later (permit dates) | 0 | 0 | Unverified permit rows. |
| HACCP questionnaire | n/a | 0 (config file `schema/haccp.form.json`, 5 questions, English + Spanish) | | | No list rows; where answers are stored is Q-S6. |
| Schema (lists.v2.json, 30 Nov) | | AvenueChecklistQuestions +11 columns, 4 Kind values; AvenueRequiredDocTypes +6 columns; AvenueMembers +2 columns; 8 DocType choices on 6 lists | | | PROPOSED in the file only. Applying them to the live site is a separate step. |

Total if everything is later applied: 303 list rows added, 5 changed, 0 deleted (staged), plus up to 44 member and permit rows once e-mails exist.

## 3. What the client's LIVE portal would see

| Change | Seen on the live portal? |
|---|---|
| 295 checklist rows with `Active = false` | **No.** The portal reads only `Active eq 1`. The event, Food Compliance and KOS kinds are not in the portal's list of kinds (Entry, Exit, Wellness), so they stay invisible even when switched on. |
| Switching the 105 member rows on (`Active = true`) | **Yes, at once, on whatever portal build is deployed.** All 70 Entry and 35 Exit rows show to every member. A build with `checklistModel.ts` (staging, not confirmed deployed to live: UNKNOWN) renders them in sections with Pass/Fail/N/A and readings (mode B encoding). An older build shows them as plain Yes/No questions, and the conditional sections (3G last person on-site, 2G HACCP) are shown to everyone in both. Switch on only after checking which build is live. |
| 8 new required-doc rows (inactive) and 5 updated rows | **No.** The portal reads only `FacilityId, DocType, Active`; unknown DocType values are ignored and Active is unchanged. They are visible in the staff app Setup list (staff are the client's staff). |
| Making the new types Active before the portal and staff Compliance screen honour AppliesTo | Would mark every member Missing for all 8 types and mobile-only types for non-mobile members. Not done. |
| Plans | No change, nothing written. |
| Schema columns and choices (when applied) | Not visible to members; staff see new columns in the SharePoint list views. A Choice change edits an existing live field. |
| Members and permit rows (later) | Members see only their own membership and documents. A flow that triggers on creation could e-mail or mirror: UNKNOWN, must be checked first (import plan step 4). |

## 4. Order of work (each step needs the developer's word)

1. Accept this dry run; answer or park the questions. 2. Apply the 30 Nov schema (`reconcile.browser.js`, site owner, report first). 3. `seed29Load` with `APPLY=false`, read the report, then `APPLY=true` (`schema/seed29nov.load.browser.js`; rows stay inactive). 4. Release the portal and staff app that render the new answer types and AppliesTo. 5. Switch the member set on and retire the 18 old rows in one move. 6. Member import when e-mails arrive.

## 5. Open questions (to add to DECISIONS_AND_OPEN_QUESTIONS.md)

- **Q-S1** Dumpster keypad code appears in the member checklist (item 92) and the KOS checklist (task 24). Stored as a placeholder; should staff show it in the app or keep it on paper?
- **Q-S2** Onboarding list omits County food permit and Food handler card, which are live. Keep, retire, or make optional?
- **Q-S3** Plan Legacy Emerging-10C: one member shows 5 hours, the others 10. **Q-S3b** Emerging-20 member at 1,100 vs list 1,400. **Q-S3c** Emerging-10 member at 824 = card price. **Q-S3d** "$424 + $135 monthly storage" on a Launch member: is storage a recurring add-on? **Q-S3e** "double billing for Nov & December" note. None changed.
- **Q-S4** "New Owner" label, 2,000 per month, no hours, permit NEW: what is it?
- **Q-S5** Starting status, collection day and pay method for imported current members (not in the sheet).
- **Q-S6** Where HACCP answers go (document or own list); English document lists chilled/frozen, Spanish adds room temperature.
- **Q-S7** "FCH" suffix on four permit dates.
- **Q-S8** Deposit decision: two options in section H, three (adds "Partial") in the sign-off block.
- **Q-S9** Event checklist additional contacts, guest count, event type and type fields are booking data: add to the event booking form?

## 6. Commands run and results (30 Nov 2026, Node 22, developer account, offline only)

See the final report; the test commands are `cd schema && node --test`, `node schema/check.mjs`, `node --test schema/invariants.test.mjs`.
