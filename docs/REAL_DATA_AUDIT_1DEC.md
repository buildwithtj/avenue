# Real-data audit and switch-over, 1 Dec 2026

Developer instruction (chat, 1 Dec 2026): "look into the compliance documents I've shared with you, in the list the url of which I have shared with you and then fill all the real questions and every data must be real in the app".

Run by REST from the staging page tab as TDDAdmin ("Tech DoubleKlick Designs", site admin; `/_api/web/currentuser` checked before any write). Reads were GETs. Writes were MERGE on `Question` and `Active` only, on two lists. Nothing deleted, no row created, no flow, member, booking, invoice, ledger, Stripe, switch or permission touched, no e-mail possible from these writes (no flow triggers on `AvenueChecklistQuestions` or `AvenueRequiredDocTypes`; `flows/expressions.md` lists none, Power Automate itself was not opened).

## 1. Sources

- "The list the URL of which I shared": the Google Sheet "Avenue Phase 1 – Information Needed from B Street & Flavors" (`1vVn10…`, read-only through the Drive connector, last modified 19 Nov 2026). It is the only shared list with a **Compliance Documents** tab (7 types, warnings 30/15/10 days, reviewer = Flavors owner) and its **Checklists** tab says "Please see email attachments for all checklists". The other link (`1neTlh…`) is not reachable ("not found"). Nothing in the sheet was edited; no member data from it was copied.
- "The compliance documents": the e-mail attachments saved in `references/client-2026-11-29/`: Member Check-In and Food Safety Checklist (replaced entry and exit), Event Arrival and Departure Checklist, Onboarding Required Documents, Food Compliance Checklist, KOS Daily Operations Checklist, HACCP Questionnaire.

## 2. What is live, list by list (after this change)

| List | Live rows (active) | Real / sample / test | Source |
|---|---|---|---|
| AvenueChecklistQuestions, Entry | 70 active (Ids 24-93) | Real | Member Check-In checklist, Parts 1-2 |
| AvenueChecklistQuestions, Exit | 35 active (Ids 94-128) | Real (keypad code left out of item 92: "Ask Flavors staff for the keypad code") | Member Check-In checklist, Part 3 |
| AvenueChecklistQuestions, Arrival / Departure | 24 / 25 active (Ids 129-177) | Real; not read by the portal (it uses its bundled copy of the same document, `eventChecklist.ts`) nor by the staff app | Event Arrival and Departure checklist |
| AvenueChecklistQuestions, Wellness | 5 active (Ids 19-23, `demo-md-q-wellness-*`, text "Sample: …") | SAMPLE. The portal hides a kind made only of "Sample:" rows, so members see no wellness questions | No client document has wellness questions: needs the client (Q-10 / Q-M6) |
| AvenueChecklistQuestions, old rows | Ids 6-18 now Active = No | Id 6 "Kitchen Clean?" (leftover), 7-12 Entry "Sample:", 13-18 Exit `demo-md-q-exit-*` | - |
| AvenueStaffChecklistItems | 141 active (KOS 70, FoodCompliance 71), unchanged | Real; no sample/demo/gaptest text | KOS Daily Operations, Food Compliance checklists |
| AvenueRequiredDocTypes | 14 active of 15 | Real | Ids 1-7: sheet Compliance Documents tab (19 Nov). Ids 8-12, 14, 15: Onboarding Required Documents (29 Nov) |
| AvenueRequiredDocTypes, Id 13 License plate number | inactive (unchanged) | Real but left off on purpose | The portal maps an unknown type to Section A (every member); it already tells mobile members to put the plate in the profile or the registration document |
| AvenuePlans | 18 active, unchanged | Real (8 current + 10 legacy, prices and hours as in the sheet Plans & Rates tab; open conflicts already in Q-S*) | Sheet |
| AvenueEquipment | 19 active of 25, unchanged | Real but partial (old-system screens shown on the 16 Nov call; sheet Equipment tab is still the "e.g." template) | Q-B7 |
| AvenueDiningTables | 10 active, unchanged | Real (10 tables x 5 seats, client answer Q6) | Sheet / call |
| AvenueSupportCategories | 5 active (Booking, Billing, Documents, Equipment, Other), unchanged | Engineering choice, not client wording | - |
| AvenueNotices | Id 9 "Welcome to Avenue" active; Ids 15, 16 `gaptest-r5-notice-*` on facility `gaptest-fac` (invisible to members) | Id 9 is not from a client document; gaptest rows are test | Left: no notice was created, edited or re-published |
| AvenueNoticeDrafts (staff) | 5 rows, all Withdrawn, 2 named `demo-*` | Demo/test | Left (staff-only; demo rows go through `seedCleanup()` / `mdCleanup()` one id at a time) |
| HACCP form | bundled `schema/haccp.form.json` | Real | HACCP Questionnaire |

## 3. What was changed

1. **Checklist format.** The portal treats a row as sectioned only when its `Question` reads `part|section|type|c-or-dash|text` (`checklistModel.ts` META, used by `withFallback` in `checklistFallback.ts`). The 154 rows loaded 30 Nov were plain text (Mode A): checked live, 0 of 172 rows matched, so the portal had been ignoring the list and showing its bundled copy. All 154 rows' text was first verified equal to `schema/checklist.v2.data.json` (hash per QuestionKey, 154/154).
2. MERGE `Question` on the 105 member rows (Ids 24-128) while still inactive, to the sectioned form. Text = the portal's bundled copy (`FALLBACK_ENTRY` / `FALLBACK_EXIT`), which is the client document with dashes removed, sentence-case section names and the keypad code left out; matched row by row to the seed by SortOrder (types and CRITICAL flags identical for all 105). So members see the same questions as before, now from the list. Read back 105/105.
3. Per kind, samples off first, then the real rows on (no moment where a member sees samples and real questions together): Entry 16:14:14Z Ids 7-12 off, 16:14:16Z 70 on; Exit 16:14:16Z Ids 6, 13-18 off, 16:14:17Z 35 on.
4. Event rows Ids 129-177 Active = Yes (text unchanged, plain).
5. `AvenueRequiredDocTypes` Ids 8 Government ID front, 9 Business logo, 10 Government ID back, 11 Menu, 12 HACCP questionnaire, 14 Floor plan, 15 Vehicle registration: Active = Yes. Ids 1-7 unchanged (County food permit and Food handler card stay: they are in the client sheet; whether to retire them is Q-S2).

Counts before → after: AvenueChecklistQuestions 172 rows, active 18 → 159 (Entry 6 → 70, Exit 7 → 35, Wellness 5 → 5, Arrival 0 → 24, Departure 0 → 25). AvenueRequiredDocTypes 15 rows, active 7 → 14.

## 4. Seen on screen (staging page, bundle `ce76aa5b…`, TDDAdmin member, read only, nothing submitted)

- The portal's request to `AvenueChecklistQuestions` returned 200 with the new rows; the deployed bundle contains the sectioned parser and the "Sample:" rule, so the list wins over the bundled copy.
- Check in, Leaving (13:30 booking): "Section 1 of 8", "0 of 35 items answered", first section "Part 3 / 3A Secure and label all food items", first item "All food items are properly stored at correct temperatures…" (CRITICAL).
- Check in, Arriving (13:30 booking): session header form, "0 of 70 items answered". Sections past the header were not opened (Next needs the header filled; not filled to avoid a draft). No "Sample:" text on the page.
- Documents: "0 of 14" for this member (plan Mobile Kitchen-10, so Section A 12 + Section B 2). A non-mobile member counts 12. Shown: County food permit, Good standing screenshot, COI with the coverage table, Worker's compensation, FSM certificate, FSM card, Food handler card, Driver's licence front and back, Business logo, Copy of your menu, HACCP questionnaire; Section B: Labeled floor plan, Vehicle registration, plus the licence-plate note.
- Not checked: Wellness tab content, sections 2-12 of Arriving by eye, the staff app.

## 5. Effect on the live page (`Member-portal.aspx`, bundle `416264a8…`, 2.19.0.0)

Both pages read the same lists. The live 2.19 bundle has NO sectioned parser, so a live member's Check in now shows 70 Entry and 35 Exit Yes/No questions whose text starts with the encoding, e.g. "Part 1|1A Sign-in and Avenue check-in|yn|-|Arrived at Flavors…" (before: 6 Entry "Sample:" questions, and 7 Exit including "Kitchen Clean?"). Temperature and ppm items get only Yes/No there. Required documents on the live page now list 14 types instead of 7. AvenueMembers holds 2 active rows today, both internal test accounts, so no real member sees this yet. Fix: deploy the current portal to the live page (developer's decision), or roll back (section 7).

## 6. Needs the client (not filled, nothing invented)

- Wellness questions (no client document; Q-10, Q-M6). The 5 sample rows stay active and are hidden by the portal.
- County food permit and Food handler card: keep or retire (Q-S2 / Q-E2).
- License plate number as a separate required item (left inactive; it is covered by the vehicle registration note).
- Equipment list and exact counts (sheet Equipment tab still the template; Q-B7). Dining & Event Pricing tab is blank.
- Real members, team members, member documents (only Keith's Plates rows in the sheet; Q14 dates), bookings, invoices: not touched.
- Notice Id 9 "Welcome to Avenue" wording is not client-supplied; support categories are an engineering choice.
- Client OK on the checklist wording edits (dashes removed, sentence case) and on activating the set (Q-10 was held for this; developer instructed it 1 Dec).

## 7. Rollback (one id at a time, MERGE only)

Snapshots of the state before: `schema/snapshots/1dec-AvenueChecklistQuestions.json`, `schema/snapshots/1dec-AvenueRequiredDocTypes.json`.
1. AvenueChecklistQuestions: Active = No on Ids 24-177; Active = Yes on Ids 6-18. To restore the old text of Ids 24-128, set `Question` to the `Question` of the same `QuestionKey` in `schema/checklist.v2.data.json` (verified identical before the change). The portal then falls back to its bundled copy on staging; live shows the samples again.
2. AvenueRequiredDocTypes: Active = No on Ids 8, 9, 10, 11, 12, 14, 15.
