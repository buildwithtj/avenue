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
