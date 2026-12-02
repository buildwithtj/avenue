# Member modules from the client documents of 29 Nov 2026

Source files: `references/client-2026-11-29/`. Built in `apps/member-spfx` on 30 Nov 2026. Build green, 485 tests pass (run by the member portal agent, local only). Nothing deployed, nothing written to SharePoint. Everything marked [PROPOSED] is our engineering choice, not client approval.

## What each module does

**1. Check-in checklist (entry and exit)** - `CheckInView.tsx`, `SectionChecklist.tsx`, `avenue/checklistModel.ts`, `avenue/checklistFallback.ts`.
- Entry = Parts 1 and 2 (70 items, 12 sections). Exit = Part 3 (35 items, 8 sections). The "Leaving" tab is the exit part at the end of the session.
- Entry starts with the session header (FSM on duty, FSM cert number, permit number, products today, HACCP plan yes/no/N/A). Each section is one step with its own progress; the last step reviews and signs.
- Item types: Yes/No, Pass/Fail/N/A, Pass/Fail with a reading (fridge and freezer temperature, calibration, sanitizer ppm). A note field on every item.
- CRITICAL items: answering No shows "Tell Flavors staff now" and blocks the section and the send until a note is given.
- Exit ends with the five attestation statements (checkbox) and a typed-name signature. Check-in and check-out times are not typed: Avenue logs them.
- Kept: the "already sent" state, the Team wellness tab, the old one-question stepper for plain questions (and wellness).
- Data: questions come from `AvenueChecklistQuestions`. While the list has no Entry or Exit row for the facility, the bundled copy of the document is used (`checklistFallback.ts`, marked as fallback data in code). Once the list has rows, the list wins.
- [PROPOSED] encoding for the list (data agent): one row per item, `Question` = `part|section|type|c or -|text`, e.g. `Part 1|1A Sign-in and Avenue check-in|yn|c|Avenue compliance status confirmed...`. `type` is `yn`, `pf` (adds N/A) or `tf`; add `+°F` or `+ppm` for a reading. `SortOrder` keeps the document order. Plain text without this form still works as a Yes/No question. Rows must be Kind Entry (Parts 1 and 2) or Exit (Part 3).
- [PROPOSED] intake item: `Answers` stays a JSON array of `{q, a}`; new optional keys `n` note, `v` reading, `c` critical, `s` section; `a` may be `N/A`; header and sign-off values are extra entries with `a = "Info"` and the value in `v`. `AllPassed` is true when no answer is No.

**2. Event arrival and departure checklists** - `EventsView.tsx`, `avenue/eventChecklist.ts`.
- On "Your requests", an event Flavors approved (Outcome starts with "Approved") shows an Arrival and a Departure button. Each opens a sheet with the same section checklist.
- Arrival: header (attendant name, two optional contacts, alcohol status), A identity and check-in, B rule acknowledgements, C pre-event inspection, typed-name signature. Departure: E renter tasks, G check-out, signature. Questions are bundled in code (no list yet).
- [PROPOSED] new Kind values `EventArrival` and `EventDeparture` (`contracts.ts`, not added to `CheckInKind`); same intake list `AvenueCheckInSubmissions`, `BookingId` holds the event request id.

**3. Required documents** - `DocumentsView.tsx`, `avenue/onboardingDocs.ts`.
- Section A (all): licence front, licence back, worker's comp (option A or B explained in the row), FSM certificate, FSM card, MD good standing screenshot, COI (with the minimum coverage table), HACCP questionnaire, logo, menu. Section B (mobile only): vehicle registration, labeled floor plan, plus a line that the plate number goes in the profile or the registration. CIVICS left out (developer decision).
- Mobile is derived from the plan id or name (mobile, truck, trailer). Unknown plan: Section B closed, "only for food trucks and trailers", not counted. Known non-mobile: closed, not counted. Mobile: open and counted.
- The required list is now the client's bundled list; `AvenueRequiredDocTypes` no longer drives this page. The "Getting started" card uses it too.
- Files without an expiry date (HACCP, logo, menu, floor plan) hide the date fields. [PROPOSED] they are sent as issued today, expiring 2099-12-31, because the intake list needs both dates.
- New `DocType` values [PROPOSED]: Driver licence front, Driver licence back, Business logo, Menu, HACCP questionnaire, Vehicle registration, Floor plan.

**4. HACCP questionnaire** - `HaccpForm.tsx`, `avenue/haccp.ts`.
- English with a Spanish toggle (both texts from the file). Menu items with raw ingredients and process 1/2/3, packaging and supplier, shelf life, storage (chilled, frozen, room temperature).
- Saved as a normal document submission of type `HACCP questionnaire`: the answers become a generated `haccp-questionnaire.txt` attachment through the existing `submitDocument`. If the member attaches a menu file, a second submission of type `Menu` goes with it. `.txt` is allowed only for the HACCP type.

## SharePoint side that does not exist yet (orchestrator decides)

1. `AvenueDocumentSubmissions.DocType` choice: add the 7 new values. The document flow must accept `.txt` for HACCP and the 2099 expiry placeholder (or tell us another rule). Staff app doc lists need the new types.
2. `AvenueCheckInSubmissions.Kind` choice: add `EventArrival`, `EventDeparture`. The check-in flow today re-checks "own approved booking" and will refuse an event id, so it needs an event branch (the event request id as BookingId, owner = author, request Approved).
3. The check-in flow and staff views must tolerate the longer `Answers` JSON (about 20 KB for Entry) and the new keys and `Info` entries. If the flow rejects any `a` other than Yes/No, it must also accept `N/A` and `Info`.
4. Load the real checklist into `AvenueChecklistQuestions` (data agent, encoding above). Until then the bundled copy shows.
5. Optional: put the event questions in a list as well. Today they are bundled only.
6. Plan group is read from the plan text; a `Mobile Kitchen` flag on the membership mirror would be cleaner.

## Questions for the client (not invented)

- Entry/exit: which header fields are mandatory (all five are required now)? Is the permit number optional for members without one? What does staff do with a critical No (tell staff only, or hold the booking)? The document says do not proceed; we only warn and record.
- Is the FSM signature (if different) required? Typed name counts as the member signature: acceptable?
- The cleaning protocol box (green bucket, red bucket) and the dumpster keypad code are not in the app. The code was left out on purpose; where should members find it?
- Events: when may the arrival and departure checklists be done (any time after approval now)? Who completes the attendant parts (inspection F, exit time check G-2, deposit decision H, attendant signatures): staff in Power Apps? Does a failed inspection change the deposit, and who records it?
- Events: B-7 and B-8 (cannabis, alcohol) are plain acknowledgements; should a No stop the event?
- Documents: do the logo, menu, HACCP and floor plan ever expire? Is the licence plate a typed field in the profile (no field exists) or part of the registration? Which worker's comp option did the member pick (one document type holds both)? Should the old list items (County food permit, food handler card) stay available as extra uploads (they do, in "Send a document")?
- Items 8 and 9 of the document repeat the FSM certificate and card; we show each once.
- HACCP: should staff get the answers as a file only, or also as fields? One questionnaire per member, or one per menu change?

## Not done / not verified

- Not checked in a browser or on a phone (rules). Jest renders the flows in jsdom only; the send of an event checklist and the Spanish text were not read by a native speaker.
- No change to `Site.module.scss`, `Ref.module.scss`, `build-staging.mjs`, `package-solution.json`, `billing.ts`, `support.ts`. New styles are in `Checklist29.module.scss`.
- `docs/STATUS.md` and `docs/CHANGELOG.md` not touched (other agents are editing); add a changelog line when merging.

## Flow contract

Written 30 Nov 2026 from what the portal code sends today (`checkin.ts`, `checklistModel.ts`, `documents.ts`, `haccp.ts`, `readSource.ts`). A flows agent implements from this text. All values below are fake. Members write only these intake lists; the flow (service account) re-validates and writes the authoritative copy. Identity is the item author, never a field. Changes to existing flows must only ADD acceptance.

### A. `AvenueCheckInSubmissions` (one list, `Kind` decides the branch)
Fields the portal writes (one `add`, nothing is updated afterwards): `Title`, `FacilityId`, `SubmissionId` (`chk-...` or `evc-...`, unique), `BookingId`, `Kind`, `Answers` (JSON text), `AllPassed` (bool), `PersonName` (Wellness only). The flow writes `Outcome` back.
`Answers` must be a Multiple lines of plain text column (not 255 characters): Entry is about 20 KB.

| Kind | BookingId holds | Authoritative copy | Flow must check |
|---|---|---|---|
| Entry, Exit | an own Approved booking (BKG id, as today) | `AvenueCheckIns` | as today |
| Wellness | own approved booking id | as today | as today |
| EventArrival, EventDeparture | the event request id (`evt-...`, an own request in `AvenueEventRequests`) | `AvenueEventChecklists` | author owns the event request, its Outcome starts with `Approved`, not a booking id |

`Answers` entry shapes (the flow must not reject any of them):
- Item: `{"q":"Hot water at 3-compartment sink at least 110 F","a":"Yes|No|N/A","n":"optional note","v":"41 F","c":1,"s":"1A Sign-in and Avenue check-in"}`. `a` is Yes, No or N/A (N/A only on structured Entry/Exit/Event kinds). `n` note, `v` reading text with unit, `c` is 1 when the item is critical, `s` section name. `n`, `v`, `c` are optional. A critical No always carries `n`.
- Info entry (header and sign-off values): `{"q":"Food Service Manager on duty","a":"Info","v":"Ana Ruiz"}`. `a` is the literal `Info`; the value is `v`; no `s`.
- Plain (old stepper, wellness): `{"q":"question text","a":"Yes|No"}` only.
- `AllPassed` = no entry has `a = "No"`; `Info` and `N/A` never fail it. The flow may recompute it; do not refuse on it.

Example, Entry (shortened):
`{"Title":"Entry checklist","FacilityId":"flavors-hyattsville","SubmissionId":"chk-mk2x4a-9f3c1d7e2b6a4c10","BookingId":"bkg-demo-0001","Kind":"Entry","AllPassed":false,"Answers":"[{\"q\":\"Food Service Manager on duty\",\"a\":\"Info\",\"v\":\"Ana Ruiz\"},{\"q\":\"FSM certificate number\",\"a\":\"Info\",\"v\":\"FSM-000000\"},{\"q\":\"Permit or licence number\",\"a\":\"Info\",\"v\":\"P-000\"},{\"q\":\"Menu or products being prepared today\",\"a\":\"Info\",\"v\":\"Empanadas\"},{\"q\":\"HACCP plan required?\",\"a\":\"Info\",\"v\":\"No\"},{\"q\":\"Walk-in cooler at 41 F or below\",\"a\":\"Yes\",\"v\":\"38 F\",\"c\":1,\"s\":\"2B Cold storage\"},{\"q\":\"Hand sink stocked\",\"a\":\"No\",\"n\":\"Soap empty, told staff\",\"s\":\"1B Hand washing\"},{\"q\":\"Sanitiser test strips available\",\"a\":\"N/A\",\"s\":\"1C Sanitising\"}]"}`
Header keys by kind: Entry head = FSM on duty, FSM certificate number, permit number, products today, HACCP plan required (Yes, on file in Avenue / No / N/A). Exit foot = "Type your full name as your signature" (required), "FSM name as signature, if different from yours" (optional) and "Attestation confirmed". Event arrival head = "Kitchen Event Attendant name", two optional contacts, "Alcohol at this event", foot = signature. Event departure foot = signature.

Example, EventArrival: same shape with `"SubmissionId":"evc-mk2x4b-0a1b2c3d4e5f6a7b","BookingId":"evt-demo-0007","Kind":"EventArrival","Title":"Event arrival checklist"`.
Staff views and the flow must tolerate the long `Answers` and the new keys. The flow must not insist on one `Entry` per booking for the event kinds.

### B. `AvenueDocumentSubmissions`
Portal does: `add` (Title = DocType, FacilityId, SubmissionId `doc-...`, DocType, IssueDate `YYYY-MM-DDT12:00:00Z`, ExpiryDate, `Outcome` = `Uploading`), then `attach` one file, then `Outcome = null`. The flow acts only after the attachment exists and Outcome is empty (as today).
New `DocType` values (the SharePoint choice already holds them; the portal now sends exactly these, from `schema/doctypes.seed.mjs`): `Government ID front`, `Government ID back`, `HACCP questionnaire`, `Business logo`, `Menu`, `Vehicle registration`, `Floor plan`. Older values keep working. `License plate number` is NOT a file type; the portal never sends it.
Accept in the flow:
- Extensions pdf, jpg, jpeg, png for every type; additionally `.txt` for `HACCP questionnaire` only (file name `haccp-questionnaire.txt`, plain UTF-8 text, up to 10 MB).
- Types without an expiry (`HACCP questionnaire`, `Business logo`, `Menu`, `Floor plan`) arrive with `IssueDate` = the upload day and `ExpiryDate` = `2099-12-31T12:00:00Z`. Store as is; staff screens should show "No expiry" for 2099-12-31.
Example: `{"Title":"Government ID front","FacilityId":"flavors-hyattsville","SubmissionId":"doc-mk2x4c-1111222233334444","DocType":"Government ID front","IssueDate":"2026-11-30T12:00:00Z","ExpiryDate":"2030-05-01T12:00:00Z","Outcome":"Uploading"}` + attachment `Government-ID.jpg`.

### C. HACCP questionnaire (a document submission, section B with a copy into `AvenueHaccpAnswers`)
Marker: `DocType = "HACCP questionnaire"`, attachment `haccp-questionnaire.txt`. The flow files it as a normal document in `AvenueMemberDocuments` and, if it can, parses the text into `AvenueHaccpAnswers` (text keeps the language chosen, English or Spanish). If the member also attached a menu file, a SECOND submission with `DocType = "Menu"` follows (own SubmissionId). One questionnaire per submission; a new one supersedes the old (no rule given by the client, Q open).

### D. Join / billing host requests (`AvenueHostRequests`, 30 Nov switches)
- `Kind = Join`, payload when `PaymentsRequired` is ON (unchanged): `{planId, businessName, contactName, phone, teamSize, collectionDay, payMethod}`.
- When OFF the portal omits `collectionDay` and `payMethod` and adds `paymentsRequired:false`, e.g. `{"planId":"emerging-10","businessName":"Sweet Maple","contactName":"Ana Ruiz","phone":"301 555 0100","teamSize":3,"paymentsRequired":false}`. The server decides by its own reading of the switch (authoritative) and must accept this payload; it answers by setting `Outcome` (not `Refused...`, no link). The portal then shows "No payment is needed right now" plus the Outcome and a Continue button that re-reads the membership.
- `Kind = PaymentPortal` is never sent when `StripeBillingOn` is OFF.
