# Flow changes for client Part 2 (B2–B5, wording): build specification

Written 6 Dec 2026 from local files only (`flows/expressions.md`, `flows/r3-before/`, `flows/r5-before/`, `flows/PROPOSED_FLOW_CHANGES.md`, `docs/PLAN_PART2_2026-12-05.md`, `references/client-2026-12-05/FEEDBACK_PORTAL_1_PART2.md` §4, `schema/RECONCILE_PART2_2026-12-06.md`, `docs/SWITCHES_CONTRACT.md`, `.private/FLOW_EMAIL_WORDING_2026-12-04.md`, `apps/member-spfx/src/avenue/readSource.ts`). **Nothing here has been built, saved or tested.** Every expression is untested until a run proves it.

## 0. Rules for the builder (read first)

| Rule | Detail |
|---|---|
| Account | Power Automate as `automations@` (the flows' owner). Mail goes through the existing "Avenue mail (automations)" Office 365 Outlook connection. |
| Approval | **F5 (new alert flows) and F7 (e-mail wording) e-mail members: save them only after the developer's explicit OK in chat.** F1–F4 and F6 send no e-mail. |
| Before-copy | Before editing a live flow, copy the Code view of every action you will change (and the trigger, for F3) into `flows/p2-before/<flow name>.json`. That copy is the rollback. |
| Expressions | Type every expression in the **expression editor** (never paste into a text field in the classic designer: it drops `''`). Text value = `@{...}`. Boolean, number, date or null value = **bare `@expr`**. After saving, re-read Code view and compare with this document character by character. |
| Order | Update item **first**, then send. A retry or overlapping run then finds the marker and sends nothing (at most once; a failed send is not retried). |
| Concurrency | Trigger concurrency = 1 on every flow here; every Apply to each sequential (degree 1). |
| Names | Rename new actions to the names given here **before** typing expressions that refer to them (`items('Each_24h')` only works if the loop is called `Each_24h`). |
| After saving | Open run history: the next run must be Succeeded. A failed run in an intake flow leaves the member with no outcome. |
| Rollback | Existing flow: flow page > Version history > restore the version saved before your edit (or re-enter the before-copy). New flow: turn it **Off**; do not delete it. |
| Tests | `gaptest-` ids only, created as `automations@`; removed afterwards **one explicit id at a time** (recycle bin), never a bulk delete. Members are deactivated, never deleted. Test e-mail goes **only** to `tech@dkd.co.in` (or the internal `automations@poweredbyavenue.com`). Never e-mail a real member in a test. |

Abbreviation used only in prose: `T(x)` = `triggerOutputs()?['body/x']`. Expressions below are written out in full.

Constants: site `https://bstreethq.sharepoint.com/sites/Avenue`; facility `flavors-hyattsville`; portal link `https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal.aspx`. The portal already reads `?reservation=<BookingId>` (opens that reservation in My Reservations) and `&action=extend` (opens its Extend dialog) (`AvenuePortal.tsx readDeepLink`, `MyBookings.tsx`). It ignores any other `action` value. So `&action=checkout` and `&action=checkin` are safe to send now: today they open the reservation, which has a Check-In/Check-Out button for today's reservation. Opening the checklist straight away is a **portal change [PROPOSED] for the lead**.

## 1. Prerequisites (in this order)

1. **Schema:** `schema/RECONCILE_PART2_2026-12-06.md` must be applied on the site. As of 6 Dec it has not even been dry-run. Without it, F1–F4 fail at save or run (unknown column) and F5 has no `CheckInRemindedAt` / `CheckInReminderCount`. After the reconcile, reopen each flow so the SharePoint actions load the new columns. Also check in list settings that `AvenueBookings.EndAlertSentAt` exists (it is in `lists.v2.json`, but no flow writes it yet). **UNKNOWN** whether it exists live; the dry run would print a `plan field AvenueBookings.EndAlertSentAt` line if it is missing.
2. **Alerts switch [PROPOSED]:** `AvenueFacilities` has no alerts switch today (columns read from `schema/lists.v2.json`: only `MemberEmailsOn` and `RenewalRemindersOn` gate member mail). The switches contract says every capability is a staff button, so F5 reads a new Yes/No column `ReservationAlertsOn` (default No; missing counts as OFF, as for every new switch). Adding the column (schema, plus a Settings toggle in the staff app) is the schema owner's step, outside this document. Until the column exists and is Yes, F5 sends nothing (fail closed). If the developer declines the switch, delete the `ReservationAlertsOn` term from `Alerts_on` and keep only the `MemberEmailsOn` term.
3. **Portal order:**
   - F3 must be live **before or with** any portal build that sends check-in photos. Staging 1.17.36.0 already sends them, and staging writes to the same lists. With today's "created" trigger, the flow records the item while it still says `Uploading`, before the photos arrive. The portal then clears Outcome, so the member sees no outcome.
   - F6 goes with the portal's category change (§F6).
4. **Existing end alert:** `docs/PLAN_PART2_2026-12-05.md` says an end alert flow exists, but `flows/expressions.md` lists none, `flows/PROPOSED_FLOW_CHANGES.md (a)` "Booking ending soon" is marked "not built", and `docs/CHECKLIST.md` says NEEDS OK. **UNKNOWN.** Before saving F5, search the flow list for "ending soon". If such a flow exists and is On, turn it Off when F5 goes live, so members do not get two "ending" e-mails.

## F1. Avenue - Booking request to Pending booking (eef19366-dddc-44fe-9492-abb6cf8471c9). No e-mail.

Live action order (expressions.md, 13 Nov + 23 Nov): `Author groups`, `IsStaff`, `Member`, `Get_items` … `Get_items_5`, `Get equipment`, `Equipment ids`, `Unknown equipment`, `Refusal`, `Condition`, `Create_item`. Trigger conditions (`ExtendBookingId` empty, `CancelBookingId` empty) are unchanged.

**1. `Create_item` (AvenueBookings):** new field `ReservationType` (Choice; parameter `item/ReservationType/Value`), **bare**:
```
@if(contains(createArray('Cook Station', 'Private Event', 'Client Tasting', 'Annual Food Safety Inspection', 'Storage'), coalesce(triggerOutputs()?['body/ReservationType/Value'], '')), triggerOutputs()?['body/ReservationType/Value'], null)
```
Anything outside the five values, or empty, becomes empty. If the save or a run rejects `null` for a Choice, use the text form `@{if(contains(createArray(...same...), coalesce(triggerOutputs()?['body/ReservationType/Value'], '')), triggerOutputs()?['body/ReservationType/Value'], '')}` and repeat test F1-T3.

**2. `Refusal` (Compose):** two literal replacements, nothing else (approved wording, items 7b/7c). **May already be applied: verify in Code view first.**

| Find (exact) | Replace with |
|---|---|
| `'Refused automatically: only Flavors staff can book for another member.'` | `'Refused automatically: only Flavors staff can reserve for another member.'` |
| `'Refused automatically: the facility is booked for a private event at this time.'` | `'Refused automatically: the facility is reserved for a private event at this time.'` |

Rule order and every other refusal text stay as they are. Both texts reach the member only through `OverlapNote` → Outcome, and the portal never parses them.

**Verify.** Code view: `Create_item` has `item/ReservationType/Value` exactly as above, and `Refusal` contains `can reserve for` and `is reserved for a private`, with no `can book for` or `is booked for`.
- T1: as `automations@` (member `gaptest-biz`, which must be Active), create an `AvenueBookingRequests` item with RequestId `gaptest-p2-f1-1`, FacilityId `flavors-hyattsville`, Space `Dining`, ReservationType `Client Tasting`, and StartUtc/EndUtc **in the past**. Expect booking `gaptest-p2-f1-1` **Declined** with "requested time is not valid" and ReservationType `Client Tasting`. Declined does not alert staff. The decision e-mail goes to `automations@` (internal).
- T2: create an Approved `AvenueBookings` row `gaptest-p2-f1-pe` (Space `Whole facility`, MemberId `automations@poweredbyavenue.com`, tomorrow 10:00–12:00 Eastern). Then request `gaptest-p2-f1-2` (Space `Dining`, 10:30–11:30, type `Private Event`). Expect Declined with `...the facility is reserved for a private event at this time.`
- T3: request `gaptest-p2-f1-3` with no ReservationType (and a past time). Expect the run to succeed and the booking's type to be empty.
- Not testable from `automations@` (it is staff): the "reserve for another member" text. It is checked in Code view only.
- Run history: one Succeeded run per request.

**Cleanup**, by id: requests `gaptest-p2-f1-*`, bookings `gaptest-p2-f1-*`, their `AvenueCalendar` rows (T2's approved row) and `AvenueHoursLedger` `<id>-used` rows, and the `AvenueMyHours` row if the R5 mirror changed one (re-save that ledger month or restore its value). **Rollback:** version history (before-copy of `Create_item` and `Refusal`).

## F2. Avenue - Publish approved booking to calendar (e3331e76-2339-41c3-a036-bf0e441ca63c). No e-mail.

| Action | Change |
|---|---|
| The action that **creates** the `AvenueCalendar` row (Approved and no calendar row; find its exact name in Code view) | New field `item/ReservationType/Value`, **bare**: `@if(empty(coalesce(triggerOutputs()?['body/ReservationType/Value'], '')), null, triggerOutputs()?['body/ReservationType/Value'])` (the booking value is already one of the five, because F1 validated it). Same `null` fallback as F1. |

The delete branch and the Outcome echo are unchanged. Calendar rows that already exist keep an empty type; no backfill is specified (the portal shows the type only when it is present).

**Verify.** Code view as above. T1: create `AvenueBookings` row `gaptest-p2-f2-1`, Status `Approved`, MemberId `automations@poweredbyavenue.com`, ReservationType `Cook Station`, tomorrow. Expect one new `AvenueCalendar` row with BookingId `gaptest-p2-f2-1` and ReservationType `Cook Station`. T2: the same without a type: the row is created and its type is empty. **Cleanup** by id: the 2 bookings, the 2 calendar rows, the `-used` ledger rows and any AvenueMyHours change. **Rollback:** version history.

## F3. Avenue - Check-in submission (85b9e552-7f0b-4a09-8779-a92b1f342888). No e-mail.

### 3.1 Trigger (replace)
| | Before (`flows/r3-before/Check-in-submission.json`) | After |
|---|---|---|
| Operation | "When an item is created" (`GetOnNewItems`) | **"When an item is created or modified"** (`GetOnUpdatedItems`) |
| Site / list | Avenue / AvenueCheckInSubmissions (`d250267a-be36-483b-a80d-dfcfa4cc571c`) | same |
| Split on | `@triggerOutputs()?['body/value']` | same (on) |
| Concurrency | 1 | **set again to 1** (a new trigger has default settings) |
| Trigger condition | none | `@empty(triggerOutputs()?['body/Outcome'])` |

**Why that one condition is enough.** The portal (`readSource.ts submitCheckIn`) writes a check-in in one of two ways:
- **Without photos:** one create with Outcome empty, which gives one run, as today.
- **With photos:** create with `Outcome = 'Uploading'`, attach each photo, then update `Outcome = null`. Every version before the last has Outcome `Uploading`, so the condition is false. Only the final version (photos present, Outcome empty) starts a run. An empty Outcome already excludes `Uploading`, so no second term is needed.

The poll (every minute) sees only the latest version of an item, so a fast upload still gives one run.

**How a second run is prevented.**
1. The flow's last action, `Update_item`, always writes a non-empty Outcome (`Recorded`, `Already recorded` or `Not recorded: …`). The modification it causes therefore fails the trigger condition.
2. If a member clears Outcome on their own item, the re-run finds the existing `AvenueCheckIns` row (or `AvenueEventChecklists` row) by `SubmissionId` and writes `Already recorded`. No second record is created; that check exists already in `Get_items_1` / `Get_items_2`.
3. If a run fails before `Update_item`, nothing is modified, so there is no loop. The member sees no outcome, as today.

**Gotcha (R2, 27 Nov):** deleting the old trigger wipes every dynamic-content chip that pointed at it. Expressions typed as code survive. After the swap, open every action and re-check each field that reads the trigger, in particular `Update_item` Id (`@{triggerOutputs()?['body/ID']}`) and Title, the `Get_items` / `Get_items_1` / `Get_items_2` / `Get_items_3` filters, `Questions`, `Yes_answers`, `Create_item`, `Create_item_1`, `Condition_1`. Then re-read Code view.

### 3.2 Actions
| # | Action | Change |
|---|---|---|
| 1 | NEW `Get_attachments` (SharePoint "Get attachments"), after `Yes_answers`, before `Condition` | Site Avenue, list AvenueCheckInSubmissions, Id `@triggerOutputs()?['body/ID']` (typed as an expression, not a chip). |
| 2 | `Create_item` (AvenueCheckIns) | New `item/PhotoCount`, **bare**: `@length(outputs('Get_attachments')?['body'])` |
| 3 | `Update_item` `item/Outcome` (bare, R3 form) | In the old-text branch, replace `'Not recorded: this is not one of your approved bookings'` with `'Not recorded: this is not one of your approved reservations'` (item 7a; **may already be applied: verify in Code view first**). `Recorded`, `Already recorded` and the event branch's `Not recorded: this is not one of your approved events` are unchanged. |

Deviation from "copy PhotoCount" (deliberate): the member's own `PhotoCount` field is ignored, as their `AllPassed` already is. The value stored is the number of files actually attached to the item, which the flow reads itself (rule: authorise and re-validate at the data boundary). With the portal both numbers are equal. Requiring the photos for items 74–79 on the server is **not** specified here (today only the portal enforces it). It is a [PROPOSED] follow-up.

**Verify.** Code view: trigger type, condition and concurrency as in 3.1; `Get_attachments`; `item/PhotoCount`; the Outcome text. Tests run as `automations@`; Answers `[{"q":"gaptest","a":"Info","v":"x"}]` make AllPassed true, so no failed-checklist mail goes to staff.
- Setup: `AvenueBookings` row `gaptest-p2-ci`, Status Approved, MemberId `automations@poweredbyavenue.com`, today.
- T1, no photo: an intake item with SubmissionId `gaptest-p2-ci-1`, BookingId `gaptest-p2-ci`, Kind `Entry`. Expect exactly 1 run, Outcome `Recorded`, and an AvenueCheckIns row with PhotoCount 0.
- T2, photos, the 3-step write by REST: create `gaptest-p2-ci-2` with Outcome `Uploading`, attach 2 small PNGs, then MERGE `Outcome: null`. Expect run history to show **one** run, started after the clear and none for the `Uploading` versions; Outcome `Recorded`; PhotoCount 2.
- T3, replay: MERGE `Outcome: null` on `gaptest-p2-ci-2` again. Expect one run, `Already recorded`, still one AvenueCheckIns row.
- T4, not owned: SubmissionId `gaptest-p2-ci-4`, BookingId `gaptest-p2-none`. Expect `Not recorded: this is not one of your approved reservations`.
- Run history: exactly 4 runs, all Succeeded (T1, T2, T3, T4). The flow's own Outcome writes start none.

**Cleanup** by id: the intake items (and their attachments), the AvenueCheckIns rows, booking `gaptest-p2-ci` with its calendar and `-used` ledger rows. **Rollback:** version history. The before-copy holds the old trigger, but restoring a version restores the trigger too. If a version restore is not offered, put "When an item is created" back and re-check the chips.

## F4. Avenue - Document submission (10d022e9-c5d6-4c5e-b36b-88c476b3b8b9). No e-mail.

The trigger (created or modified, `@empty(triggerBody()?['Outcome'])`, concurrency 1) is unchanged.

| Action | Change |
|---|---|
| The action that creates the `AvenueMemberDocuments` row (valid branch; check its name in Code view) | New `item/DocNumber` (text): `@{take(trim(coalesce(triggerOutputs()?['body/DocNumber'], '')), 255)}` |
| `Older documents` / superseding updates | **No change.** They only set `SupersededBy` on older rows and create no row. The new row carries its own DocNumber. |

The file properties in `AvenueDocumentFiles`, the HACCP branch and the R4 documents mirror are unchanged. The portal reads DocNumber from the submission (`readSource.ts`), and the mirror has no DocNumber column.

**Verify.** Code view as above.
- **Before T1:** read `AvenueMemberDocuments` for `automations@` and pick a DocType that `automations@` has **no** current row for. A newer document of the same type supersedes the older one, and row 10 (Licence) is a real row.
- T1: submission `gaptest-p2-doc-1` with that DocType, DocNumber `GT-P2-123`, a valid issue and expiry date, and no file. Expect Outcome `Received. Flavors will verify it.` and a new AvenueMemberDocuments row with DocNumber `GT-P2-123` and `SourceSubmissionId` `gaptest-p2-doc-1`.
- T2: the same with DocNumber empty. Expect the row with DocNumber empty.

**Cleanup** by id: the submissions, the AvenueMemberDocuments rows, their AvenueMyDocuments mirror rows, and any file in AvenueDocumentFiles. If a real row got `SupersededBy = gaptest-…`, clear that field on it. **Rollback:** version history.

## F5. Reservation alerts (NEW, SENDS E-MAIL: developer's OK on the wording before saving)

**Choice:** one new flow for the four timed alerts (N1) and one for the repeating check-in reminders (N2). The live 3-2-1 h flow (e5bb9dc5) is **not** edited. Adding a 24 h level to it would mean changing its window, its `Compose` level formula, its `RemindersSent` rewrite and its e-mail body inside a working flow. A new flow leaves it untouched and is rolled back by switching it Off.

Markers on `AvenueBookings`:

| Alert | Marker | Notes |
|---|---|---|
| 24 h reminder | token `24h` appended to `RemindersSent` | The 3-2-1 flow later **overwrites** RemindersSent with `3` / `3,2` / `3,2,1`. That is harmless, because the 24 h window has passed by then. **Collision:** the 3-2-1 test `contains(RemindersSent, '2')` is true for `24h`. It matters only if the 3-hour level never ran (its first run would see level 2 and skip it). N1 marks `24h` only when the start is more than 23 h away, so the 3-hour level (window 2–3 h, 4 polls) normally runs first and overwrites. Residual risk: 4 consecutive failed 3-2-1 runs. |
| Ending soon | `EndAlertSentAt` (DateTime) | The field was made for exactly this alert (`windows.ts endReminderDue`: "the flow writes EndAlertSentAt BEFORE sending"). No flow writes it today (§1.4). |
| Cleanup & Required Checkout | token `end` appended to `RemindersSent` | Written after start, and the 3-2-1 flow never touches a started reservation (its filter is `StartUtc gt now`). |
| Access Period Ending | token `exit` appended to `RemindersSent` | `exit` does not contain `end`. |
| Check-in reminders | `CheckInRemindedAt`, `CheckInReminderCount` | new (reconcile) |

Exit time = `EndUtc + AvenueFacilities.CleanupMinutes` (column `CleanupMinutes`, live value 30; the portal uses the same field, `windows.ts cleanupEndsUtc`). The ending-soon lead time = `AvenueFacilities.CheckoutAlertMinutes` (live 30), the same field as the portal banner. The client's texts say "30 minutes" and "30-minute". The flow puts the field's value into the text, so with today's values the text is exactly the client's.

Side effect of every marker write: the update fires the "created or modified" flows on AvenueBookings (calendar publish, hours ledger, decision e-mail, overlap note, extension decision, My bookings mirror). For an approved, already-notified reservation each one is a no-op (expressions.md, 3-2-1 section). N2 can write up to 6 times per reservation, so expect about 6 × 5 extra short runs.

### Recipient guard (used in every per-item condition; replace `<L>` with the loop name)
```
contains(coalesce(items('<L>')?['MemberId'], ''), '@'), not(endsWith(toLower(coalesce(items('<L>')?['MemberId'], '')), '@example.invalid')), not(startsWith(toLower(coalesce(items('<L>')?['BookingId'], '')), 'demo-')), or(not(outputs('Test_only')), equals(toLower(coalesce(items('<L>')?['MemberId'], '')), 'tech@dkd.co.in'))
```
`Test_only` is a Compose holding the **bare** `@true` while testing. In that state the flows can e-mail nobody but `tech@dkd.co.in`, even with real approved reservations in the list. Going live (developer's word only) = change it to `@false`. Seed rows (`demo-`, `@example.invalid`) are always skipped.

### N1. "Avenue - Reservation alerts" (new): Recurrence every 5 minutes, trigger concurrency 1
| # | Action | Detail |
|---|---|---|
| 1 | `Get_facility_switches` | Get items, AvenueFacilities, filter `FacilityId eq 'flavors-hyattsville'`, top 1 |
| 2 | `Alerts_on` (Condition, = true) | `@and(equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['ReservationAlertsOn'], false), true), equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['MemberEmailsOn'], true), true))`. False: nothing (nothing read, marked or sent). Everything below is in True. |
| 3 | `Test_only` (Compose) | `@true` (bare) |
| 4 | `Cleanup_minutes` (Compose) | `@int(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['CleanupMinutes'], 30))` |
| 5 | `Alert_minutes` (Compose) | `@int(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['CheckoutAlertMinutes'], 30))` |
| 6 | `Portal` (Compose, text) | `https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal.aspx` |
| 7 | Sections A, B, C, D in sequence. Each `Get_*` runs after the previous loop with **Succeeded, Failed, Skipped and TimedOut** all ticked, so one failing section does not stop the others. | |

Each section = `Get items` (AvenueBookings, Top Count 5000), then `Apply to each` over the pure expression `@outputs('Get_x')?['body/value']` (sequential), then a Condition (= true), then in True: `Update item` (AvenueBookings, Id `@items('<L>')?['ID']`, Title `@{items('<L>')?['Title']}`, the marker), then `Send an email (V2)`. The e-mail always has:
- To `@{items('<L>')?['MemberId']}` (dynamic, not a person chip);
- Reply To added through Add dynamic content > Expression: `@coalesce(first(outputs('Get_facility_switches')?['body/value'])?['ReplyToEmail'], '')`;
- Importance Normal;
- the body in HTML (code view of the body editor).

| Sec | Get items filter | Loop | Condition (bare, = true) | Marker (Update item) |
|---|---|---|---|---|
| A 24 h | `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and StartUtc gt '@{addHours(utcNow(), 23)}' and StartUtc le '@{addHours(utcNow(), 24)}'` | `Each_24h` | `@and(not(contains(coalesce(items('Each_24h')?['RemindersSent'], ''), '24h')), equals(convertFromUtc(items('Each_24h')?['StartUtc'], 'Eastern Standard Time', 'yyyy-MM-dd'), convertFromUtc(addDays(utcNow(), 1), 'Eastern Standard Time', 'yyyy-MM-dd')), <guard Each_24h>)` | RemindersSent `@{concat(coalesce(items('Each_24h')?['RemindersSent'], ''), ',24h')}` |
| B ending soon | `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and EndAlertSentAt eq null and EndUtc gt '@{addMinutes(utcNow(), sub(outputs('Alert_minutes'), 5))}' and EndUtc le '@{addMinutes(utcNow(), outputs('Alert_minutes'))}'` | `Each_soon` | `@and(greater(outputs('Alert_minutes'), 5), <guard Each_soon>)` | EndAlertSentAt `@utcNow()` (bare) |
| C end | `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and EndUtc gt '@{addMinutes(utcNow(), -10)}' and EndUtc le '@{utcNow()}'` | `Each_end` | `@and(not(contains(coalesce(items('Each_end')?['RemindersSent'], ''), 'end')), greater(outputs('Cleanup_minutes'), 5), <guard Each_end>)` | RemindersSent `@{concat(coalesce(items('Each_end')?['RemindersSent'], ''), ',end')}` |
| D access ending | `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and EndUtc gt '@{addMinutes(utcNow(), mul(-1, outputs('Cleanup_minutes')))}' and EndUtc le '@{addMinutes(utcNow(), sub(5, outputs('Cleanup_minutes')))}'` | `Each_exit` | `@and(not(contains(coalesce(items('Each_exit')?['RemindersSent'], ''), 'exit')), greater(outputs('Cleanup_minutes'), 5), <guard Each_exit>)` | RemindersSent `@{concat(coalesce(items('Each_exit')?['RemindersSent'], ''), ',exit')}` |

What the windows mean (one poll every 5 minutes):
- A: start 23–24 h away **and** on tomorrow's Eastern calendar date. Without the date check, "tomorrow" would be wrong just after midnight. A reservation approved less than 23 h before its start gets no 24 h reminder (no catch-up, as in 3-2-1; Q-10).
- B: `end − Alert_minutes ≤ now < end − Alert_minutes + 5`, so "ends in 30 minutes" is accurate to 5 minutes. A reservation approved later than that gets no B.
- C: up to 10 minutes after the end (one missed poll tolerated).
- D: `exit − 5 ≤ now < exit`. A poll delayed past a whole 5-minute window misses D (risk).
- A cancelled or declined reservation is never read (`Status eq 'Approved'`).
- An extension approved **after** B or C has fired gets no second B or C at the new end (markers already set). Accepted, noted.

**E-mail texts.** The client's wording is copied exactly from `FEEDBACK_PORTAL_1_PART2.md` §4. `[PROPOSED]` marks anything Avenue adds. Button style (inline, used for every button): `style="display:inline-block;padding:12px 24px;border-radius:999px;background:#1f2a30;color:#ffffff;text-decoration:none;font-weight:600"`. Below, `@{P}` = `@{outputs('Portal')}`, `@{ID}` = `@{encodeUriComponent(items('<L>')?['BookingId'])}`.

**A. Subject:** `Upcoming Reservation Reminder`
```html
<p>Your upcoming reservation is scheduled for tomorrow.</p>
<p>@{convertFromUtc(items('Each_24h')?['StartUtc'], 'Eastern Standard Time', 'dddd, MMMM d, h:mm tt')} – @{convertFromUtc(items('Each_24h')?['EndUtc'], 'Eastern Standard Time', 'h:mm tt')} (Eastern time)</p>  <!-- [PROPOSED] details line; drop if the developer prefers the client text only -->
<p><b>Reservation Management</b><br>Please review your reservation details and ensure you have reserved sufficient time to complete your production activities. Arrive on time and adhere to your scheduled reservation period to avoid interfering with another member's reservation.</p>
<p><a href="@{P}?reservation=@{ID}" style="…">View My Reservation</a></p>
<p><b>Storage Requirements</b><br>If you plan to deliver or bring food, ingredients, products or supplies to the facility before your scheduled reservation date, you must have an active paid storage allocation.</p>
<p>Complimentary overnight storage is limited to a single overnight period immediately following your reservation, subject to availability. It does not cover advance deliveries or extended storage.</p>
<p>Daily, weekly and monthly cold, freezer and dry storage options are available through Avenue.</p>
<p><a href="@{P}" style="…">Purchase Additional Storage</a></p>  <!-- plain portal link: there is no deep link to Storage; [PROPOSED] portal change -->
<p>Thank you for helping us maintain an organized, equitable and professionally managed facility.</p>
```
(The HTML comments are notes for the builder; do not paste them.)

**B. Subject:** `Reservation Ending Soon`
```html
<p>Your reserved production time ends in @{outputs('Alert_minutes')} minutes. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue.</p>
<p><a href="@{P}?reservation=@{ID}&action=extend" style="…">Request an Extension</a></p>  <!-- [PROPOSED] button label; the client named no button; the link works today -->
```

**C. Subject:** `Cleanup & Required Checkout`
```html
<p>Your reserved production time has ended. Your complimentary @{outputs('Cleanup_minutes')}-minute cleanup period has begun.</p>
<p>Before your authorized access period expires, please:</p>
<ul>
<li>Clean and sanitize all equipment and work surfaces used</li>
<li>Restore your assigned workspace for the next member</li>
<li>Remove all trash and dispose of it in the designated Trash Room next to Carolina Kitchen</li>
<li>Complete your required checkout through Avenue</li>
</ul>
<p><b>Trash Disposal Requirements</b></p>
<!-- PLACEHOLDER, OMITTED IN THIS VERSION. Add only after the client answers Q-P14 (may the code go by e-mail?):
<p>Trash Room Access Code: [keypad code]</p>
The code itself is in .private/client-docs-2026-12-05-part2/NOTE_CODE.txt; never type it into this document or any repository file. -->
<p>NO DUMPING is permitted inside the loading dock trash room at Flavors. Violations will result in a $250 fine assessed by the University Town Center Condominium Association. These fees will be passed to the Member for any infraction.</p>
<p>All trash must be disposed of in the designated Trash Room next to Carolina Kitchen. Please ask a Flavors Team Member for assistance if needed.</p>
<p><a href="@{P}?reservation=@{ID}&action=checkout" style="…">Complete My Checkout</a></p>
```
The four bullets are the requirements file's wording, with each first letter capitalised as list items.

**D. Subject:** `Access Period Ending`
```html
<p>Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member.</p>
```

### N2. "Avenue - Check-in reminders" (new): Recurrence every 5 minutes, trigger concurrency 1
Steps 1–3 are the same as in N1: `Get_facility_switches`, `Alerts_on` (same expression; everything below in True), `Test_only` `@true`. Then step 4, `Portal`, as in N1.

| # | Action | Detail |
|---|---|---|
| 5 | `Get_current` (Get items, AvenueBookings, top 5000) | `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and StartUtc le '@{utcNow()}' and EndUtc gt '@{utcNow()}'` (reservation in progress now) |
| 6 | `Each_current` (Apply to each, sequential) | from `@outputs('Get_current')?['body/value']` |
| 6a | `Entry_checkin` (Get items, AvenueCheckIns, top 1) | `BookingId eq '@{items('Each_current')?['BookingId']}' and Kind eq 'Entry'` (Check-In is stored as Kind `Entry`, `contracts.ts CheckInKind`) |
| 6b | `Reminded_count` (Compose) | `@int(coalesce(items('Each_current')?['CheckInReminderCount'], 0))` |
| 6c | `Due_checkin` (Condition, = true) | `@and(equals(length(outputs('Entry_checkin')?['body/value']), 0), less(outputs('Reminded_count'), 6), or(empty(items('Each_current')?['CheckInRemindedAt']), lessOrEquals(ticks(items('Each_current')?['CheckInRemindedAt']), ticks(addMinutes(utcNow(), -9)))), <guard Each_current>)` |
| 6d | True: `Mark_checkin` (Update item, FIRST) | Id `@items('Each_current')?['ID']`; Title `@{items('Each_current')?['Title']}`; CheckInRemindedAt `@utcNow()` (bare); CheckInReminderCount `@add(outputs('Reminded_count'), 1)` (bare) |
| 6e | then `Send_checkin` (Send an email (V2)) | To, Reply To as in N1. Subject `Check-In Reminder` [PROPOSED]. Body [PROPOSED; the client gave no text, so the developer must OK it]: `<p>Your reservation started at @{convertFromUtc(items('Each_current')?['StartUtc'], 'Eastern Standard Time', 'h:mm tt')}. Please complete your Check-In through Avenue.</p><p><a href="@{outputs('Portal')}?reservation=@{encodeUriComponent(items('Each_current')?['BookingId'])}&action=checkin" style="…">Complete My Check-In</a></p>` |

Behaviour:
- The first reminder goes at the start (the first poll after StartUtc), then about every 10 minutes (`-9` absorbs poll jitter).
- At most 6 reminders (start, +10 … +50).
- Reminders stop as soon as an Entry check-in exists, the reservation ends, or it is no longer Approved.

Overlap with the live "Missed entry checklist" flow (cce1b903): it still sends its one nudge at start + EntryGraceMinutes (15) and opens the staff case. The member therefore gets that nudge too. Whether to drop that nudge's member e-mail is a **developer decision, not specified here**.

### N1/N2 verification (Test_only = `@true`; `ReservationAlertsOn` set to Yes for the test window, then back to No)
Test data:
- Optional member row: if none exists, create `AvenueMembers` Title `gaptest-p2-tech`, MemberId `tech@dkd.co.in`, BusinessName `gaptest P2`, FacilityId `flavors-hyattsville`, Status `Active`. It only gives the calendar row a name. The membership-card flow creates a mirror row, which is not shared (no site user). At the end set Status `Inactive` (never delete it).
- Bookings: `AvenueBookings` rows owned by **MemberId `tech@dkd.co.in`**, Status `Approved`, FacilityId `flavors-hyattsville`, created as `automations@`. Creating them Approved also sends the decision e-mail to tech@ and creates calendar and ledger rows (all to clean up). 3-2-1, missed-entry and overdue-exit e-mails may also reach tech@ (expected; still the test address).

| Row (BookingId) | StartUtc / EndUtc at creation | Run N1 / N2 manually | Expected |
|---|---|---|---|
| `gaptest-p2-a` | start = now + 23 h 30 min (tomorrow in Eastern time; if not, use now + 23 h 10 min), end = start + 2 h | N1 | one "Upcoming Reservation Reminder" at tech@; RemindersSent ends `,24h`; 2nd run: nothing |
| `gaptest-p2-b` | start now − 60 min, end now + 28 min | N1 | one "Reservation Ending Soon" ("ends in 30 minutes"); EndAlertSentAt set; 2nd run: nothing |
| `gaptest-p2-c` | start now − 62 min, end now − 2 min | N1 | one "Cleanup & Required Checkout", no access-code line; `,end`; 2nd run: nothing |
| `gaptest-p2-d` | start now − 87 min, end now − 27 min (exit in 3 min) | N1 | one "Access Period Ending"; `,exit`; 2nd run: nothing |
| `gaptest-p2-e` | start now − 1 min, end now + 2 h | N2 | run 1: one "Check-In Reminder", count 1; immediate run 2: nothing; after 10 min: count 2; then create AvenueCheckIns `gaptest-p2-e-ci` (BookingId `gaptest-p2-e`, Kind Entry, AllPassed Yes): next run: nothing |
| `gaptest-p2-e6` | as e, CheckInReminderCount = 6 | N2 | nothing |
| negative | B-window row with Status `Pending`; and with MemberId `automations@poweredbyavenue.com` | N1 | nothing (status filter; Test_only guard) |

- Run view: in each sent case, `Update item` succeeded **before** `Send an email (V2)` and the loop shows only the expected rows.
- Arrival at tech@dkd.co.in is confirmed by the developer.
- The `b`–`e` rows also get N2 reminders, missed-entry nudges and overdue-exit mails (all to tech@). This is expected noise.

**Cleanup** by id:
- the `gaptest-p2-*` bookings;
- their AvenueCalendar rows and `-used` ledger rows, and the AvenueMyHours row `tech@dkd.co.in|<month>`;
- AvenueCheckIns `gaptest-p2-e-ci`;
- the member row: set it Inactive.

Set `ReservationAlertsOn` back to No unless the developer says otherwise. **Go-live** (developer's word only): `Test_only` → `@false`, then `ReservationAlertsOn` Yes, then turn Off any old "ending soon" flow (§1.4). **Rollback:** turn N1/N2 Off (or set `ReservationAlertsOn` No).

## F6. Support category `Booking` → `Reservation`. No e-mail.

**Correction to the brief:**
- There is no hard-coded `createArray('Booking', …)` in the live flows any more. On 27 Nov (R1, expressions.md "Live edits 27 Nov 2026") flow 1 "Avenue - Support message to case" (`aa9db7b4-80b0-4099-ad9e-4a12843a63b5`) replaced it with the `Topic` lookup. A category is now valid when an **Active row with that Title exists in `AvenueSupportCategories`** (`Compose 1`: `greater(length(body('Topic')?['value']),0)`).
- Flow 2 "Support reply to echo" has no category check.
- So accepting both values is a **data change**, not an expression change.

| Step | What |
|---|---|
| 1 | Code view of flow 1: search for `createArray(`. Expected: no category list. **If one is found** (the live flow differs from the doc), replace its list with `createArray('Booking', 'Reservation', 'Billing', 'Documents', 'Equipment', 'Other')` and record it. |
| 2 | Add one `AvenueSupportCategories` row: FacilityId `flavors-hyattsville`, Title `Reservation`, Active Yes, SortOrder = the `Booking` row's. **Keep `Booking` Active.** Old threads, and replies the current portal sends, still say `Booking`, and the Topic lookup refuses an inactive title ("Not accepted: … a category are needed"). |
| 3 | Timing: do step 2 **only together with or after** the portal release that sends `Reservation` (the lead's change: `contracts.ts SUPPORT_CATEGORIES`, `SupportView topicLabel`, `BookFlow.tsx`). The portal reads the catalogue, so an earlier row would show members a sixth topic. That release must show `Booking` and `Reservation` as one "Reservations" topic. |

New cases take the catalogue spelling (`Reservation`); old cases keep `Booking`. Whether staff-app filters or reports on `Category = "Booking"` need both values is **UNKNOWN** (not checked).

**Verify** (after the portal release): message `gaptest-p2-sup-1` with category `Reservation` gets `Received · Flavors replies here in the portal` and a case with Category `Reservation`; `gaptest-p2-sup-2` with `Booking` gets the same. **Cleanup** by id: the messages and the cases. **Rollback:** set the `Reservation` row Active = No.

## F7. Approved wording booking → reservation (items 1–7 of `.private/FLOW_EMAIL_WORDING_2026-12-04.md`). Sends e-mail: needs the developer's OK.

**May already be applied: verify in Code view first.** A previous attempt was interrupted, so the state is UNKNOWN. For each flow:
1. Open Code view and search for `booking` (case-insensitive).
2. Change it **only inside quoted literal text** (subject, body, Outcome).
3. Never change it in column or action names (`BookingId`, `AvenueBookings`, `body/…`, `Get_items`).
4. Record which items were already done.

| # | Flow (id) | Find (literal) | Replace with |
|---|---|---|---|
| 1 | Booking reminders 3-2-1 h (e5bb9dc5-48c5-4545-8415-459f1505e3da) | Subject `Reminder: your Flavors booking starts at ` | `Reminder: your Flavors reservation starts at ` |
| 1 | same | Body `Your booking at ` | `Your reservation at ` |
| 2 | Booking decision e-mail (95d91bb5-b7cf-404a-aed4-9b02d4ae2c3a) | Subject `Your Flavors booking is ` | `Your Flavors reservation is ` (any other "booking" in the body likewise) |
| 3 | Failed checklist alert (9e35967f-75b0-4f57-ae42-384827660f34) | Member subject `Checklist flagged for your Flavors booking` | `Checklist flagged for your Flavors reservation`. Staff subject `Failed <kind> checklist` unchanged. |
| 4 | Overlap note to other members (1cd15abe-446d-4981-a574-52de35bfe0f3) | `Another booking overlaps yours` | `Another reservation overlaps yours` |
| 5 | Missed entry checklist (cce1b903-e986-4fe0-bd02-161ec825af35) | body "…staff can see the booking" (exact live text UNKNOWN: read it) | "…staff can see the reservation" |
| 6 | New request alert to staff (d283e5e1-c16a-413d-b94e-40dddbff38f9) | `New booking request waiting for approval` | `New reservation request waiting for approval` |
| 7a | Check-in submission (85b9e552-…) | covered by F3 #3 | |
| 7b, 7c | Booking request (eef19366-…) | covered by F1 #2 | |

Out of scope (not approved): other old words in these e-mails (for example "entry checklist" vs Check-In), and flow display names (flows keep their names).

**Verify.** For each flow, Code view shows no `booking` inside literal text. Run history: the next run is Succeeded. No member test is needed. The scheduled flows (1, 5) show the change on their next real send; a test send, if wanted, uses a tech@-owned `gaptest-` booking as in F5. **Rollback:** version history per flow.

## Summary of risks and unknowns
- **UNKNOWN:**
  - whether the reconcile, F1's and F3's text edits, and F7 are already partly applied;
  - whether a "Booking ending soon" flow exists;
  - whether `EndAlertSentAt` exists live;
  - the exact missed-entry body text;
  - whether staff-app filters depend on support Category `Booking`.
- `ReservationAlertsOn` is [PROPOSED] and needs a schema and staff-app step. Without it F5 stays silent.
- `24h` contains `2`: in a rare case it suppresses the 3-2-1 level 2 (see the F5 marker table).
- 5-minute windows (B, D) can be missed if a poll is late; an extension after B or C gets no second alert; a late approval gets no catch-up alerts.
- Check-in reminder wording and the "Request an Extension" label are [PROPOSED] (no client text). The trash-room code is withheld until Q-P14. Members may get the missed-entry nudge in addition to the repeating reminders.
- Staging 1.17.36.0 already sends check-in photos against the live "created" trigger, so photo check-ins made there before F3 may show no outcome.
- PhotoCount is the server-side attachment count, not the member's field. The required photos for items 74–79 are enforced only in the portal.
