# R3 flows hand-off, 30 Nov 2026 (updated after the resumed build)

All saved flows are live and shared with the client's portal. Stored expressions and tests: `flows/expressions.md`, section "R3 built 30 Nov 2026". Before copy of the check-in flow: `flows/r3-before/Check-in-submission.json` (Code view text; the other edits are pure additions, rollback = delete the added actions).

| Item | Status | Saved in |
|---|---|---|
| A Check-in v2 | done, tested | Avenue - Check-in submission (85b9e552...), AllPassed + new CriticalFail on `AvenueCheckIns` |
| B Event checklists | done, tested | same flow: Get items 2/3, Condition 1, Create item 1 (AvenueEventChecklists), Update item Outcome |
| C Documents / HACCP | done, tested | Avenue - Document submission (10d022e9...): HACCP branch into AvenueHaccpAnswers |
| D Switch bridge | built, saved, On; NOT invoked end to end | new flow "Avenue - Host facilities" (441b4b52...) |
| E Member reset (testing) | built, tested (done path and owner refusal) | new flow "Avenue - Member reset (testing)" (5a41791c...), list `AvenueResetRequests` |

## E: fields the staff app must write (list `AvenueResetRequests`, internal names)
`Title` (optional), `MemberId` (text: the member's e-mail), `FacilityId` (text, optional `flavors-hyattsville`). Do not set `Status` or `Outcome`; the flow writes `Status` (`Done` or `Refused`; default `Requested`) and `Outcome` (multi-line text: counts per list, or the refusal reason). The flow starts on item creation, so one row per reset. Staff and Owner groups can add and read items (Contribute); Automations has Full Control; members have no access. Refusals written: TestToolsOn not true, author not in a SharePoint group whose name contains Staff or Owner, MemberId without `@`, target is a staff or owner account.
Intake rows (own-items lists) are found by the member's SharePoint site user id (looked up by LoginName or Email, case-insensitive since the 30 Nov fix). A member with no site user gets Status `Incomplete` and an Outcome starting `WARNING: intake lists skipped`. A positive intake recycle has NOT been tested (no safe member); the developer's own TDDAdmin reset after the fix is the real test. If a loop GET fails the request stays `Requested`.

## Not verified
- D: the flow URL was not read or called; only the SharePoint request it makes was run. Developer places the URL as `SP_BRIDGE_FACILITIES` and checks one call.
- E: TestToolsOn OFF refusal and "author is not staff" refusal not tested (the setting is shared; automations@ is in Avenue Owners). Outcome counts text not read (the tool blocks `=` in output); the rows were confirmed gone and a control row of another member was kept.
- B: only an event case created directly (no event request flow run, the test member has no row for automations@). C: PDF not sent (PNG and TXT only). Intake `Wellness` kind not tested.
- Flow-checker warning "trigger concurrency throttling" on the check-in and document flows is existing.

## Tests and test rows
All `gaptest-` rows were recycled one id at a time (list in the final report). Nothing remains. `AvenueMembers` still has no row for automations@ (not created, previous status n/a). A new column `CriticalFail` exists on AvenueCheckIns and AvenueEventChecklists; new list AvenueResetRequests. Question logged: Q-R3.

## Addendum, 30 Nov 2026 (evening): R4 round
Stored expressions and tests: `flows/expressions.md`, "R4 built 30 Nov 2026 (evening)". Before copies: `flows/r4-before/`.
- Membership card fixed (empty CollectionDay / BusinessName no longer fail; grant only when the address has a site user).
- Hours ledger and Extension decision write `MemberId` lower-cased (new rows only).
- New, On: Avenue - My hours mirror (bbda0b74...), My bookings mirror (00f4e6e9...), My documents mirror (23c4f7e4...). Grants by role assignment to the site user found case-insensitively in the User Information List; no site user = row written, not shared.
- Designer technique that worked: set expression text with the page's Monaco editor (`setValue`) after opening the expression editor, then click Add twice; build similar actions by "Copy action" and "Paste an action" (right-click on a +); a new flow by "Save As" of a built one (copy is Off; turn On on the details page).
- Not verified: a real member's own view of the mirrors (portal), a staff on-behalf booking from the staff app, a staff verification from the staff app, a rejection, a file link, an Inactive member with an existing mirror row. No backfill: mirrors fill only on the next change of each source row (see the report for the rows).
