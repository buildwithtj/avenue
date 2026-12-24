# Power Automate expressions (source of truth)

The flows are built in the Power Automate designer (no Dataverse in this environment, so no solution export yet). These are the exact expressions typed into them, kept here so they can be reviewed and rebuilt. `FACILITY` is the single Phase 1 facility id, `flavors-hyattsville`.

## Avenue - Booking request to Pending booking (eef19366-dddc-44fe-9492-abb6cf8471c9)

Trigger: item created in `AvenueBookingRequests`.

- `Get items` (AvenueBookings): `BookingId eq '@{triggerOutputs()?['body/RequestId']}'`
- `Get items 1` (AvenueMemberDocuments, expired): `MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and ExpiryDate lt '@{utcNow('yyyy-MM-dd')}T00:00:00Z'`
- `Get items 2` (AvenueComplianceOverrides, active): `MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and Active eq 1`
- Condition: `@length(outputs('Get_items')?['body/value'])` = 0 and `@empty(triggerOutputs()?['body/CancelBookingId'])` = true
- Create item (AvenueBookings): MemberId = `@{triggerOutputs()?['body/Author/Email']}` (never a member-supplied field), BookingId = RequestId, RequestedAt = `@{utcNow()}`, and:

Status:
```
@{if(or(lessOrEquals(ticks(triggerOutputs()?['body/EndUtc']), ticks(triggerOutputs()?['body/StartUtc'])), less(ticks(triggerOutputs()?['body/StartUtc']), ticks(utcNow())), not(equals(triggerOutputs()?['body/FacilityId'], 'flavors-hyattsville')), and(greater(length(outputs('Get_items_1')?['body/value']), 0), equals(length(outputs('Get_items_2')?['body/value']), 0))), 'Declined', 'Pending')}
```

OverlapNote (reason shown to staff and, through Outcome, to the member):
```
@{if(or(lessOrEquals(ticks(triggerOutputs()?['body/EndUtc']), ticks(triggerOutputs()?['body/StartUtc'])), less(ticks(triggerOutputs()?['body/StartUtc']), ticks(utcNow()))), 'Refused automatically: the requested time is not valid.', if(not(equals(triggerOutputs()?['body/FacilityId'], 'flavors-hyattsville')), 'Refused automatically: unknown facility.', if(and(greater(length(outputs('Get_items_1')?['body/value']), 0), equals(length(outputs('Get_items_2')?['body/value']), 0)), 'Refused automatically: a required document has expired. The Flavors owner can override.', '')))}
```

## Avenue - Publish approved booking to calendar (e3331e76-2339-41c3-a036-bf0e441ca63c)

Trigger: item created or modified in `AvenueBookings`. Approved and no calendar row: create it (name from `AvenueMembers.BusinessName`, else "Member"). Any other status: delete the booking's calendar rows. Then echo the status to the member's own request item:

- `Get items 2` (AvenueBookingRequests): `RequestId eq '@{triggerOutputs()?['body/BookingId']}'`
- If found, Update item Outcome:
```
@{take(concat(triggerOutputs()?['body/Status/Value'], if(empty(triggerOutputs()?['body/CancelRequestedAt']), '', ' · cancellation requested, Flavors will reply'), if(empty(triggerOutputs()?['body/OverlapNote']), '', concat(' · Note: ', triggerOutputs()?['body/OverlapNote']))), 250)}
```
`Outcome` is display-only. Members can edit their own intake items, so no flow ever reads `Outcome` back.

## Avenue - Booking cancellation request (47d1abf9-2948-4abb-899b-7ecf5c19536c)

- `Get items` (AvenueBookings): `BookingId eq '@{triggerOutputs()?['body/CancelBookingId']}' and MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and (Status eq 'Approved' or Status eq 'Pending')`
- Exactly one match, then: `@greaterOrEquals(sub(ticks(first(outputs('Get_items')?['body/value'])?['StartUtc']), ticks(utcNow())), 864000000000)` = true → Status Cancelled; else CancelRequestedAt = `@{utcNow()}`.

## Avenue - Hours ledger (f867cee5-1ca2-48f1-a7f0-390541eb1574), concurrency 1

- Used row if Approved and no `<BookingId>-used` row: Hours = `@div(float(sub(ticks(triggerOutputs()?['body/EndUtc']), ticks(triggerOutputs()?['body/StartUtc']))), 36000000000)`, Period = `@{formatDateTime(triggerOutputs()?['body/StartUtc'], 'yyyy-MM')}`
- Credit row if Cancelled or No-show credited, a Used row exists and no `<BookingId>-credit` row: Hours = `@mul(-1, first(outputs('Get_items')?['body/value'])?['Hours'])`

## Avenue - Daily document status check (f6033619-54a9-44d7-8b8f-5c69373c3cf5), daily

Status per document (date-only comparison; Expiring = within 30 days, the original default pending Q-11):
```
@{if(less(substring(items('Apply_to_each')?['ExpiryDate'], 0, 10), utcNow('yyyy-MM-dd')), 'Expired', if(less(substring(items('Apply_to_each')?['ExpiryDate'], 0, 10), addDays(utcNow(), 30, 'yyyy-MM-dd')), 'Expiring', 'Current'))}
```
Only rows whose computed status differs are updated, so versions don't pile up daily. Note: `lt` is not a workflow function; `less` is (first run failed on this, fixed and re-tested).

## Concurrency
Every flow that checks for an existing row before writing runs with **trigger concurrency = 1**: request→booking, calendar publish, cancellation, hours ledger, check-in, document submission. A test with three identical check-in submissions sent at the same instant recorded exactly one, after two had been recorded before the change.

## Avenue - Check-in submission (85b9e552-7f0b-4a09-8779-a92b1f342888)

Trigger: item created in `AvenueCheckInSubmissions` (own-items intake).
- `Get items` (AvenueBookings): `BookingId eq '@{triggerOutputs()?['body/BookingId']}' and MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and Status eq 'Approved'`
- `Get items 1` (AvenueCheckIns): `SubmissionId eq '@{triggerOutputs()?['body/SubmissionId']}'`
- If exactly one booking and no existing record: create `AvenueCheckIns` row (FacilityId and BookingId from the booking, MemberId from the author, Kind, Answers, AllPassed, SubmittedAt = utcNow()).
- Outcome: `Recorded`, `Already recorded`, or `Not recorded: this is not one of your approved bookings`.

## Avenue - Document submission (10d022e9-c5d6-4c5e-b36b-88c476b3b8b9)

Trigger: item created or modified in `AvenueDocumentSubmissions`, trigger condition `@empty(triggerBody()?['Outcome'])`, concurrency 1.
(A condition on `Attachments` stopped the trigger from ever firing, so it was removed. The portal instead creates the submission with Outcome = `Uploading`, uploads the file, then clears Outcome; that update starts the flow with the file present.)
- `Get items` (AvenueMemberDocuments): `SourceSubmissionId eq '@{triggerOutputs()?['body/SubmissionId']}'`
- Valid when: no existing row, SubmissionId and DocType present, and expiry after issue:
```
@and(equals(length(outputs('Get_items')?['body/value']), 0), not(empty(triggerOutputs()?['body/SubmissionId'])), not(empty(triggerOutputs()?['body/DocType/Value'])), greater(substring(coalesce(triggerOutputs()?['body/ExpiryDate'], '0000-00-00'), 0, 10), substring(coalesce(triggerOutputs()?['body/IssueDate'], '9999-99-99'), 0, 10)))
```
- Valid: each attachment is copied to the private `AvenueDocumentFiles` library as `<SubmissionId>-<file name>` and tagged (FacilityId, MemberId = author, DocType, SourceSubmissionId). The document is registered in `AvenueMemberDocuments` with Verified = No and DocStatus computed as in the daily check. Outcome: `Received. Flavors will verify it.`
- Invalid: Outcome `Already received` or `Not accepted: choose a document type and an expiry date after the issue date, then send it again`.

## Dates
The Avenue site's regional time zone is **Eastern** (changed from the Pacific default on 12 Nov 2026), matching the facility. The portal writes date-only values as `YYYY-MM-DDT12:00:00Z` so no time zone can move them by a day. Before the change, a test expiry of 30 June was stored as 29 June.

## Avenue - Booking reminders 3-2-1 h (e5bb9dc5-48c5-4545-8415-459f1505e3da), every 15 min, concurrency 1

CHK-03: reminders 3, 2 and 1 hour before an approved booking, once each. Mail goes from automations@poweredbyavenue.com through the "Avenue mail (automations)" Office 365 Outlook connection.

- `Get items` (AvenueBookings), Top Count 5000: `Status eq 'Approved' and StartUtc gt '@{utcNow()}' and StartUtc le '@{addHours(utcNow(), 3)}'`
- `Apply to each` (sequential) over the results.
- `Compose` (reminder due now, 1–3): `@{min(add(div(sub(ticks(items('Apply_to_each')?['StartUtc']), ticks(utcNow())), 36000000000), 1), 3)}`
- `Condition` = true: `@and(not(contains(coalesce(items('Apply_to_each')?['RemindersSent'], ''), outputs('Compose'))), contains(coalesce(items('Apply_to_each')?['MemberId'], ''), '@'))`
- True: `Update item` **first**, then send, so a retry or overlapping run never sends twice (at most once; a failed send is not retried). RemindersSent:
```
@{if(equals(string(outputs('Compose')), '1'), '3,2,1', if(equals(string(outputs('Compose')), '2'), '3,2', '3'))}
```
  Marking the earlier levels as sent means a booking approved late gets only the reminder currently due, with no catch-up burst. [PROPOSED] until the client answers question 35 / Q-10 (catch-up).
- `Send an email (V2)` To `@{items('Apply_to_each')?['MemberId']}` (To field switched to "Use dynamic content"), Subject `Reminder: your Flavors booking starts at @{convertFromUtc(items('Apply_to_each')?['StartUtc'], 'Eastern Standard Time', 'h:mm tt')}`, body with the full date/time in Eastern time and the portal link. No other member's data.
- Side effect: the update fires the calendar and hours-ledger flows (trigger "created or modified"); both are no-ops for an already-approved booking.

## Avenue - Notice e-mail (sign in to view) (d89ad065-dc16-4bc4-8135-b9f98f680b52)

COM-01: members get a generic "sign in to view" e-mail; the notice content stays in Avenue. Built by a parallel browser agent and checked read-only by a second agent against the spec (no mismatches).

- Trigger: item created in `AvenueNotices` (polls every minute, split on). Trigger condition: `@equals(triggerOutputs()?['body/Active'], true)`. Withdrawing or editing a notice sends nothing.
- `Get items` (AvenueMembers), Top Count 5000: `Status eq 'Active' and FacilityId eq '@{triggerOutputs()?['body/FacilityId']}'`
- `Select` from `@outputs('Get_items')?['body/value']`, map (text mode) `@{item()?['MemberId']}`
- `Condition` = true: `@greater(length(body('Select')), 0)` (no members, no e-mail)
- `Send an email (V2)`: To automations@poweredbyavenue.com, **BCC** `@{join(body('Select'), ';')}` so members never see each other's addresses. Subject "New notice from Flavors Culinary Hub"; body "Flavors has posted a new notice for members. Sign in to Avenue to read it: <site link>". Never the notice title or body.
- Ceiling: one message carries at most 500 recipients (Exchange Online limit); split into batches of 500 if a facility ever has more active members.

## Avenue - Missed entry checklist (cce1b903-e986-4fe0-bd02-161ec825af35), every 5 min, concurrency 1

CHK-04: once an approved booking has started and the grace period has passed with no entry checklist, the member gets one nudge, and the booking appears in the staff Check-ins screen until staff log outreach. Built by a parallel browser agent and reviewed read-only by a second agent (no mismatches).

- `Get items` (AvenueFacilities, top 1): `FacilityId eq 'flavors-hyattsville'`
- `Compose` (grace minutes): `@{coalesce(first(outputs('Get_items')?['body/value'])?['EntryGraceMinutes'], 15)}`. 15 is [PROPOSED] (Q-10) and is set in the facility row, so it changes without editing the flow.
- `Get items 1` (AvenueBookings, top 5000):
  `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and MissedCheckInAt eq null and EndUtc gt '@{utcNow()}' and StartUtc le '@{addMinutes(utcNow(), mul(-1, int(outputs('Compose'))))}'`
- Per booking, `Get items 2` (AvenueCheckIns, top 1): `BookingId eq '@{items('Apply_to_each')?['BookingId']}' and Kind eq 'Entry'`
- `Condition` = true: `@and(equals(length(outputs('Get_items_2')?['body/value']), 0), not(empty(items('Apply_to_each')?['MemberId'])))`
- True: `Update item` MissedCheckInAt = `@{utcNow()}` **first** (no second nudge, even on retry), then `Send an email (V2)` to the member: start time in Eastern time, the portal link, and a note that staff can see the booking.
- Staff side: Check-ins screen (see `apps/staff-powerapps/README.md`); "Log outreach and resolve" writes OutreachAt/By/Note, which closes the case for good.

## Staff alert address
`AvenueFacilities.StaffAlertEmail` (edited on the staff app's Settings screen). Every staff e-mail is skipped while it is empty: `@not(empty(first(outputs('Get_items')?['body/value'])?['StaffAlertEmail']))`.

## Avenue - New request alert to staff (d283e5e1-c16a-413d-b94e-40dddbff38f9)
Trigger: item created in `AvenueBookings`. Condition: `@equals(triggerOutputs()?['body/Status/Value'], 'Pending')`. Pending is set only by the request flow, so a staff-created (approved) booking never alerts.
- `Get items` (AvenueFacilities, top 1): `FacilityId eq '@{triggerOutputs()?['body/FacilityId']}'`
- If StaffAlertEmail is set, send "New booking request waiting for approval". The body names the member, the space and the Eastern-time window.

## Avenue - Booking decision e-mail to member (95d91bb5-b7cf-404a-aed4-9b02d4ae2c3a), concurrency 1
Trigger: item created or modified in `AvenueBookings`. Trigger condition:
```
@and(or(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), equals(triggerOutputs()?['body/Status/Value'], 'Declined'), equals(triggerOutputs()?['body/Status/Value'], 'Cancelled')), not(equals(triggerOutputs()?['body/Status/Value'], coalesce(triggerOutputs()?['body/DecisionNotified'], ''))), not(empty(triggerOutputs()?['body/MemberId'])))
```
- `Update item` first: DecisionNotified = `@{triggerOutputs()?['body/Status/Value']}`. The next modification no longer matches the condition, so there is no loop and no second e-mail. Power Automate's generic "circular loop" save warning is expected.
- E-mail: "Your Flavors booking is <status>". It gives the space and Eastern start time, plus `Note from Flavors: <OverlapNote>` when a note exists.

## Avenue - Failed checklist alert (9e35967f-75b0-4f57-ae42-384827660f34), CHK-05
Trigger: item created in `AvenueCheckIns`, condition `@equals(triggerOutputs()?['body/AllPassed'], false)`.
- Update the check-in: AlertSentAt = `@{utcNow()}`.
- Member e-mail "Checklist flagged for your Flavors booking". Staff e-mail "Failed <kind> checklist", sent only if StaffAlertEmail is set.
- No answers in either e-mail: answers are read only in Avenue.

## Avenue - Overdue exit checklist (1fca2bb8-2dc0-42c4-ab01-aee0c375d486), every 5 min, concurrency 1, CHK-06
- Grace: `@{coalesce(first(outputs('Get_items')?['body/value'])?['ExitGraceMinutes'], 15)}` (15 [PROPOSED], Q-10).
- Bookings: `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and ExitFlaggedAt eq null and EndUtc le '@{addMinutes(utcNow(), mul(-1, int(outputs('Compose'))))}' and EndUtc gt '@{addHours(utcNow(), -12)}'`
- Per booking: an Entry check-in exists and no Exit exists. Then mark ExitFlaggedAt **first**, e-mail the member "Exit checklist not received…", and e-mail staff "Exit checklist overdue" if StaffAlertEmail is set.
- A booking with no entry at all is a missed entry (handled by the missed-entry flow), not an overdue exit.

## Changes to existing flows (12 Nov afternoon)
- **Booking request → Pending booking:**
  - `Get_items_3` finds approved private events that overlap the request: `Status eq 'Approved' and Space eq 'Whole facility' and FacilityId eq 'flavors-hyattsville' and StartUtc lt '@{triggerOutputs()?['body/EndUtc']}' and EndUtc gt '@{triggerOutputs()?['body/StartUtc']}'`. A match declines the request with "Refused automatically: the facility is booked for a private event at this time."
  - `Get_items_4` finds the author's membership if it is Inactive: `MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and Status eq 'Inactive'`. A match declines with "Refused automatically: this membership is not active."
  - The Status and OverlapNote expressions now include both checks.
- **Hours ledger:** Period is `@{convertFromUtc(triggerOutputs()?['body/StartUtc'], 'Eastern Standard Time', 'yyyy-MM')}` (was the UTC month). Both the Used and the Credit back rows changed.

## Avenue - Overlap note to other members (1cd15abe-446d-4981-a574-52de35bfe0f3), concurrency 1, BKG-04
Trigger: item created or modified in `AvenueBookings`. Trigger condition: `@and(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), not(empty(triggerOutputs()?['body/OverlapNote'])), empty(triggerOutputs()?['body/OverlapNotified']))`
- `Update item` first: OverlapNotified = `yes`. Each note is sent once; the save shows the expected "circular loop" warning.
- `Get items`: `Status eq 'Approved' and FacilityId eq 'flavors-hyattsville' and BookingId ne '<this>' and StartUtc lt '<this end>' and EndUtc gt '<this start>'` (top 50).
- For each result whose member is a different member, e-mail "Another booking overlaps yours" with the note. The other member is never named.

## Booking request flow: extension guard
Trigger condition added: `@empty(triggerOutputs()?['body/ExtendBookingId'])`. An extra-time request never creates a booking; "Avenue - Extension request" handles it.

## Avenue - Extension request (7a312a41-0a9e-4fad-857d-84f52f89cc9d), concurrency 1, BKG-08
Trigger: item created in `AvenueBookingRequests`, condition `@not(empty(triggerOutputs()?['body/ExtendBookingId']))`.
- Booking: `BookingId eq '<ExtendBookingId>' and MemberId eq '<author email>' and Status eq 'Approved'`.
- Accept only if:
  - exactly one booking matches;
  - the new end is later than the booking's end and later than now;
  - no other request is waiting (ExtensionDecision empty or `Done-…`).
- If accepted:
  - count the approved bookings overlapping the extra time;
  - write ExtensionTo, ExtensionRequestedAt, ExtensionRequestId, ExtensionConflict, and ExtensionDecision `Pending`;
  - set the member's Outcome to "Extension requested · Flavors will reply";
  - e-mail staff, if the alert address is set.
- If not accepted: set Outcome to "Not accepted: …".

## Avenue - Extension decision (6d9890b4-99f6-4b17-82b6-087fb12d40ad), concurrency 1
Trigger: booking created or modified with ExtensionDecision `Approved` or `Declined` and ExtensionTo set.
- **Approved:**
  - Booking: EndUtc = ExtensionTo, ExtensionDecision `Done-Approved`.
  - Calendar row: EndUtc updated.
  - Ledger: new row "Hours used (extension)", EntryId/ChargeKey `<BookingId>-ext-<ExtensionRequestId>` (unique, so idempotent), hours = the extra time, Period in Eastern time.
  - Member: Outcome "Extension approved · now ends …"; e-mail "Extra time approved".
- **Declined:**
  - Booking: ExtensionDecision `Done-Declined`; the end time is unchanged.
  - Member: Outcome "Extension not approved"; e-mail.
- Staff "Extend now" in the app writes an already-approved extension (`staff-<GUID>` request id), and this flow applies it.

## Avenue - Membership card (concurrency 1)
Trigger: item created or modified in `AvenueMembers` (condition: MemberId not empty).
- `Get items` on `AvenueMyMembership`: `MemberId eq '<MemberId>'` (top 1).
- Status `Inactive`: delete the member's row, so access ends with it (fail closed).
- Otherwise:
  - update the row if it exists, or create it, copying BusinessName, PlanId, CollectionDay and Status;
  - then **Grant access to an item or a folder**: Recipients = MemberId, Role = Can view, Notify = No. This gives item-level read to that member only.
- The list itself has the private permission set (owners, automations, staff Contribute, owner Edit); members have no list-level access.


## 13 Nov 2026 audit-gap changes (saved and code-reviewed; live re-test pending)

**Rule for array inputs:** the `from` of Select / Filter array and the input of Apply to each must be a pure expression (`@outputs(...)`, no braces). `@{...}` yields text and fails with "value must be an array" (found by a live test on 13 Nov, fixed in the three flows below).

### Booking request to Pending booking (eef19366-dddc-44fe-9492-abb6cf8471c9)
Actions run in this order after the trigger: `Author groups`, `IsStaff`, `Member`, `Get_items`, `Get_items_1`, `Get_items_2`, `Get_items_3`, `Get_items_4`, `Get_items_5`, `Get equipment`, `Equipment ids`, `Unknown equipment`, `Refusal`, `Condition`, `Create_item`.
- `Author groups` (SharePoint HTTP request, GET): `_api/web/siteusers?$filter=Email eq '@{triggerOutputs()?['body/Author/Email']}'&$expand=Groups&$select=Id,Groups/Title`, header `Accept: application/json;odata=nometadata`. An empty list means not staff.
- `IsStaff`: `@or(contains(string(body('Author_groups')), 'Avenue Flavors Staff'), contains(string(body('Author_groups')), 'Avenue Flavors Owner'), contains(string(body('Author_groups')), 'Avenue Owners'))` (a bare expression so the output is a boolean; `@{...}` made it text and `not()` failed, 14 Nov)
- `Member`: `@{if(empty(triggerOutputs()?['body/OnBehalfOf']), triggerOutputs()?['body/Author/Email'], toLower(trim(triggerOutputs()?['body/OnBehalfOf'])))}`
- `Get_items_1` (expired documents): `MemberId eq '@{outputs('Member')}' and SupersededBy eq null and ExpiryDate lt '@{utcNow('yyyy-MM-dd')}T00:00:00Z'`
- `Get_items_2` (active overrides): `MemberId eq '@{outputs('Member')}' and Active eq 1`
- `Get_items_5` (active compliance holds, added 20 Nov): list AvenueComplianceHolds, `MemberId eq '@{outputs('Member')}' and Active eq 1`. Refusal rule order is now: ..., active membership, **compliance hold**, equipment, expired document, private event.
- `Get_items_4` (must find exactly one ACTIVE membership, top 2): `MemberId eq '@{outputs('Member')}' and Status eq 'Active' and FacilityId eq 'flavors-hyattsville'`
- `Get equipment`: AvenueEquipment, top 500, `FacilityId eq 'flavors-hyattsville' and Active eq 1`. `Equipment ids` (Select): from `@outputs('Get_equipment')?['body/value']`, map `@{item()?['EquipmentId']}`. `Unknown equipment` (Filter array): from `@split(coalesce(triggerOutputs()?['body/EquipmentIds'], ''), ';')`, where `@and(not(empty(trim(item()))), not(contains(body('Equipment_ids'), trim(item()))))`.
- `Refusal` (Compose, **rule order matters**: staff-only on-behalf, time, facility, active membership, equipment, expired document, private event):
```
@{if(and(not(empty(triggerOutputs()?['body/OnBehalfOf'])), not(outputs('IsStaff'))), 'Refused automatically: only Flavors staff can book for another member.', if(or(lessOrEquals(ticks(triggerOutputs()?['body/EndUtc']), ticks(triggerOutputs()?['body/StartUtc'])), less(ticks(triggerOutputs()?['body/StartUtc']), ticks(utcNow()))), 'Refused automatically: the requested time is not valid.', if(not(equals(triggerOutputs()?['body/FacilityId'], 'flavors-hyattsville')), 'Refused automatically: unknown facility.', if(not(equals(length(outputs('Get_items_4')?['body/value']), 1)), 'Refused automatically: this membership is not active.', if(greater(length(outputs('Get_items_5')?['body/value']), 0), 'Refused automatically: a compliance review is open on your account. Flavors will contact you.', if(or(and(equals(triggerOutputs()?['body/Space/Value'], 'Kitchen'), empty(trim(coalesce(triggerOutputs()?['body/EquipmentIds'], '')))), greater(length(body('Unknown_equipment')), 0)), 'Refused automatically: choose equipment from the Flavors equipment list.', if(and(greater(length(outputs('Get_items_1')?['body/value']), 0), equals(length(outputs('Get_items_2')?['body/value']), 0)), 'Refused automatically: a required document has expired. The Flavors owner can override.', if(greater(length(outputs('Get_items_3')?['body/value']), 0), 'Refused automatically: the facility is booked for a private event at this time.', ''))))))))}
```
- `Create_item` (AvenueBookings): `MemberId` = `@{outputs('Member')}`; `Status` = `@{if(empty(outputs('Refusal')), if(and(not(empty(triggerOutputs()?['body/OnBehalfOf'])), outputs('IsStaff')), 'Approved', 'Pending'), 'Declined')}`; `OverlapNote` = `@{if(empty(outputs('Refusal')), coalesce(triggerOutputs()?['body/StaffNote'], ''), outputs('Refusal'))}`; `BookedBy` = `@{if(empty(triggerOutputs()?['body/OnBehalfOf']), '', triggerOutputs()?['body/Author/Email'])}`; `DecidedBy` = `@{if(and(empty(outputs('Refusal')), not(empty(triggerOutputs()?['body/OnBehalfOf']))), triggerOutputs()?['body/Author/Email'], '')}`; `DecidedAt` = `@if(and(empty(outputs('Refusal')), not(empty(triggerOutputs()?['body/OnBehalfOf']))), utcNow(), null)` (a bare expression: inside `@{...}` null became an empty string and SharePoint rejected it as a date, so every MEMBER request failed at Create_item; fixed 14 Nov).

### Document submission (10d022e9-c5d6-4c5e-b36b-88c476b3b8b9)
Same `Author groups` / `IsStaff` / `Member` block. The validity condition also requires `or(empty(triggerOutputs()?['body/OnBehalfOf']), outputs('IsStaff'))`. File properties and `AvenueMemberDocuments.MemberId` use `outputs('Member')`; `UploadedBy` = author e-mail. After the new row, `Older documents` (same member, same DocType, `SupersededBy eq null`, other SourceSubmissionId, `ExpiryDate lt` the new expiry) are each updated with `SupersededBy` = the new SubmissionId.

### Check-in submission (85b9e552-7f0b-4a09-8779-a92b1f342888)
`Questions` (active questions of that Kind) and `Yes answers` (Filter array, from `@json(coalesce(triggerOutputs()?['body/Answers'], '[]'))`, where `@equals(item()?['a'], 'Yes')`). `AllPassed` = `@{and(equals(length(json(coalesce(triggerOutputs()?['body/Answers'], '[]'))), length(outputs('Questions')?['body/value'])), equals(length(body('Yes_answers')), length(outputs('Questions')?['body/value'])))}` ([PROPOSED] rule: all active questions answered Yes). The member's own `AllPassed` is ignored.

### Booking decision e-mail (95d91bb5-b7cf-404a-aed4-9b02d4ae2c3a)
Body now ends with a paragraph linking to the Avenue portal (same URL as the reminder e-mail).

### Notice e-mail (d89ad065-dc16-4bc4-8135-b9f98f680b52 per earlier section)
After the trigger: `Current notice` (Get item), `Already notified` (condition: `NotifiedAt` set or notice not active, then Terminate), `Update item` setting `NotifiedAt` = utcNow(), then the existing actions. Marks before sending.

### Not saved
"Avenue - Document renewal reminder": saved since 1 Dec; 30/15/10-day stages and ON since 2 Dec (section "Document renewal reminder 30/15/10 days" below).

## Booking request flow: overdue payment refusal (BKG-14) and cancel-item guard (23 Nov 2026, saved and tested live)
- `Refusal` gains one rule straight after "this membership is not active" (rule order: staff-only on-behalf, time, facility, active membership, **overdue payment**, compliance hold, equipment, expired document, private event):
```
if(contains(createArray('PastDue', 'Unpaid'), coalesce(first(outputs('Get_items_4')?['body/value'])?['PaymentStatus']?['Value'], '')), 'Refused automatically: a payment is overdue. Please contact Flavors.', <the rest unchanged>)
```
  `Get_items_4` is the member's single Active AvenueMembers row. Only `OwnerOverride` (set by the owner) lets an overdue member book; there is no staff bypass, including staff booking on the member's behalf (BKG-14: owner only). Empty PaymentStatus (members created before Stripe) is not overdue.
- Second trigger condition: `@empty(triggerOutputs()?['body/CancelBookingId'])`. Cancel items have no times; before this they reached `Get_items_3` and failed with "String was not recognized as a valid DateTime" (run 23 Nov 10:58 IST, item 94). The cancellation flow handles them.
- Live test 23 Nov (automations@, staff on behalf of TDDAdmin): member row 10 set PastDue → request `gaptest-bkg14-1` became booking 88 **Declined** "Refused automatically: a payment is overdue. Please contact Flavors."; PaymentStatus restored to empty; request 95 and booking 88 recycled by id. Not tested: OwnerOverride passing, a member's own (non-staff) request.

## Support, Events, Storage — LIVE (built and tested 23 Nov 2026; first written here as a spec)
**Correction (23 Nov 2026, P7):** these six flows are no longer "specified, not built": they were built, saved and tested live on 23 Nov (docs/STATUS.md, 23 Nov night: Support new message -> case + Outcome, staff reply echoed; Event request -> case with quote; Storage -> case). The expressions below are the **specification they were built from, not a copy of the live flows**. Before editing any of them, re-read the live expressions from Code view and update this section to match (the live Support flow, for example, was not changed when the portal ThreadId fix shipped). All six run at trigger concurrency 1, as the service account `automations@`, and follow the standing rules: member identity = item author (never a field), `Outcome`/`Reply` are display-only and never read back, a refused item gets "Not accepted: …", generic e-mails only (COM-02), and a bare `@expr` for every boolean or date value (`@{...}` makes text).

Shared steps for the three intake flows (same block as the booking flow): `Author groups` (HTTP request to SharePoint, GET `_api/web/siteusers?$filter=Email eq '@{triggerOutputs()?['body/Author/Email']}'&$expand=Groups&$select=Id,Groups/Title`, header `Accept: application/json;odata=nometadata`), `IsStaff` = `@or(contains(string(body('Author_groups')), 'Avenue Flavors Staff'), contains(string(body('Author_groups')), 'Avenue Flavors Owner'), contains(string(body('Author_groups')), 'Avenue Owners'))`, `Member` = `@{toLower(triggerOutputs()?['body/Author/Email'])}`. Staff may write to these intake lists too; a staff-authored item is treated as the staff member's own message or request (no `OnBehalfOf` in this release).

### 1. Avenue - Support message to case (concurrency 1), ADM-03
Trigger: item created in `AvenueSupportMessages`, condition `@not(empty(triggerOutputs()?['body/MessageId']))`.
- `Valid` = `@and(not(empty(trim(coalesce(triggerOutputs()?['body/Subject'], '')))), not(empty(trim(coalesce(triggerOutputs()?['body/Body'], '')))), less(length(coalesce(triggerOutputs()?['body/Body'], '')), 4001), contains(createArray('Booking', 'Billing', 'Documents', 'Equipment', 'Other'), triggerOutputs()?['body/Category/Value']))`. A bare expression so the output is a boolean.
- Not valid: update the item, `Outcome` = `Not accepted: a subject, a message (up to 4,000 characters) and a category are needed.`; stop.
- `Thread id` = `@{if(empty(triggerOutputs()?['body/ThreadId']), triggerOutputs()?['body/MessageId'], triggerOutputs()?['body/ThreadId'])}`. A new conversation is a message with an empty ThreadId; the flow writes that value back to the item's `ThreadId` (the portal sends the thread's id for a reply).
- A reply may only continue the member's own thread: `Get items` on `AvenueSupportCases`, filter `ThreadId eq '@{outputs('Thread_id')}' and MemberId eq '@{outputs('Member')}'`, top 1. If `ThreadId` was supplied but no row matches: `Outcome` = `Not accepted: that conversation was not found.`; stop.
- No row (new thread): create `AvenueSupportCases`: FacilityId `flavors-hyattsville`, CaseId `@{outputs('Thread_id')}`, ThreadId, MemberId `@{outputs('Member')}`, Category `@{triggerOutputs()?['body/Category/Value']}`, Subject, LastMessage = Body, Status `Open`, CreatedAt `@utcNow()` (bare: a date).
- Row exists (reply): update it: LastMessage = Body, Status `Open` (reopens a Closed or Answered thread), StaffReply and RepliedAt left as they are.
- Update the member's item: ThreadId = `@{outputs('Thread_id')}`, `Outcome` = `Received · Flavors replies here in the portal`.
- E-mail staff only if `StaffAlertEmail` is set: generic "A member sent a message" with the portal link; no message text.

### 2. Avenue - Support reply to echo (concurrency 1), ADM-03
Trigger: item modified in `AvenueSupportCases`, condition `@and(not(empty(trim(coalesce(triggerOutputs()?['body/StaffReply'], '')))), not(equals(triggerOutputs()?['body/Status/Value'], 'Open')))`. The staff app sets `StaffReply`, `RepliedBy`, `RepliedAt` and Status `Answered` (or `Closed`) in one Patch.
- There is no "already echoed" marker column in this release, so the echo is written to be idempotent: a repeat run writes the same Reply and Outcome again and changes nothing. The consequence is that the optional e-mail below can repeat if the case row is edited again (see doubts).
- `Thread items`: `Get items` on `AvenueSupportMessages`, filter `ThreadId eq '@{triggerOutputs()?['body/ThreadId']}'`.
- `Apply to each` item of `Thread items`: update `Reply` = `@{triggerOutputs()?['body/StaffReply']}` and `Outcome` = `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Closed'), 'Closed by Flavors', 'Answered')}`. (The member's own items are readable only by their author, so the flow runs as `automations@`; it must not grant any other access.)
- Optional: e-mail the member a generic "Flavors replied: open Avenue" message (COM-02: no reply text in the e-mail). Omit this step in the first release unless the client wants it, because without an echo marker it can repeat.

### 3. Avenue - Event request to case (concurrency 1), BKG-16/17
Trigger: item created in `AvenueEventRequests`, condition `@not(empty(triggerOutputs()?['body/RequestId']))`.
- Price table (member, dining room only, cents): Simplicity 95000, Opulence 120000, Elevation 140000, Platinum 185000. `Quote` = `@{int(if(equals(triggerOutputs()?['body/Package/Value'], 'Simplicity'), 95000, if(equals(triggerOutputs()?['body/Package/Value'], 'Opulence'), 120000, if(equals(triggerOutputs()?['body/Package/Value'], 'Elevation'), 140000, if(equals(triggerOutputs()?['body/Package/Value'], 'Platinum'), 185000, 0)))))}`. A 0 quote means an unknown package.
- `Refusal` = `@{if(equals(int(outputs('Quote')), 0), 'Not accepted: choose Simplicity, Opulence, Elevation or Platinum.', if(not(greater(ticks(triggerOutputs()?['body/EventDate']), ticks(addDays(utcNow(), 14)))), 'Not accepted: the event date must be at least 14 days from today.', if(or(less(int(coalesce(triggerOutputs()?['body/Guests'], 0)), 1), greater(int(coalesce(triggerOutputs()?['body/Guests'], 0)), 60)), 'Not accepted: guests must be between 1 and 60.', if(greater(length(body('Active_member')?['value']), 0), '', 'Not accepted: your membership must be active to request an event.'))))}`. The 14-day minimum notice and the 60-guest limit are [PROPOSED] (the sheet gives 50 seats with the current set-up and about 60 as a pre-filled note, Q-22); the member price applies only to an active member (get `Active member` = `Get items` on `AvenueMembers`, `MemberId eq '@{outputs('Member')}' and Status eq 'Active'`, top 1).
- Refused: update the item, `Outcome` = `@{outputs('Refusal')}`; stop.
- Otherwise create `AvenueEventCases`: FacilityId, CaseId `@{triggerOutputs()?['body/RequestId']}`, RequestId, MemberId `@{outputs('Member')}`, Package, EventDate `@triggerOutputs()?['body/EventDate']` (bare), Guests, Notes, QuoteCents `@int(outputs('Quote'))` (bare), Status `Requested`.
- Update the item: `Outcome` = `Received · quote $` followed by `@{div(int(outputs('Quote')), 100)}` and ` for the package; Flavors confirms before anything is invoiced`.
- No Stripe object is created by this flow; money moves only when staff approve (flow 4 / the staff app).

### 4. Avenue - Event decision to echo (concurrency 1), BKG-16/17
Trigger: item modified in `AvenueEventCases`, condition `@or(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), equals(triggerOutputs()?['body/Status/Value'], 'Declined'), equals(triggerOutputs()?['body/Status/Value'], 'Invoiced'))`. The staff app Approve sets Status `Approved`, `DecidedBy` = `User().Email`, `DecidedAt` = `Now()` and also creates an `AvenueHostRequests` item (Kind `EventInvoice`, Payload `{"memberEmail": "<MemberId>", "packageName": "<Package>", "eventDate": "yyyy-mm-dd", "member": true}`), whose host answer (deposit and balance invoices) a staff member copies into `InvoiceId` and Status `Invoiced`.
- `Request item`: `Get items` on `AvenueEventRequests`, filter `RequestId eq '@{triggerOutputs()?['body/RequestId']}'`, top 1; if none, stop.
- Update that item: `Outcome` = `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Declined'), 'Not approved', if(equals(triggerOutputs()?['body/Status/Value'], 'Invoiced'), 'Approved · invoices sent', 'Approved · invoices follow'))}`, `Reply` = `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Invoiced'), 'See Billing for your deposit and balance invoices.', if(equals(triggerOutputs()?['body/Status/Value'], 'Declined'), 'Flavors could not take this event. Message Flavors for details.', 'Flavors approved your request.'))}`.
- Idempotent (writes the same text again on a repeat run). E-mail, if wanted, is the generic "open Avenue" message only.

### 5. Avenue - Storage request to case (concurrency 1), Q-25
Trigger: item created in `AvenueStorageRequests`, condition `@not(empty(triggerOutputs()?['body/RequestId']))`.
- `Refusal` = `@{if(or(less(int(coalesce(triggerOutputs()?['body/Quantity'], 0)), 1), greater(int(coalesce(triggerOutputs()?['body/Quantity'], 0)), 20)), 'Not accepted: quantity must be between 1 and 20.', if(greater(length(body('Active_member')?['value']), 0), '', 'Not accepted: your membership must be active to request storage.'))}` (`Active member` as in flow 3; the 20 limit is [PROPOSED]).
- Refused: update the item, `Outcome` = `@{outputs('Refusal')}`; stop.
- Otherwise create `AvenueStorageCases`: FacilityId, CaseId `@{triggerOutputs()?['body/RequestId']}`, RequestId, MemberId, Item `@{triggerOutputs()?['body/Item/Value']}`, Quantity, Notes, `MonthlyCents` left empty (staff enter the amount; no price is applied automatically because the sheet's storage prices are ambiguous), Status `Requested`.
- Update the item: `Outcome` = `Received · Flavors confirms the price and availability`.

### 6. Avenue - Storage decision to echo (concurrency 1), Q-25
Trigger: item modified in `AvenueStorageCases`, condition `@or(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), equals(triggerOutputs()?['body/Status/Value'], 'Declined'))`.
- `Request item`: `Get items` on `AvenueStorageRequests`, filter `RequestId eq '@{triggerOutputs()?['body/RequestId']}'`, top 1; if none, stop.
- Update it: `Outcome` = `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), 'Approved', 'Not approved')}`, `Reply` = `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Approved'), concat('Approved at $', string(div(int(coalesce(triggerOutputs()?['body/MonthlyCents'], 0)), 100)), ' a month. Flavors will bill you directly.'), 'Flavors could not take this request. Message Flavors for details.')}`.
- Storage is billed by hand outside Avenue (no invoice, no Stripe object, no host call).

## Redesign flows (specified, not built) — P7, 23 Nov 2026
**Nothing in this section exists in Power Automate. Every expression is untested.** Same standing rules as above: run as `automations@`, trigger concurrency 1, member identity = item author (never a field), `Outcome`/`Reply` display only, generic e-mails only (COM-02), and a **bare `@expr`** for every boolean, number or date value (`@{...}` makes text). Edits to the live Support flow (R1, R2 below) start by re-reading its Code view. Lists: `schema/lists.v2.json` (AvenueSupportCategories, AvenueSupportFiles, AvenueMyDocuments, AvenueMyHours, AvenueMyBookings are [PROPOSED] and not on the site).

### R1. Support message to case: category from AvenueSupportCategories (edit of the live flow 1) — LIVE 27 Nov 2026, as built in "Live edits 27 Nov 2026" below (differs from this spec)
Precondition: `Category` is Text on `AvenueSupportMessages` and `AvenueSupportCases` [PROPOSED]. The Choice -> Text conversion of a live column is UNTESTED: create a `gaptest-` copy of the list, add Choice values, convert, and confirm existing values survive before touching the real lists. Until then keep reading `Category/Value`.
- New step before `Valid`: `Topic` = `Get items` on `AvenueSupportCategories`, Filter Query `FacilityId eq 'flavors-hyattsville' and Title eq '@{replace(trim(coalesce(triggerOutputs()?['body/Category'], '')), '''', '''''')}' and Active eq 1`, Top Count 1.
- `Valid` (replaces the hard-coded `createArray('Booking', …)` test):
```
@and(not(empty(trim(coalesce(triggerOutputs()?['body/Subject'], '')))), not(empty(trim(coalesce(triggerOutputs()?['body/Body'], '')))), less(length(coalesce(triggerOutputs()?['body/Body'], '')), 4001), equals(length(outputs('Topic')?['body/value']), 1))
```
- `Create item` / `Update item` on the case: Category = `@{first(outputs('Topic')?['body/value'])?['Title']}` (the catalogue's spelling, not the member's).
- Not valid: unchanged Outcome text (`Not accepted: a subject, a message (up to 4,000 characters) and a category are needed.`).

### R2. Support attachments to a private library (added to the live flow 1, after the case is created or updated) — LIVE 27 Nov 2026 (built as in "R2 built 27 Nov 2026" below; differs from this spec)
Trigger change first (the P6 portal attaches files with the document trick: create with Outcome `Uploading`, attach, then clear Outcome): trigger **item created or modified**, condition `@and(not(empty(triggerOutputs()?['body/MessageId'])), empty(triggerOutputs()?['body/Outcome']))`. The flow's own Outcome write then does not re-trigger it; a text-only message (one create, no Outcome) behaves as today.
Limits (developer decision 23 Nov; retention is Q-R3, not invented): images and PDF only, at most 5 files, 10 MB each. A message that breaks the limits is still recorded; the files are not copied and the Outcome says so.
- `Files` = `Get attachments` (AvenueSupportMessages, Id = `@{triggerOutputs()?['body/ID']}`).
- `Allowed files` (Filter array), from `@outputs('Files')?['body']`, where:
```
@or(endsWith(toLower(item()?['DisplayName']), '.pdf'), endsWith(toLower(item()?['DisplayName']), '.png'), endsWith(toLower(item()?['DisplayName']), '.jpg'), endsWith(toLower(item()?['DisplayName']), '.jpeg'), endsWith(toLower(item()?['DisplayName']), '.gif'), endsWith(toLower(item()?['DisplayName']), '.webp'), endsWith(toLower(item()?['DisplayName']), '.heic'))
```
- `Files ok` = `@and(lessOrEquals(length(outputs('Files')?['body']), 5), equals(length(body('Allowed_files')), length(outputs('Files')?['body'])))` (bare boolean).
- If `Files ok`: Apply to each over `@body('Allowed_files')`: `Get attachment content`; condition `@lessOrEquals(length(base64(body('Get_attachment_content'))), 13981016)` (10 MB as base64 length; larger files are skipped and counted); `Create file` in `AvenueSupportFiles`, folder `/AvenueSupportFiles/@{outputs('Thread_id')}`, name `@{triggerOutputs()?['body/MessageId']}-@{items('Apply_to_each')?['DisplayName']}`; `Update file properties`: FacilityId `flavors-hyattsville`, CaseId `@{outputs('Thread_id')}`, MemberId `@{outputs('Member')}`, MessageId `@{triggerOutputs()?['body/MessageId']}`.
- The library has the private permission set (staff and owner Contribute, no members). The member keeps the original attachment on their own item; nothing is granted to anyone.
- Outcome when files were refused: `Received · attachments not kept: send images or PDF, at most 5 files of 10 MB each`.

### R3. Avenue - Support case delete (owner only), spec only
Developer decision 23 Nov: staff **archive** (Status `Archived`, `ArchivedBy`, `ArchivedAt`); hard delete is owner-only and goes through this flow. Q-R5 (may admins delete at all?) is open: **do not build until the client answers.**
- Trigger: `When an item is created` in `AvenueHostRequests`, condition `@equals(triggerOutputs()?['body/Kind/Value'], 'DeleteSupportCase')` (needs the choice `DeleteSupportCase` added to Kind; Payload `{"caseId": "<CaseId>"}`).
- `Is owner` (bare): `@or(contains(string(body('Author_groups')), 'Avenue Flavors Owner'), contains(string(body('Author_groups')), 'Avenue Owners'))` with the same `Author groups` HTTP step as above. Not owner: Outcome `Refused: only the Flavors owner can delete a support case.`; stop.
- `Case` = `Get items` on `AvenueSupportCases`, `CaseId eq '@{replace(json(triggerOutputs()?['body/Payload'])?['caseId'], '''', '''''')}' and Status eq 'Archived'`, top 1. Only an archived case can be deleted (two deliberate steps). None: Outcome `Refused: archive the case first.`; stop.
- Delete, one explicit id at a time (never a bulk delete): each `AvenueSupportMessages` item with `ThreadId eq '<CaseId>'`, each `AvenueSupportFiles` file with `CaseId eq '<CaseId>'`, then the case row. SharePoint deletes go to the site recycle bin (restorable for its retention period).
- Outcome `Deleted case <CaseId>: <n> messages, <m> files`. No e-mail.

### R4. Avenue - My documents mirror (concurrency 1), same pattern as the Membership card
Trigger: item created or modified in `AvenueMemberDocuments`.
- `Existing` = `Get items` on `AvenueMyDocuments`, `DocKey eq 'doc-@{triggerOutputs()?['body/ID']}'`, top 1.
- Superseded rows are removed from the mirror: if `@not(empty(triggerOutputs()?['body/SupersededBy']))`, delete the `Existing` row (if any) and stop.
- `File` = `Get files (properties only)` on `AvenueDocumentFiles`, filter `SourceSubmissionId eq '@{triggerOutputs()?['body/SourceSubmissionId']}'`, top 1. `FileUrl` = `@{coalesce(first(outputs('File')?['body/value'])?['{Link}'], '')}` (the member's item grant below does NOT grant the file: the link opens only for staff until a file grant is designed, see doubts).
- Update `Existing` or create: FacilityId, DocKey `doc-@{triggerOutputs()?['body/ID']}`, MemberId `@{toLower(triggerOutputs()?['body/MemberId'])}`, DocType `@{triggerOutputs()?['body/DocType/Value']}`, IssueDate `@triggerOutputs()?['body/IssueDate']` (bare), ExpiryDate `@triggerOutputs()?['body/ExpiryDate']` (bare), Status `@{triggerOutputs()?['body/DocStatus/Value']}`, Verified `@coalesce(triggerOutputs()?['body/Verified'], false)` (bare), FileUrl.
- Then **Grant access to an item or a folder** on the mirror row: Recipients = MemberId, Role = Can view, Notify = No. The list itself stays private (staff and owner only).
- If the member's `AvenueMembers` Status is `Inactive` (Get items, top 1): delete the row instead (fail closed, as the membership card does).

### R5. Avenue - My hours mirror (concurrency 1)
Trigger: item created or modified in `AvenueHoursLedger`.
- `Key` = `@{toLower(triggerOutputs()?['body/MemberId'])}|@{triggerOutputs()?['body/Period']}`.
- `Month rows` = `Get items` on `AvenueHoursLedger`, `MemberId eq '@{triggerOutputs()?['body/MemberId']}' and Period eq '@{triggerOutputs()?['body/Period']}'`, top 5000. `Used` (Select, from `@outputs('Month_rows')?['body/value']`, map `@item()?['Hours']`); `UsedHours` = `@{xpath(xml(json(concat('{"r":{"h":', string(body('Used')), '}}'))), 'sum(/r/h)')}` (sum of the month's ledger rows, credits and adjustments included).
- `Allowance` = MonthlyHours of the member's plan: `Get items` on `AvenueMembers` (MemberId, top 1) then `Get items` on `AvenuePlans` (`PlanId eq '<PlanId>'`, top 1); `AllowanceHours` = `@float(coalesce(first(outputs('Plan')?['body/value'])?['MonthlyHours'], 0))` (bare).
- `ExtraHours` = `@max(0, sub(float(outputs('UsedHours')), outputs('AllowanceHours')))` (bare). Extra-hour billing rules stay with Q-06/Q-R2; this is display only.
- Upsert `AvenueMyHours` by `HoursKey eq '<Key>'` (FacilityId, HoursKey, MemberId, Period, UsedHours, AllowanceHours, ExtraHours as bare numbers), then grant the row to the member (Can view, Notify = No).

### R6. Avenue - My bookings mirror (concurrency 1)
Trigger: item created or modified in `AvenueBookings`, condition `@not(empty(triggerOutputs()?['body/BookedBy']))` (only bookings staff made on a member's behalf; the member already sees their own requests, A2).
- Upsert `AvenueMyBookings` by `BookingId eq '@{triggerOutputs()?['body/BookingId']}'`: FacilityId, BookingId, MemberId `@{toLower(triggerOutputs()?['body/MemberId'])}`, Space `@{triggerOutputs()?['body/Space/Value']}`, EquipmentIds, StartUtc `@triggerOutputs()?['body/StartUtc']` and EndUtc `@coalesce(triggerOutputs()?['body/ActualEndUtc'], triggerOutputs()?['body/ExtensionTo'], triggerOutputs()?['body/EndUtc'])` (bare dates; check the extension field semantics against the extension flow before building), Status `@{triggerOutputs()?['body/Status/Value']}`.
- Grant the row to the member (Can view, Notify = No). Cancelled bookings stay in the mirror with Status `Cancelled` (the member sees the cancellation).

### R7. Notice default expiry
Built in the staff app (Notices: "Hide after (hours)", default 24, empty = keep): `ExpiresAt` = `DateAdd(Now(), hours, TimeUnit.Hours)` at publish. [PROPOSED, Q-R1.] **No flow deletes notices**: expired notices are hidden by the portal (`ExpiresAt` in the past) and stay in the list. If the client later wants a server-side default for notices created elsewhere, a flow on `AvenueNotices` create would set `ExpiresAt` = `@addHours(utcNow(), 24)` (bare) only when `@empty(triggerOutputs()?['body/ExpiresAt'])`; not specified further until Q-R1 is answered. Note: editing a published notice (withdraw -> edit -> publish) creates a new notice item, so the existing "Notice e-mail" flow sends its generic "new notice" e-mail again.

### R8. Re-opened Events/Storage cases (edit of the live flows 4 and 6) — LIVE 27 Nov 2026 (see below)
The staff app can now set a decided case back to `Requested` (Re-open). The live decision-echo flows trigger only on Approved/Declined/Invoiced, so the member's Outcome would keep the old decision. Add `Requested` to both trigger conditions, and in the Outcome expression map `Requested` -> `Re-opened by Flavors` (Reply `Flavors is reviewing your request again.`). Re-read the live Code view first.

### R9. Support reply echo with Archived (edit of the live flow 2) — LIVE 27 Nov 2026 (see below)
Staff can now set Status `Archived` (and change Category). Flow 2 fires on any modification with a non-empty StaffReply and Status not Open, so archiving re-echoes the last reply (idempotent, same text). Change its Outcome expression to `@{if(equals(triggerOutputs()?['body/Status/Value'], 'Archived'), 'Archived by Flavors', if(equals(triggerOutputs()?['body/Status/Value'], 'Closed'), 'Closed by Flavors', 'Answered'))}` (the portal from P6 shows an Archived chip for any Outcome starting "Archived") and keep the optional member e-mail off. Re-read the live Code view first.

## Live edits 27 Nov 2026 (R1, R8, R9, R2 built)
Edited in the Power Automate designer as `automations@` (Browser 1). Before/after JSON of every edited action was copied out of the designer ("Copy entire action") and compared. `S` = `triggerOutputs()?['body/Status/Value']`.

**R9, flow 2 (Support reply to echo).** Outcome part of the update body:
- before: `if(equals(S,'Closed'),'Closed by Flavors','Answered')`
- after: `if(equals(S,'Archived'),'Archived by Flavors',if(equals(S,'Closed'),'Closed by Flavors','Answered'))`. Trigger and member e-mail unchanged (no e-mail step).
- Test: case 7 StaffReply + Status Archived -> message 12 Outcome `Archived by Flavors`, Reply echoed. PASS.

**R8, flows 4 and 6 (Event / Storage decision to echo).** The live flows already had a Condition after a `Send_an_HTTP_request_to_SharePoint` lookup of the request item (not the spec's trigger condition):
- before: `@and(contains(createArray('Approved','Declined'[,'Invoiced' on Events]),S),greater(length(body('Send_an_HTTP_request_to_SharePoint')?['value']),0))`
- after: `@and(or(contains(createArray(...same...),S),and(equals(S,'Requested'),not(empty(coalesce(triggerOutputs()?['body/DecidedBy'],''))))),greater(length(body('Send_an_HTTP_request_to_SharePoint')?['value']),0))`. A brand-new case (Requested, no DecidedBy) is not echoed; a re-opened one (Requested after a decision, DecidedBy set) is.
- Body: Outcome now `if(equals(S,'Requested'),'Re-opened by Flavors',<previous mapping>)`, Reply `if(equals(S,'Requested'),'Flavors is reviewing your request again.',<previous mapping>)`.
- Test: EventCases 3 / StorageCases 3 created Requested without DecidedBy -> request Outcome unchanged (guard PASS); then DecidedBy set + Requested -> EventRequests 6 and StorageRequests 5 Outcome `Re-opened by Flavors`, Reply `Flavors is reviewing your request again.` PASS. Note: the staff app's Re-open must keep `DecidedBy` filled (it does not clear it today) or the echo will not fire.

**R1, flow 1 (Support message to case).**
- Column: `AvenueSupportMessages.Category` converted Choice -> Text (REST MERGE, FieldTypeKind 2, 204; existing value `Booking` kept). `AvenueSupportCases.Category` was already Text.
- Category read that works on both Choice and Text (used below as `CAT`): `json(if(startsWith(string(X),'{'),string(X),concat('{"Value":"',replace(string(X),'"',''),'"}')))?['Value']` with `X` = `triggerOutputs()?['body/Category']`.
- New action `Topic` (Send an HTTP request to SharePoint, GET, header `accept: application/json;odata=nometadata`), after the existing `Send_an_HTTP_request_to_SharePoint`, Uri: `@concat('_api/web/lists/getbytitle(''AvenueSupportCategories'')/items?$select=Title&$top=1&$filter=FacilityId eq ''flavors-hyattsville'' and Active eq 1 and Title eq ''',encodeUriComponent(replace(CAT,'''','''''')),'''')`.
- `Compose 1` (validity, runAfter Topic): before `contains(createArray('Booking','Billing','Documents','Equipment','Other'),triggerOutputs()?['body/Category/Value'])`; after `greater(length(body('Topic')?['value']),0)` (rest of the and() unchanged).
- Case create (`Send_an_HTTP_request_to_SharePoint_1` body): before `'Category',triggerOutputs()?['body/Category/Value']`; after `'Category',first(body('Topic')?['value'])?['Title']` (the catalogue's spelling).
- Tests: gaptest-sup-1 Booking (while still Choice) -> `Received · Flavors replies here in the portal`, case 6 Category Booking; after the conversion gaptest-sup-2 Billing -> Received, case 7; gaptest-sup-3 "Nonsense topic" -> `Not accepted: a subject, a message (up to 4,000 characters) and a category are needed.` PASS.

**R2: first left unbuilt (superseded by "R2 built 27 Nov 2026" below).** It needed the live trigger replaced (created -> created or modified with an Outcome condition) plus about five new actions and a library copy; not reliable to do in this designer without the Flow API. Until it is built, the portal must not offer attachments on support messages: with the current "created" trigger the flow runs before files arrive, and if the portal later clears `Outcome` (the "Uploading" trick) the member is left with no outcome.

**Cleanup:** recycled one id at a time (all 200): AvenueSupportMessages 11, 12, 13; AvenueSupportCases 6, 7; AvenueEventRequests 6; AvenueStorageRequests 5; AvenueEventCases 3; AvenueStorageCases 3.

### R2 built 27 Nov 2026
Edited in the new designer as `automations@` (flow id `aa9db7b4-80b0-4099-ad9e-4a12843a63b5`, the live flow, not a copy). Rollback: `flows/r2-before.json` (old trigger + final update action; the new actions are simply removable). Read back from Code view after saving.
- **Trigger** replaced: `GetOnNewItems` -> `GetOnUpdatedItems` ("When an item is created or modified"), same site/list (`88420e75-...`), splitOn `@triggerOutputs()?['body/value']`, concurrency 1, trigger condition `@and(not(empty(triggerOutputs()?['body/MessageId'])), empty(triggerOutputs()?['body/Outcome']))`. Difference: the live trigger had **no** trigger condition before (spec assumed `not(empty(MessageId))`). Every terminal path already wrote a non-empty Outcome (`Send_an_HTTP_request_to_SharePoint_3` always runs last), so no loop.
- New actions, all after `Condition_1`, before `Send_an_HTTP_request_to_SharePoint_3`; default designer names kept (differs from the spec's names):
  - `Get_attachments` (SharePoint Get attachments, list `88420e75-...`, Id `@triggerOutputs()?['body/ID']`).
  - `Filter_array` (spec `Allowed files`): from `@outputs('Get_attachments')?['body']`, where = the spec's `or(endsWith(toLower(item()?['DisplayName']), '.pdf' ... '.webp', '.heic'))` plus `.heif` (the portal allows HEIF).
  - `Compose_2` (spec `Files ok`), bare boolean: `@and(lessOrEquals(length(outputs('Get_attachments')?['body']), 5), equals(length(body('Filter_array')), length(outputs('Get_attachments')?['body'])))`.
  - `Condition_2`: `@and(empty(outputs('Compose_1')), outputs('Compose_2'))` equals `@true` (also skips copying for a refused message). True: `Apply_to_each` over `@body('Filter_array')`: `Get_attachment_content` (Id `@triggerOutputs()?['body/ID']`, File Identifier `@items('Apply_to_each')?['Id']`), `Condition_3` `@lessOrEquals(length(base64(body('Get_attachment_content'))), 13981016)` equals `@true`; True: `Create_file` (folder `/AvenueSupportFiles` = library root, no folders; name `@concat(outputs('Compose'), '-', triggerOutputs()?['body/MessageId'], '-', items('Apply_to_each')?['DisplayName'])`, content `@body('Get_attachment_content')`), then `Send_an_HTTP_request_to_SharePoint_4` (POST, headers accept/content-type nometadata, `X-HTTP-Method` MERGE, `IF-MATCH` *) on `_api/web/lists/getbytitle('AvenueSupportFiles')/items(@{outputs('Create_file')?['body/ItemId']})`, body `@addProperty(addProperty(addProperty(addProperty(json('{}'),'FacilityId','flavors-hyattsville'),'CaseId',outputs('Compose')),'MemberId',toLower(triggerOutputs()?['body/Author/Email'])),'MessageId',triggerOutputs()?['body/MessageId'])`. Difference: file properties are set with an HTTP request (as the rest of this flow does), not the "Update file properties" action. MemberId comes from the item author, as in the case row.
  - A file over 10 MB is skipped without a message (the spec said "counted"; not built).
- **Final update** `Send_an_HTTP_request_to_SharePoint_3`: runs after `Condition_2` on all four statuses (succeeded, failed, skipped, timed out) so a member always gets an Outcome. Body: `@addProperty(addProperty(json('{}'),'ThreadId',outputs('Compose')),'Outcome',if(not(empty(outputs('Compose_1'))),outputs('Compose_1'),if(equals(actions('Condition_2')?['status'],'Succeeded'),if(outputs('Compose_2'),'Received \u00b7 Flavors replies here in the portal','Received \u00b7 attachments not kept: send images or PDF, at most 5 files of 10 MB each'),'Received \u00b7 attachments could not be saved')))` (the last text, used only if the attachment steps fail, is [PROPOSED]).
- **Gotcha:** deleting the old trigger in the designer wiped every dynamic-content token (chip) that pointed at it: the `body/ID` chip in `Send_an_HTTP_request_to_SharePoint_3`'s Uri (became `items()`, so the first three runs after the swap failed with "SP.ListItemEntityCollection does not support HTTP PATCH") and the `Id` of the two attachment actions. Expressions typed as code survived. All three were re-entered and re-read in Code view; the flow was without a working Outcome for about 3 minutes (3 test items, no member items). Next time, re-read every Uri after a trigger swap.
- **Tests** (automations@, `gaptest-` data; the first pass of T1b/T2/T3 hit the gotcha above and was re-run after the fix):
  - T1 text only: message 18 (`gaptest-r2-1b`) and 21 (`gaptest-r2-4`) -> `Received · Flavors replies here in the portal`, case rows created, no file. Also message 17 (`gaptest-r2-1`, run before the trigger swap) -> same. PASS.
  - T2 one PNG (3-step upload, Outcome `Uploading`, attach, clear): message 22 (`gaptest-r2-5`) -> `Received · Flavors replies here in the portal`, file `gaptest-r2-5-gaptest-r2-5-gaptest.png` (70 bytes) in AvenueSupportFiles with FacilityId/CaseId/MemberId/MessageId set. Message 19 (`gaptest-r2-2`) same after re-trigger. PASS.
  - T3 `.txt`: message 23 (`gaptest-r2-6`, and 20 `gaptest-r2-3`) -> `Received · attachments not kept: send images or PDF, at most 5 files of 10 MB each`, no file. PASS.
  - Run history: the clean pass (messages 21, 22, 23) = exactly 3 runs, all Succeeded, none re-fired after the Outcome write.
  - Not tested: more than 5 files, a file over 10 MB, HEIC, a real member's own (non-service) upload, a staff reply echo to an item with attachments.
- **Cleanup**, recycled one id at a time (all 200): AvenueSupportMessages 17-23, AvenueSupportCases 11-17, AvenueSupportFiles 1, 2.
- Portal: `SUPPORT_ATTACHMENTS_ENABLED` may now be switched on (not done here). The member's own attachment stays on their item; the private copy is the library file.

## R3 built 30 Nov 2026 (check-in v2, event checklists, documents, facilities bridge, member reset)
Edited in the new designer as `automations@` (Browser 1). Only additions: today's live submissions behave as before (T1 and T7 below). Code view re-read after each save. A flow action can only be pasted through the expression editor; the first click on "Add" always shows "This expression has a problem", the second click accepts it (designer quirk, expression is fine). The designer rewrites `'"a":"Info"'` strings as `decodeUriComponent('%22a%22%3A%22Info%22')`; both forms are equivalent. `A` = `coalesce(triggerOutputs()?['body/Answers'],'[]')`.

### Check-in submission (85b9e552-7f0b-4a09-8779-a92b1f342888), saved
- Before copy (Code view texts): `flows/r3-before/Check-in-submission.json`.
- New list column `AvenueCheckIns.CriticalFail` and `AvenueEventChecklists.CriticalFail` (Boolean, default No), created by REST.
- `Create item` (AvenueCheckIns) `item/AllPassed` (bare, was `@{and(...)}`): `@if(or(contains(A,'"a":"Info"'),contains(A,'"a":"N/A"'),contains(A,'"s":"')),and(greater(length(A),2),not(contains(A,'"a":"No"'))),<old rule: and(equals(length(json(A)),length(outputs('Questions')?['body/value'])),equals(length(body('Yes_answers')),length(outputs('Questions')?['body/value'])))>)`. v2 answers (marked by an Info / N/A answer or an `s` key) pass when there is no "No"; the old plain answers keep today's rule. Decision 30 Nov: any "No" fails (the portal's meaning); a client question is logged.
- `item/CriticalFail` (new, bare): `@and(or(<v2 test as above>),greater(xpath(xml(json(concat('{"r":{"i":',A,'}}'))),'count(//i[a="No" and (c="1" or c="true")])'),0))`. Answers JSON becomes XML (`<i>` per entry) and counts a "No" with `c` 1 or true.
- New `Get items 2` (AvenueEventChecklists, `SubmissionId eq '@{triggerOutputs()?['body/SubmissionId']}'`) and `Get items 3` (AvenueEventCases, `RequestId eq '@{triggerOutputs()?['body/BookingId']}' and MemberId eq '@{triggerOutputs()?['body/Author/Email']}' and (Status eq 'Approved' or Status eq 'Invoiced')`), both after `Yes answers`. Deviation from the brief: the event is verified against the flow-written `AvenueEventCases` row (owner and status), not the member-editable Outcome of the request item.
- New `Condition 1` after `Condition`: `@if(and(startsWith(coalesce(triggerOutputs()?['body/Kind/Value'],''),'Event'),equals(length(outputs('Get_items_3')?['body/value']),1),equals(length(outputs('Get_items_2')?['body/value']),0),not(empty(triggerOutputs()?['body/SubmissionId']))),'yes','no')` equals `yes`. True: `Create item 1` into AvenueEventChecklists: Title `@{Kind} checklist`, FacilityId, SubmissionId, CaseId = `@triggerOutputs()?['body/BookingId']`, MemberId = author, `Phase/Value` = `@if(equals(Kind,'EventArrival'),'Arrival','Departure')`, Answers, AllPassed = `@and(greater(length(A),2),not(contains(A,'"a":"No"')))`, SubmittedAt `@utcNow()`, PersonName, CriticalFail (xpath as above).
- `Update item` now runs after `Condition 1`; `item/Outcome` (bare): `@if(startsWith(Kind,'Event'),if(or(not(equals(length(outputs('Get_items_3')?['body/value']),1)),empty(SubmissionId)),'Not recorded: this is not one of your approved events',if(equals(length(outputs('Get_items_2')?['body/value']),0),'Recorded','Already recorded')),<old text unchanged>)`.
- Tests (automations@, gaptest rows): see the R3 results below.

### Document submission (10d022e9-c5d6-4c5e-b36b-88c476b3b8b9), saved
- No change needed for the new DocType values (the SharePoint choices exist; the flow copies any extension; 2099-12-31 expiry passes the "after issue" rule).
- Added at the end of the valid branch (after `Update item`): `Condition 1` `@triggerOutputs()?['body/DocType/Value']` equals `HACCP questionnaire`. True: `Get attachment content 1` (list AvenueDocumentSubmissions, Id `@{triggerOutputs()?['body/ID']}`, File identifier `@{first(outputs('Get_attachments')?['body'])?['Id']}`), then `Create item 1` into AvenueHaccpAnswers: Title, FacilityId, MemberId `@outputs('Member')`, SubmissionId, `MenuText` = `@base64ToString(base64(body('Get_attachment_content_1')))` (whole text), `Packaging` / `ShelfLife` / `Storage` = `@trim(first(split(last(split(<text>,'Packaging materials: ')),decodeUriComponent('%0A'))))` (labels `Shelf life of finished products: `, `Storage: `), SubmittedAt `@utcNow()`, `ReviewStatus/Value` Submitted. RawP1-3 are not parsed.
- The designer's "circular loop" save warning is expected (trigger is created-or-modified; the flow edits the item).

### Avenue - Host facilities (441b4b52-d850-4a86-85de-c6ec63df75a5), new, read only
HTTP request trigger (anyone with the URL, like the other host bridge flows; the URL signature is the secret, there is NO separate shared-key check in the existing bridge flows) -> `Send an HTTP request to SharePoint` GET on `AvenueFacilities`, Uri `@concat('_api/web/lists/getbytitle(''AvenueFacilities'')',if(and(startsWith(S,'/items'),not(contains(toLower(S),'role')),not(contains(toLower(S),'delete')),not(contains(toLower(S),'recycle')),not(contains(S,'..'))),triggerBody()?['suffix'],'/items?$top=0'))` (S = `coalesce(triggerBody()?['suffix'],'')`), header accept nometadata; no method override and no body are passed, so it cannot write. `Response` 200 `@json(concat('{"status":',string(outputs('Send_an_HTTP_request_to_SharePoint')?['statusCode']),',"body":',if(empty(body(...)),'null',string(body(...))),'}'))`. Not invoked end to end (the URL was not read); the SharePoint call it makes was run by REST and returns PaymentsRequired / StripeBillingOn.

### Avenue - Member reset (testing) (5a41791c-eb47-44b0-8029-a1f7fce5436e), new
List `AvenueResetRequests` (staff only, Automations Full Control, Staff and Owner Contribute): Title (not required), `MemberId` (text), `Status` (text, default Requested), `Outcome` (multi-line text), `FacilityId` (text). Trigger: item created. Actions: `Get items` (AvenueFacilities), `Send an HTTP request to SharePoint` (author's site user with groups), `... 1` (target member's site user with groups), `Compose` (refusal text, empty when allowed: TestToolsOn not true / author not in a group containing Staff or Owner / no `@` in MemberId / target in such a group), `Initialize variable Report`, `Condition` (`if(empty(outputs('Compose')),'ok','no')` = ok). True: `Apply to each` over 29 `List|Field` strings (the OWN and INTAKE lists of `schema/memberreset.browser.js` plus AvenueEventChecklists, AvenueHaccpAnswers, AvenueStaffChecklistRuns (OperatorMemberId), AvenueStaffChecklistAnswers (AnsweredBy)): GET `.../items?$select=Id&$top=500&$filter=<Field> eq '<member>'` (intake lists: `AuthorId eq <site user id of the member>`), inner `Apply to each 1` POST `.../items(<id>)/recycle()` one id at a time, `Append to string variable Report`; then `Update item` Status `Done`, Outcome `Done. Recycled (site recycle bin, restorable), one id at a time: <list=count; ...>`. False: `Update item 1` Status `Refused`, Outcome = the refusal. No mail, no Entra, no site user, no Stripe.

### Member reset fix, 30 Nov 2026 (5a41791c-eb47-44b0-8029-a1f7fce5436e), saved
Cause: SharePoint `siteusers?$filter=Email eq '<x>'` is case-sensitive. The flow lowercased the address, but the site user `TDDAdmin@poweredbyavenue.com` has a mixed-case Email, so the lookup returned `[]` (reproduced by REST: lower-case returns none, `TDDAdmin@...` returns Id 12). With no id, the intake lists were searched with `AuthorId eq 0`, found nothing and the flow still wrote "Done". The same bug weakened the guard: a lower-cased typed staff address would not have been recognised as staff. (The id-4 run history was not opened; the cause was reproduced from the stored expressions and REST.)
Changes, both lookups (`Send an HTTP request to SharePoint` = author, `... 1` = target), bare in Uri: `@concat('_api/web/siteusers?$filter=',encodeUriComponent(concat('LoginName eq ''i:0#.f|membership|',replace(toLower(X),'''',''''''),''' or Email eq ''',replace(X,'''',''''''),'''')),'&$expand=Groups&$select=Id,Groups/Title')` with X = `triggerOutputs()?['body/Author/Email']` or `trim(coalesce(triggerOutputs()?['body/MemberId'],''))`. The `#` and `|` must be URL-encoded, hence `encodeUriComponent`.
True branch `Update item`: `item/Status` = `@if(empty(body('Send_an_HTTP_request_to_SharePoint_1')?['value']),'Incomplete','Done')`; `item/Outcome` = `@concat(if(empty(body('Send_an_HTTP_request_to_SharePoint_1')?['value']),'WARNING: intake lists skipped, no site user found for this member, so rows the member authored were NOT removed. ',concat('Intake lists searched by site user id ',string(first(body('Send_an_HTTP_request_to_SharePoint_1')?['value'])?['Id']),'. ')),'Recycled (site recycle bin, restorable), one id at a time: ',if(empty(variables('Report')),'no rows found.',variables('Report')))`. The `Report` already lists counts for the intake lists.
Tests: owner address typed `AUTOMATIONS@PoweredByAvenue.com` -> Refused "this is a staff or owner account" (case fix works on the guard); gaptest member with no site user -> Status Incomplete with the WARNING text. Not tested: a real intake recycle (no safe non-member site user with authored rows exists: site users are automations@ (owner), developer@, admin@, TDDAdmin; read-only REST with the new filter resolved TDDAdmin to Id 12). Known gap: if a GET inside the loop fails the run fails and the request stays `Requested` (no Outcome).

## R4 built 30 Nov 2026 (evening)
Edited and built in the new designer as `automations@` (Browser 2). Code view re-read after every save; run history checked. Before copies (Code view text, no URL in these flows): `flows/r4-before/`. Abbreviations below: `T(x)` = `triggerOutputs()?['body/x']`; `M` = `toLower(trim(coalesce(T(MemberId), '')))`; `Q(x)` = `replace(x, '''', '''''')`; `B(n)` = `body('Send_an_HTTP_request_to_SharePoint_n')?['value']` (`B(0)` = the unnumbered first action); every "HTTP" is "Send an HTTP request to SharePoint" on the Avenue site with header `accept: application/json;odata=nometadata` (POSTs also `content-type: application/json;odata=nometadata`, `IF-MATCH: *`).

**Site-user lookup (used in the card and all three mirrors), case-insensitive:** `concat('_api/web/siteuserinfolist/items?$select=Id&$top=1&$filter=', encodeUriComponent(concat('EMail eq ''', Q(M), ''' or Name eq ''i:0#.f|membership|', Q(M), '''')))`. The User Information List is a list, so `eq` on it ignores case (the `siteusers` endpoint does not). REST check: lower-case `tddadmin@...` returns Id 12; `gaptest-card@example.com` returns none.

**Grant (mirrors):** no "Grant access" connector (it shares by e-mail and could invite an unknown address). Instead `Apply to each` over the site-user result (0 or 1 rows): `items(<id>)/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=true)` then `items(<id>)/roleassignments/addroleassignment(principalid=<site user Id>,roledefid=1073741826)` (Read). Both calls are idempotent (checked by REST twice on a gaptest row). No site user = no grant, the row is still written, the run succeeds.

**Upsert (mirrors):** one HTTP POST. Uri `concat(<list>/items, if(empty(B(3)), '', concat('(', string(first(B(3))?['Id']), ')')))`; header `X-HTTP-Method` = `@{if(empty(B(3)), 'POST', 'MERGE')}` (`X-HTTP-Method: POST` creates normally, checked by REST); body = a bare `addProperty(...)` chain on `json('{}')`, so numbers, dates and booleans stay typed. Row id for the grant: `string(if(empty(B(3)), body('..._5')?['Id'], first(B(3))?['Id']))`. Trigger concurrency 1 on every mirror.

### A. Avenue - Membership card (26b5a5bf-7b3d-4903-8225-d1063fbb8f4f), saved
- Cause (run 30 Nov 21:42 IST, Failed at `Create_item`): `OpenApiOperationParameterTypeConversionFailed ... Input parameter 'item/CollectionDay' is required to be of type 'Number/double'. The runtime value '""'`. `@{...}` turned an empty CollectionDay into "".
- `Update_item` and `Create_item`: `item/CollectionDay` = `@if(empty(string(coalesce(T(CollectionDay), ''))), null, T(CollectionDay))` (bare). **Correction 1 Dec 00:09 IST:** the first version `@if(empty(T(CollectionDay)), null, ...)` failed whenever CollectionDay had a value: `empty` does not accept a number (run 08584055432797416740291463481cU14, 1 Dec 00:03 IST, `Create_item`: "The template language function 'empty' expects its parameter to be an object, an array or a string. The provided value is of type 'Float'"), so the real paid join (members row 18, TDDAdmin, CollectionDay 5) got no card. My earlier tests only used rows without a CollectionDay. After the fix, a same-value re-save of row 18 ran Succeeded (00:09 IST) and wrote AvenueMyMembership 16 (CollectionDay 5, Status Onboarding) with Read for site user 12 (TDDAdmin) only, besides the list's staff/owner groups; `item/Title` (required on the mirror) = `@if(empty(T(BusinessName)), T(MemberId), T(BusinessName))` (an empty BusinessName would have failed the same way). Other fields are text; nothing else numeric, date or boolean in this flow.
- New `Send_an_HTTP_request_to_SharePoint` (site-user lookup above) after `Get_items`. The two Grant actions now sit inside `Condition_3` (after Update) and `Condition_3_1` (after Create): `@greater(length(body('Send_an_HTTP_request_to_SharePoint')?['value']), 0)` = true. Grants are unchanged (`Grant_access_to_an_item_or_a_folder_2` id = Get_items ID; `..._3` id = `@outputs('Create_item')?['body/ID']`; recipients MemberId, Read, sendEmail false). Difference from before: an address with no site user is no longer shared (before, the connector would have attempted a share/invitation to it); every existing member has a site user, so their behaviour is unchanged.
- Test: members row 17 `gaptest-card@example.com`, no CollectionDay, no BusinessName -> mirror row 15 created (Title = MemberId, CollectionDay null, not shared: HasUniqueRoleAssignments false), run Succeeded; BusinessName set -> same row updated (no duplicate); Status Inactive -> mirror row deleted by the flow. Runs 23:06, 23:07, 23:28 IST Succeeded.

### C. Hours ledger writers lower-case MemberId (new rows only)
- `Avenue - Hours ledger` (f867cee5...): `Create_item` and `Create_item_1` `item/MemberId` = `@toLower(T(MemberId))` (was `@{T(MemberId)}`). Period was already `convertFromUtc(StartUtc, 'Eastern Standard Time', 'yyyy-MM')` (facility month), so Q-E3 needs no flow change.
- `Avenue - Extension decision` (6d9890b4...): its ledger `Create_item` `item/MemberId` = `@toLower(T(MemberId))`. Saved with the existing "circular loop" warning.
- Other writers: the staff app Adjustment (`MemberId: uAdjMember.Selected.Id`, the members list value) and the host bridge (ledger is read-only there). Existing rows not rewritten. `eq` filters on list items ignore case, so the server and the R5 mirror already sum mixed-case rows.
- Test: booking 116 `gaptest-r6-1` with MemberId `Automations@PoweredByAvenue.com` approved -> ledger 92 `automations@poweredbyavenue.com` +2; cancelled -> ledger 93 -2, same lower-case id.

### R5. Avenue - My hours mirror (bbda0b74-032c-445c-b52d-964a9290f7ff), new, On
Trigger: created or modified in `AvenueHoursLedger`, concurrency 1, condition `@and(not(empty(T(MemberId))), not(empty(T(Period))))`. PD = `coalesce(T(Period), '')` (the ledger Period, already the facility month).
- `..._SharePoint` (month rows): `concat('_api/web/lists/getbytitle(''AvenueHoursLedger'')/items?$select=Hours&$top=5000&$filter=', encodeUriComponent(concat('MemberId eq ''', Q(M), ''' and Period eq ''', Q(PD), '''')))` (case-insensitive match).
- `_1` member: `AvenueMembers ?$select=PlanId,Status&$top=1&$filter=MemberId eq '<M>'`; `_2` plan: `AvenuePlans ?$select=MonthlyHours&$top=1&$filter=PlanId eq '<first(B(1)).PlanId>'`; `_3` existing: `AvenueMyHours ?$select=Id&$top=1&$filter=HoursKey eq '<M>|<PD>'`; `_4` site user.
- `_5` upsert body: Title and HoursKey `concat(M, '|', PD)`, FacilityId `coalesce(T(FacilityId), 'flavors-hyattsville')`, MemberId M, Period PD, UsedHours `float(xpath(xml(json(concat('{"r":{"i":', string(B(0)), '}}'))), 'sum(/r/i/Hours)'))`, AllowanceHours `float(coalesce(first(B(2))?['MonthlyHours'], 0))`, ExtraHours `max(0, sub(Used, Allowance))`.
- Test: ledger 89 (`gaptest-card@example.com`, 2 h) + 90 (`GapTest-Card@Example.com`, 1.5 h) -> one row `gaptest-card@example.com|2026-11` UsedHours 3.5, Allowance 10, not shared (no site user); ledger 91 (`Automations@...`, 0.5 h) -> `automations@poweredbyavenue.com|2026-11` 12.5 (with the real row 72), shared to site user 6. Booking test above -> `...|2027-01` 2 then 0. All runs Succeeded.

### R6. Avenue - My bookings mirror (00f4e6e9-4a1c-4768-9c22-07ec76618052), new, On
Trigger: created or modified in `AvenueBookings`, concurrency 1, condition `@and(not(empty(T(BookedBy))), not(empty(T(MemberId))))` (staff-made bookings only, as specified).
- `_3` existing: `AvenueMyBookings ?$select=Id&$top=1&$filter=BookingId eq '<Q(T(BookingId))>'`; `_4` site user; `_5` upsert body: Title/BookingId T(BookingId), FacilityId, MemberId M, Space `T(Space/Value)`, EquipmentIds `coalesce(T(EquipmentIds), '')`, StartUtc, EndUtc (bare), Status `T(Status/Value)`; grant loop.
- EndUtc is the booking's `EndUtc` (deviation from the spec's coalesce with ExtensionTo/ActualEndUtc: ExtensionTo is also written for pending and declined extensions; an approved extension already moves EndUtc).
- Cancelled bookings stay (Status `Cancelled`). Test booking 116: Pending -> Approved -> Cancelled, one mirror row (15) each time, shared to the site user. 5 runs Succeeded.

### R4. Avenue - My documents mirror (23c4f7e4-f37f-4f00-8a7b-1c832dbec27a), new, On
Trigger: created or modified in `AvenueMemberDocuments`, concurrency 1, condition `@not(empty(T(MemberId)))`. Remove = `R` = `or(not(empty(T(SupersededBy))), equals(first(B(1))?['Status'], 'Inactive'))`.
- `_1` member (as R5), `_2` file: `AvenueDocumentFiles ?$select=FileRef&$top=1&$filter=SourceSubmissionId eq '<Q(T(SourceSubmissionId))>'`, `_3` existing: `AvenueMyDocuments ?$select=Id&$top=1&$filter=DocKey eq 'doc-<T(ID)>'`, `_4` site user.
- `_5` one POST: Uri `if(R, if(empty(B(3)), '_api/contextinfo', <list>/items(<id>)/recycle()), <upsert Uri>)` (contextinfo = a harmless no-op POST when there is nothing to remove); `X-HTTP-Method` `@{if(or(R, empty(B(3))), 'POST', 'MERGE')}`; body `if(R, json('{}'), <fields>)`. Fields: Title and DocType `T(DocType/Value)`, FacilityId, DocKey `concat('doc-', string(T(ID)))`, MemberId M, IssueDate T(IssueDate), ExpiryDate `coalesce(T(ExpiryDate), '2099-12-31T12:00:00Z')`, Status `if(and(not(equals(T(Verified), true)), not(empty(T(RejectedAt)))), 'Rejected', coalesce(T(DocStatus/Value), ''))`, Verified `equals(T(Verified), true)` (bare boolean), FileUrl `if(empty(B(2)), '', concat('https://bstreethq.sharepoint.com', first(B(2))?['FileRef']))` (opens for staff only, as in the spec).
- Grant loop input: `if(R, json('[]'), B(4))`. (First version used `createArray()`, which is invalid with no arguments: runs 23:28 and 23:30 IST failed at `Apply_to_each` after the remove had already happened; fixed and re-run, both remove paths Succeeded.)
- `AvenueMemberDocuments` has `Verified`, `VerifiedBy`, `VerifiedAt`, `RejectedBy`, `RejectedAt`, `RejectedReason` (read by REST). The mirror carries `Verified` and a `Status` of `Rejected` when rejected and not verified; no new column was needed (the portal reads only Id, FacilityId, DocType, IssueDate, ExpiryDate, Status, Verified, FileUrl, MemberId).
- Dates: the trigger gives date-only values; SharePoint stores them as site-midnight (`2026-11-01T04:00:00Z`), same calendar date.
- Test: doc 27 (`Automations@...`, Liability insurance) -> mirror row 7 Verified false, Status Current, shared; Verified true -> same row Verified true; SupersededBy set -> mirror row recycled. Doc 28 for an Inactive member -> no mirror row.

### D. Ask to cancel (read only, no change)
Request 122 (`CancelBookingId` req-mx3h8hup-..., Message "g") reached `Avenue - Booking cancellation request` (run 30 Nov 21:54 IST, Succeeded): it found booking 114 (`Pending`, start 1 Dec 16:00Z, inside 24 h) and took the "inside 24 h" branch, setting `AvenueBookings.CancelRequestedAt`. It was not dropped. The staff app shows cancel requests only for `Status = "Approved"` bookings (dashboard tile and the Approvals list chip), so a cancel request on a Pending booking is invisible to staff.

### E. Host requests (bf679399-940b-4639-a598-bf9fc5d77b34), read only, no change
Trigger `GetOnNewItems` on `AvenueHostRequests`, `recurrence: {frequency: Minute, interval: 1}`, no trigger condition, no concurrency. The new designer shows no polling field for SharePoint triggers, and 1 minute is already the shortest interval the plan allows for polling triggers; it cannot be set to 15-30 s. A 42 s answer is consistent with the polling wait (0-60 s) plus the HTTP call.

**To change (24 Dec 2026, [ENGINEERING], NOT made live):** the body sent to the server is put together as text and `RequestId` goes in unescaped, while a member writes that column. A crafted id could add its own `isStaff` to the JSON. Send `J(RequestId)` (`J(x)` as in R5 below) instead of the quoted column. The server now refuses unknown fields and ids outside `[A-Za-z0-9_.:-]`, which stops most of it; a repeated `isStaff` key can only be stopped here. Needs the developer's word, then one `gaptest-` item to prove it.

## R5 built 1 Dec 2026 (switches)
Contract: `docs/SWITCHES_CONTRACT.md`. Built as `automations@` (Browser 2) in the CLASSIC designer by pasting action JSON into "My clipboard" (Ctrl+V on the My clipboard tab of "Choose an operation"), then deleting the old action; stored definitions re-read from the new designer's loaded definition after every save. Before copies: `flows/r5-before/` (no trigger URL or signature in any of them; the host-request copy has the HTTP action's `uri`/`headers` replaced by `[withheld]` before it left the browser).
Designer quirks found (cost time): (1) a pasted `''` (empty string literal) inside a text field is silently dropped by the classic designer (`coalesce(x, '')` became `coalesce(x, )`, flow checker "invalid expression"); pasted expressions therefore use `trim(' ')` for an empty string. `''` typed in the Expression box is kept. (2) A pasted `emailMessage/ReplyTo` becomes a literal person chip ("Enter a valid email"); Reply To was added through Add dynamic content > Expression. (3) Opening a flow in the classic designer that was last saved by the new designer shows "Saving..." once (the designer re-saves the same definition; the before/after diffs show only `runAfter: {}` and `metadata` added to untouched actions).

Abbreviations: `F(a)` = `first(outputs('a')?['body/value'])`. `Get_facility_switches` = SharePoint Get items on `AvenueFacilities` (table 1536a4e8-98c4-4959-80bf-da7abc30d958), `$filter` `FacilityId eq 'flavors-hyattsville'`, `$top` 1.
Member e-mail gate (every flow below): a Condition `Member_emails_on` around the send action ONLY: `@equals(coalesce(F(<facility read>)?['MemberEmailsOn'], true), true)` = true (missing/blank = ON). Reply To on every member mail: `@coalesce(F(<facility read>)?['ReplyToEmail'], '')` (empty = no Reply-To; a send with an empty Reply To succeeded, run evidence below). The facility name in a body/subject where the mail said "Flavors Culinary Hub": `@{coalesce(F(<facility read>)?['FromName'], 'Flavors Culinary Hub')}`; text that said only "Flavors" is unchanged.

### Booking reminders 3-2-1 h (e5bb9dc5-48c5-4545-8415-459f1505e3da), saved
- New first action `Get_facility_switches`; `Get_items` runs after it. In `Condition` (true): `Update_item` (RemindersSent, unchanged, still FIRST) then `Member_emails_on` { `Send_an_email_(V2)` }. Body: "Your booking at <FromName> starts at ...". "Already reminded" = `RemindersSent` ('3' / '3,2' / '3,2,1'), written before the gate, so with the switch OFF the levels are still marked and switching ON later sends only the reminder due at that time.

### Booking decision e-mail to member (95d91bb5-b7cf-404a-aed4-9b02d4ae2c3a), saved
- `Update_item` (DecisionNotified = Status, unchanged, FIRST) -> new `Get_facility_switches` -> `Member_emails_on` { `Send_an_email_(V2)` }. Trigger condition unchanged. Body's empty note branch now `if(empty(OverlapNote), trim(' '), concat('Note from Flavors: ', OverlapNote))` (same text). "Already notified" = `DecisionNotified` equal to the status; the trigger condition stops any later run for that status.

### Missed entry checklist (cce1b903-e986-4fe0-bd02-161ec825af35), saved
- Facility read = the existing `Get_items` (top 1, same filter); no new read. In `Condition` (true): `Update_item` (MissedCheckInAt = utcNow(), FIRST) then `Member_emails_on` { send }. "Already nudged" = `MissedCheckInAt` not null (also in the Get items 1 filter).

### Overdue exit checklist (1fca2bb8-2dc0-42c4-ab01-aee0c375d486), saved
- Facility read = existing `Get_items`. In `Condition` (true): `Update_item` (ExitFlaggedAt, FIRST) -> `Member_emails_on` { member send } -> `Condition_1` (StaffAlertEmail not empty -> staff send, unchanged; `runAfter` moved from the member send to `Member_emails_on`, Succeeded; a false gate still counts as Succeeded so the staff branch is unaffected). "Already flagged" = `ExitFlaggedAt` not null (in the filter).

### Notice e-mail (sign in to view) (d89ad065-dc16-4bc4-8135-b9f98f680b52), saved
- New `Get_facility_switches` after `Select`; `Condition` (members > 0) runs after it; inside: `Member_emails_on` { send }. Subject "New notice from <FromName>". "Already notified" = `NotifiedAt` on the notice, written by `Update_item` before any of this (unchanged), and `Already_notified` terminates a second run.

### NEW Avenue - Document renewal reminder (25a4d818-fb6b-4bf0-9221-3b177c128128), On
- Made by Save As of the reminders flow. Trigger Recurrence Day/1, startTime 2026-12-01T14:00:00Z (09:00 Eastern), trigger concurrency 1.
- `Get_facility_switches` -> `Renewal_reminders_on` (Condition): `@and(equals(coalesce(F?['RenewalRemindersOn'], false), true), equals(coalesce(F?['MemberEmailsOn'], true), true))` = true. With RenewalRemindersOn No (default) the run ends here: nothing is read, marked or sent.
- True: `Get_documents` (AvenueMemberDocuments, top 5000): `RenewalReminderAt eq null and SupersededBy eq null and ExpiryDate lt '@{addDays(utcNow(), 30, 'yyyy-MM-dd')}T00:00:00Z'` (the portal's "Expiring" = expiry before today + 30 days, `home.ts dateState`; expired rows match too). `Apply_to_each` (concurrency 1) -> `Has_address` (`@contains(coalesce(MemberId, 'x'), '@')`) -> `Update_item` RenewalReminderAt = `@utcNow()` (Title passed through) FIRST -> `Send_an_email_(V2)` To MemberId, Subject "A document needs renewing at <FromName>", body "Your <DocType> document on file with <FromName> has expired or expires within 30 days. Sign in to Avenue and open Documents to send the renewal: https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal.aspx" (no deep link to Documents exists in the portal), Reply To as above. No other document data.
- Side effect: marking a row fires "My documents mirror" (upsert of the same values).
- Eligible on 1 Dec (19:30Z): AvenueMemberDocuments 9 (another member, expired 3 Nov) and 10 (automations@, expired 30 Nov). The first daily run after the switch is turned ON will e-mail both once.

### Document renewal reminder 30/15/10 days (25a4d818-fb6b-4bf0-9221-3b177c128128), saved and ON 2 Dec 2026
Developer approved 2 Dec ("Yes, switch on"); timing from the client sheet (compliance warnings at 30, 15 and 10 days). Edited in the designer as automations@; stored form re-read from Code view after save. Before-copy: `flows/r6-before/Document-renewal-reminder.json`.
- Trigger, `Get_facility_switches`, `Renewal_reminders_on` gate: unchanged.
- `Get_documents` `$filter`: `SupersededBy eq null and ExpiryDate lt '@{addDays(utcNow(), 32, 'yyyy-MM-dd')}T00:00:00Z'` (no longer filters on `RenewalReminderAt`; the loop decides). A superseded (renewed) document is never read.
- In `Apply_to_each` (concurrency 1), new first action `Days_left` (Compose): `@div(sub(ticks(formatDateTime(items('Apply_to_each')?['ExpiryDate'], 'yyyy-MM-dd')), ticks(convertFromUtc(utcNow(), 'Eastern Standard Time', 'yyyy-MM-dd'))), 864000000000)`. The SharePoint connector returns the date column in site time without a zone (`2026-11-03T00:00:00.0000000`), so its date part is already the facility date; `convertFromUtc` on it fails (first test run).
- `Stage_due` (Compose, after Days_left): `@if(less(outputs('Days_left'), 0), if(equals(items('Apply_to_each')?['RenewalReminderAt'], null), -1, 0), if(lessOrEquals(outputs('Days_left'), 10), if(equals(coalesce(items('Apply_to_each')?['RenewalReminderStage'], 0), 10), 0, 10), if(lessOrEquals(outputs('Days_left'), 15), if(or(equals(coalesce(items('Apply_to_each')?['RenewalReminderStage'], 0), 15), equals(coalesce(items('Apply_to_each')?['RenewalReminderStage'], 0), 10)), 0, 15), if(lessOrEquals(outputs('Days_left'), 30), if(equals(coalesce(items('Apply_to_each')?['RenewalReminderStage'], 0), 0), 30, 0), 0))))`. 0 = nothing due; 30/15/10 = that stage; -1 = the one expired notice (expired and never reminded, as before). Only the most urgent due stage is sent (first seen at 12 days = 15 only). Once any reminder has set `RenewalReminderAt`, an expired document gets nothing more (unchanged behaviour).
- `Has_address` (after Stage_due) now also carries the seed/test guard and the due check: `@and(contains(coalesce(items('Apply_to_each')?['MemberId'], 'x'), '@'), not(endsWith(toLower(coalesce(items('Apply_to_each')?['MemberId'], 'x')), '@example.invalid')), not(startsWith(toLower(coalesce(items('Apply_to_each')?['Title'], '')), 'demo-')), not(startsWith(toLower(coalesce(items('Apply_to_each')?['Title'], '')), 'gaptest-')), not(equals(outputs('Stage_due'), 0)))` = true. Seed (`demo-`, `@example.invalid`) and `gaptest-` rows are skipped and nothing is marked on them (coordinator instruction 2 Dec, after the preview found seed row 9).
- True: `Update_item` FIRST: `RenewalReminderAt` = `@utcNow()`, new `RenewalReminderStage` = `@outputs('Stage_due')` (Title passed through) -> `Send_an_email_(V2)` (unchanged To, Subject, Reply To). Body: "Your <DocType> document on file with <FromName> `@{if(less(outputs('Days_left'), 0), 'has expired', if(equals(outputs('Days_left'), 0), 'expires today', if(equals(outputs('Days_left'), 1), 'expires in 1 day', concat('expires in ', string(outputs('Days_left')), ' days'))))}`. Sign in to Avenue and open Documents to send the renewal: <portal link>".
- Mark-first means a failed send is not retried (same rule as every reminder flow).
- Designer notes: editing an existing expression token with Update did not stick for 3 fields (old value kept); removing the token and adding a new one did. The designer flagged `-1` and `''` as "has a problem" but the save accepted them.
- First-run preview 2 Dec 14:40Z (automations@ REST): docs 7, 8 (`demo-`, dem…@example.invalid, Permit, expiry 1 Jun 2027) not due; 9 (`demo-doc-green`, dem…@example.invalid, Permit, -29 days) would have matched before the guard, skipped by it; 10 (aut…@poweredbyavenue.com, Licence, -2 days) expired notice (-1). Only internal recipient.
- Tests (automations@, manual runs, switch ON): run 08584053836809275155742199338CU15 (14:53Z) **Failed** at Days_left (convertFromUtc on the connector's date), nothing marked or sent; fixed. Run 08584053835515057359116201712CU20 (14:55:35Z) Succeeded: 2 items; doc 10 Update_item + Send Succeeded (RenewalReminderAt 14:55:35Z, stage -1); doc 9 not marked. Run 08584053834439228975232479738CU20 (~14:57Z) Succeeded: doc 10 Update_item and Send **Skipped**; rows unchanged. The 30/15/10 branches were not exercised (no non-seed document 0 to 30 days from expiry; gaptest rows are skipped by the guard).

### Avenue - Host requests (bf679399-940b-4639-a598-bf9fc5d77b34), saved (HTTP action untouched, not read)
- The flow forwards every Kind to the server with `isStaff` (author in a group containing "Avenue Flavors Staff", "Avenue Flavors Owner" or "Avenue Owners"); the staff-only check is the server's. `ConnectStatus` needed only the new `Kind` choice (added). Answer mapping (unchanged): `Outcome` = `body('HTTP')?['outcome']` (max 250, quotes escaped), `Link` = `body('HTTP')?['link']` (lower-case keys).
- Added after `Send_an_HTTP_request_to_SharePoint_1`: `Get_facility_switches` -> `Stripe_status_answer` (Condition): `@and(or(equals(Kind,'ConnectStatus'), equals(Kind,'AccountLink')), contains(string(body('HTTP')), '"Stripe'), not(equals(F?['ID'], null)))`; true: `Write_Stripe_status` = SharePoint HTTP POST MERGE on `AvenueFacilities/items(<F ID>)`, body `json(concat('{', seg(StripeAccountId), seg(StripeDetailsSubmitted), seg(StripeChargesEnabled), seg(StripePayoutsEnabled), seg(StripeStatusNote), '"StripeStatusAt":', J(if(server value is a string containing '-', that value, utcNow())), '}'))` where `seg(k)` = `if(equals(body('HTTP')?['k'], null), trim(' '), concat('"k":', J(body('HTTP')?['k']), ','))` and `J(x)` = `substring(string(createArray(x)), 1, sub(length(string(createArray(x))), 2))` (JSON encoding: strings quoted and escaped, booleans bare). Missing fields are not sent, so the column keeps its value.
- `Join_refused_alert` (after Stripe_status_answer, Succeeded): `@and(startsWith(coalesce(body('HTTP')?['outcome'], 'x'), 'Refused: online payments are not set up yet'), not(empty(coalesce(F?['StaffAlertEmail'], trim(' ')))))`; true: one e-mail To StaffAlertEmail, "Online payments are not set up yet" / "A member tried to join but online payments are not set up yet. Open Settings > Payments in the staff console." (no member details).

### Membership card (26b5a5bf-7b3d-4903-8225-d1063fbb8f4f), saved
- `Update_item` and `Create_item` (AvenueMyMembership): new `item/PayMethod` = `@coalesce(triggerOutputs()?['body/PayMethod/Value'], '')` (members choice -> mirror text; empty stays empty). 22 Dec 2026: both actions also set `item/PaymentStatus` = `@coalesce(triggerOutputs()?['body/PaymentStatus/Value'], '')`; tested live: member 23 set PastDue, the mirror (item 19) showed it after 34 s, both restored to Current.

### R5 tests (automations@, gaptest-r5 rows, MemberEmailsOn ON then OFF 06:49:00-06:50:46Z 1 Dec, then back to Yes)
Status per action read from each run's run view.
| Flow | ON run (switch Yes) | OFF run (switch No) |
|---|---|---|
| Decision e-mail | 3 runs 30 Nov 19:25Z (bookings 117-119 created Approved), e.g. 08584055401621214470151115721CU10: Update_item, Get_facility_switches, gate Succeeded, Send Succeeded | 3 runs 06:49Z (123-125), e.g. 08584054991136485006814038362CU27: Update_item Succeeded (DecisionNotified = Approved), gate Succeeded, Send **Skipped** |
| Reminders 3-2-1 h | 08584055401540495511459325616CU12 (19:25:31Z, 1 item = 117): Update_item (RemindersSent '3'), gate true, Send Succeeded with an empty Reply To | 08584054991107931411520016398CU24 (06:49:34Z): Update_item Succeeded (123 RemindersSent '3'), gate false, Send **Skipped** |
| Missed entry | 08584055401095696512806797657CU29 (19:26Z, 1 item = 118): Update_item (MissedCheckInAt), gate, Send Succeeded | 08584054990822389489967115958CU29 (06:50Z, 1 item = 124): Update_item Succeeded (MissedCheckInAt 06:50:04Z), gate Succeeded, Send **Skipped** |
| Overdue exit | 08584055400464639964884621438CU28 (19:27Z, 119): Update_item (ExitFlaggedAt), gate, member Send Succeeded, Condition_1 Succeeded (staff mail not sent: StaffAlertEmail empty) | 08584054990534890945643768850CU27 (06:50Z, 3 items; item 3 = 125): Update_item Succeeded (ExitFlaggedAt 06:50:37Z), gate Succeeded, Send **Skipped**, Condition_1 Succeeded; items 1-2 Condition false (nothing done) |
| Notice | 08584055396553419076439478751CU28 (19:33:50Z, notice 15, facility `gaptest-fac`, one Active test member row 19 = automations@): Update_item (NotifiedAt), Condition true, gate true, Send Succeeded (To and BCC automations@) | notice 16 at 06:49Z: NotifiedAt written 06:49:34Z; send status: see the report |
All runs after each save Succeeded (scheduled runs of reminders, missed entry and overdue exit kept running every 15/5 min overnight with no failure).

### Test e-mail to the developer, 2 Dec 2026 (renewal reminder, 15-day stage)
Developer approved in session (recipient tech@dkd.co.in only). As automations@: one `AvenueMemberDocuments` row id 29 (Title `test-renewal-tech`, MemberId tech@dkd.co.in, DocType Licence, ExpiryDate 14 Dec 2026), manual run 08584053831704083730625224254CU20 (15:02Z) Succeeded; row 29 marked stage 15, row 10 unchanged (only row marked, so one send). Row 29 recycled (recycle bin) right after. The per-action Send status was not opened in the run view; arrival at tech@dkd.co.in is to be confirmed by the developer.

## Part 2 flows built 7 Dec 2026

Built through the Power Automate designer as `automations@poweredbyavenue.com` (Browser 2). Before-copies of the changed actions are in `flows/p2-before/`. Tests used `gaptest-p2-` ids, created as `automations@` over SharePoint REST; every test row was recycled by explicit id. No e-mail was sent by any test.

**F3 Avenue - Check-in submission (85b9e552-…): DONE, tested.**
- Trigger: `GetOnUpdatedItems` on AvenueCheckInSubmissions, 1-minute poll, concurrency 1, condition `@empty(triggerOutputs()?['body/Outcome'])`.
- New `Get_attachments` (Id `@triggerOutputs()?['body/ID']`). `Create_item` `item/PhotoCount` = `@length(outputs('Get_attachments')?['body'])`.
- `FacilityId` and `BookingId` on Create_item are now stored in the bare form `@first(outputs('Get_items')?['body/value'])?['FacilityId']` / `['BookingId']` (same value, harmless form change).
- "approved reservations" Outcome wording was already applied (7a).
- Tests T1-T4 passed (account: automations@). Run history Succeeded. Ledger row 112 and the AvenueMyHours mirror were cleaned/restored.
- UNKNOWN: trigger Code view was not re-read after the final save (run history is the evidence).

**F1 Avenue - Booking request to Pending booking (eef19366-…): PARTIAL.**
- Done: `item/ReservationType/Value` on Create_item (AvenueBookings), stored bare: `@if(contains(createArray('Cook Station', 'Private Event', 'Client Tasting', 'Annual Food Safety Inspection', 'Storage'), coalesce(triggerOutputs()?['body/ReservationType/Value'], '')), triggerOutputs()?['body/ReservationType/Value'], null)`. Verified in Code view; T1 and T3 passed (automations@).
- Done: Refusal literal "can reserve for another member" (7b).
- NOT done (7c): the Refusal literal "is booked for a private event" is still "booked". The designer's expression editor did not keep an edit near the end of that long expression after 4+ attempts. The flow was left in its last good saved state. [PROPOSED] apply it once by hand in the expression editor, or retype the whole Refusal expression.
- Test preconditions that were changed temporarily and restored: AvenueMembers row 19 (MERGEd to `flavors-hyattsville`, restored) and one AvenueComplianceOverrides row (recycled).

**F2 Avenue - Publish approved booking to calendar (e3331e76-…): DONE, tested.**
- `Create_item` (AvenueCalendar) new `item/ReservationType/Value`, stored bare: `@if(empty(coalesce(triggerOutputs()?['body/ReservationType/Value'], '')), null, triggerOutputs()?['body/ReservationType/Value'])`. Verified in Code view after save.
- T1 `gaptest-p2-f2-1` (Cook Station): calendar row 88 got ReservationType `Cook Station`. T2 `gaptest-p2-f2-2` (no type): calendar row 89 created, type empty. Both as automations@.
- Cleaned: AvenueBookings 150, 151; AvenueCalendar 88, 89; AvenueHoursLedger 114, 115. AvenueMyHours row 8 was unchanged by the tests (UsedHours 2.5).

**F4 Avenue - Document submission (10d022e9-…): DONE, tested.**
- `Create_item` (AvenueMemberDocuments) new `item/DocNumber`. The designer stored it as `@take(trim(coalesce(triggerOutputs()?['body/DocNumber'], '')), 255)` (bare, not `@{...}`; the result is text, so the value is the same).
- Flow checker shows the existing circular-trigger warning only (no errors); the trigger condition `@empty(Outcome)` guards it.
- T1 `gaptest-p2-doc-1` (Floor plan, DocNumber `GT-P2-123`): Outcome `Received. Flavors will verify it.`, row 30 DocNumber `GT-P2-123`. T2 `gaptest-p2-doc-2` (Menu, no number): row 31 DocNumber empty. Different DocTypes were used so no real row was superseded. Account: automations@.
- Cleaned: AvenueDocumentSubmissions 21, 22; AvenueMemberDocuments 30, 31. No file and no AvenueMyDocuments mirror row was created.

**F6 Support category: SKIPPED.** It is a data change (a `Reservation` row in AvenueSupportCategories) that the spec says must wait for the portal release. The `createArray(` check in flow aa9db7b4-… was not run, so "no hard-coded list" is UNKNOWN (spec says there is none).

**F7 wording items 1-6: already applied, no change made, nothing saved.** Verified in the designer (Subject and Body text of each Send an email action): 1 Booking reminders (subject and body say reservation), 2 Booking decision e-mail (subject "Your Flavors reservation is", body "reservation"), 3 Failed checklist alert (member subject "Checklist flagged for your Flavors reservation"), 4 Overlap note ("Another reservation overlaps yours"), 5 Missed entry checklist (body "…staff can see this reservation"), 6 New request alert ("New reservation request waiting for approval"). Not inspected: literals hidden inside expression chips (toLower/if/coalesce) and the Update item / Compose actions.

## F5 alert flows built 7 Dec 2026

Built as `automations@poweredbyavenue.com` (Browser 2). Package import failed ("Package has unsupported schema version <null>"), so both flows were built by designer copy/paste of scope actions (right-click a "+" connector, "Paste an action"; keyboard paste does not work; non-scope items need `isScopeNode:true`). Connections: SharePoint (existing), Office 365 "Avenue mail (automations)".

| Flow | Id | State |
|---|---|---|
| Avenue - Reservation alerts (N1) | 8157f810-efc5-4423-92e4-960675512b0c | On, saved, runs Succeeded |
| Avenue - Check-in reminders (N2) | 00a7cc63-906b-4856-9dd3-b84efbb218ed | On, saved, runs Succeeded |

- Trigger: Recurrence every 5 min, concurrency 1 run. `Test_only` Compose is the bare `@true` (left that way: going live is the developer's word only).
- `Alerts_on` (N1): `@and(equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['ReservationAlertsOn'], false), true), equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['MemberEmailsOn'], true), true))`. N2 uses the same expression (not re-compared character by character after save: UNKNOWN).
- N2 `Due_checkin`: `@and(equals(length(outputs('Entry_checkin')?['body/value']), 0), less(outputs('Reminded_count'), 6), or(empty(items('Each_current')?['CheckInRemindedAt']), lessOrEquals(ticks(items('Each_current')?['CheckInRemindedAt']), ticks(addMinutes(utcNow(), -9)))), <recipient guard>)`.
- Update item runs before Send email V2, so the marker is written first; a retry sends nothing. Markers: `RemindersSent` tokens `24h`/`end`/`exit`, `EndAlertSentAt`, `CheckInRemindedAt`, `CheckInReminderCount`.
- Designer note: the `Test only` Compose shows "contains a token that does not exist in the current workflow" in the designer; spurious, it saves and runs.

**Tests** (account: automations@, test window with `ReservationAlertsOn` Yes 06:18:43Z to 06:42:46Z, then No; `Test_only` @true; ids `gaptest-p2-n...`): markers set exactly once, second runs idempotent, Pending and automations@ negatives untouched, reminders stopped once a check-in existed (count stopped rising). E-mails went only to tech@dkd.co.in / automations@; receipt in the inbox was not independently checked by me beyond the run results (UNKNOWN).

**Cleanup** (recycled by explicit id): AvenueBookings 152-159, AvenueCalendar 90-96, AvenueHoursLedger 116-122, AvenueCheckIns 51, AvenueMyHours 11. Re-query: no gaptest-p2 rows in any of the five lists. `ReservationAlertsOn` read back false.

**Existing "ending soon" flow:** result of the pre-save search was not carried over after a context reset: UNKNOWN, re-check the flow list before go-live (§1.4). No other flow was turned off.

## Live edits 7 Dec 2026 (client 5 Dec mail), as automations@ (Browser 3)

- **P2-102, Reservation alerts (8157f810-...), action `Send_end` (Cleanup & Required Checkout): DONE, saved.** The four bullets now end with a full stop, as in the client's mail: `...work surfaces used.`, `...for the next member.`, `...next to Carolina Kitchen.`, `...through Avenue.` Code view re-read after save. Side effect: the designer's rich-text editor rewrote the HTML with `class="editor-paragraph"`, `class="editor-list-ul"`, `class="editor-listitem"` and `<strong class="editor-text-bold">` attributes (text and link unchanged). NOT test-sent: no gaptest booking was created, so the e-mail itself is untested (UNKNOWN); the flow shows "ready to go". Before-copy: `.private/flow-before-copies-2026-12-07/reservation-alerts-Send_end.txt`.
- **P2-176, F1 Refusal (eef19366-...): NOT done.** Replacing "booked" with "reserved" in the expression editor (double-click word, and again a full paste of the corrected expression, then Update, then Save) did not stick: Code view after reload still says "is booked for a private event". Third and fourth documented failure of this edit. The flow was saved with its old expression and is intact (runs Succeeded). Before-copy: `.private/flow-before-copies-2026-12-07/F1-booking-request-Refusal.txt` (corrected text for retyping: replace the one word). [PROPOSED] edit the Refusal through the Flow API or an exported package instead of the designer.
- **P2-003, F6 (aa9db7b4-...): no flow edit needed.** `Compose 1` already tests `greater(length(body('Topic')?['value']),0)` against AvenueSupportCategories (no hard-coded list). Added the `Reservation` row (Id 6: FacilityId flavors-hyattsville, SortOrder 10, Active Yes; same as `Booking`, Id 1). Test `gaptest-p2-sup-1`, Category Reservation: Outcome `Received · Flavors replies here in the portal`, case 30 Category Reservation. The run was delayed about 30 s (trigger concurrency) and I did not open the run history page after it finished (run status UNKNOWN beyond the Outcome). Cleanup: AvenueSupportMessages 37 and AvenueSupportCases 30 recycled by id, re-query empty.
- **P2-125 (wellness Answers): no change.** `AvenueCheckInSubmissions` has ReadSecurity 2 / WriteSecurity 2 (own items), unique permissions (Members Contribute), and `Answers` is a visible, editable multi-line column with data (item 49). SharePoint has no column-level permission, so a member can already read `Answers` on their own items. Not tested as a member (no member session in the selected browser). Wellness items are authored by the lead, so a team member does not see answers sent by the lead (own-items by design).

**Round 2 (7 Dec 2026, automations@):** P2-176 F1 Refusal ("booked" to "reserved") was retried twice in the classic designer (`?v3=false`: full paste, then a word-level edit); Update and Save ran and Code view after reload still says "is booked for a private event at this time". The flow is intact (last runs Succeeded, none newer). Before-copy: `.private/flow-before-copies-2026-12-07/F1-booking-request-Refusal.txt`; corrected expression is 1634 chars. Not retried further. Staff Studio: `checkins.pa.yaml` (Screen5) and `approved.pa.yaml` (Screen2) pasted into "Avenue Staff Console (Staging)" and saved, not published. App checker: Formulas 488 (all warnings, delegation), Data source 2 (unused sources AvenueTeamMembers_1, AvenueStorageRequests), Accessibility 3793 errors (focus not shown etc.), Performance 100; Runtime no entries. The earlier "staff paste not done" statements above are superseded.

**P2-176 DONE by helper flow (7 Dec 2026, automations@).** Helper instant flow `gaptest-helper F1 refusal wording` (id 8dc03ab3-5023-4975-8f5d-aa67804e586e, "Power Automate Management" connection `gaptest-helper flow management`, Entra integrated, one-click as automations@). Actions: `Get Flow` on F1 (eef19366-dddc-44fe-9492-abb6cf8471c9); `Def` = `string(body('Get_Flow')?['properties']?['definition'])`; `Hits` = `sub(length(split(outputs('Def'), 'is booked for a private event')), 1)`; Condition `outputs('Hits')` equals 1; Yes: `Update Flow` (display name from Get Flow, definition `json(replace(outputs('Def'), 'is booked for a private event', 'is reserved for a private event'))`, state Started, same flow); No: Terminate Failed with `Hits=n`. Run 1 (10:31 PM) failed at input validation (connectionReferences from Get Flow carries a read-only `displayName`), nothing written; the `connectionReferences` parameter was removed (the update leaves F1's connections as they are) and run 2 (10:33 PM, 7 s) succeeded. Replaced text: `Refused automatically: the facility is booked for a private event at this time.` became `...is reserved for a private event at this time.` Verified as automations@: F1 Code view (Refusal) reads "reserved"; F1 is On, Modified 10:34 PM, connection SharePoint automations@ unchanged; test request `gaptest-helper-f1-1` (AvenueBookingRequests 153, start 1 Dec, past) came back `Declined · Note: Refused automatically: the requested time is not valid.`, F1 run Succeeded (picked up about 70 s after creation); the declined AvenueBookings row 160 and request 153 were removed by id (recycle bin). Helper flow turned Off, not deleted (user to decide). Before-copy of the old text: `.private/flow-before-copies-2026-12-07/F1-booking-request-Refusal.txt`. This supersedes the "NOT done" lines for P2-176 above.

## Avenue - Staff message e-mail (NEW, [PROPOSED build spec], 8 Dec 2026)

Staff write a heading and a plain-text message in the staff console (Notices screen, "Send E-mail") and send it to all active members, one member business or one member, in the approved e-mail template (`flows/email-template`, mail 21). Approved by the developer 8 Dec 2026; **COM-02 says e-mail bodies stay content-free, so the client must OK free-text mail before this flow is switched on** (Q-EM1 in `docs/DECISIONS_AND_OPEN_QUESTIONS.md`). Nothing here is built, saved or tested. Saving it needs the developer's OK in chat (it e-mails members). Rules of `docs/FLOWS_PART2_SPEC.md` §0 apply (expression editor, bare `@expr` for non-text, update first then send, rename actions before typing expressions that name them).

List: `AvenueStaffMessages` (`schema/lists.v2.json`, private: staff and owner Contribute, members none). Only staff can create a row, so the author is staff by list permission (the staff app's PostNotices capability is usability only, Q-15).

Trigger: "When an item is created or modified", site Avenue, list `AvenueStaffMessages`, concurrency 1, trigger condition `@equals(triggerOutputs()?['body/State/Value'], 'Send')`.

| # | Action | Detail |
|---|---|---|
| 1 | `Mark_sending` (Update item, FIRST) | Id `@triggerOutputs()?['body/ID']`, Title `@{triggerOutputs()?['body/Title']}`, State `Sent`, Outcome `Sending`. The next modification fails the trigger condition, so a retry or a second run never sends twice (at most once; a failed send is not retried). |
| 2 | `Get_facility_switches` | Get items, AvenueFacilities, `FacilityId eq 'flavors-hyattsville'`, top 1 |
| 3 | `Test_only` (Compose) | `@true` (bare). While true the mail goes only to `tech@dkd.co.in`. Going live is the developer's word only (`@false`). |
| 4 | `Valid` (Compose, bare) | `@and(equals(triggerOutputs()?['body/FacilityId'], 'flavors-hyattsville'), greater(length(trim(coalesce(triggerOutputs()?['body/Heading'], ''))), 0), lessOrEquals(length(coalesce(triggerOutputs()?['body/Heading'], '')), 120), greater(length(trim(coalesce(triggerOutputs()?['body/Message'], ''))), 0), lessOrEquals(length(coalesce(triggerOutputs()?['body/Message'], '')), 4000), equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['MemberEmailsOn'], true), true))` |
| 5 | `Get_members` (Get items, AvenueMembers, top 5000) | Filter by audience (text): `@{if(equals(triggerOutputs()?['body/Audience/Value'], 'One member'), concat('MemberId eq ''', replace(coalesce(triggerOutputs()?['body/TargetMemberId'], ''), '''', ''''''), ''' and '), if(equals(triggerOutputs()?['body/Audience/Value'], 'One member business'), concat('BusinessName eq ''', replace(coalesce(triggerOutputs()?['body/TargetBusiness'], ''), '''', ''''''), ''' and '), ''))}Status eq 'Active' and FacilityId eq 'flavors-hyattsville'` |
| 6 | `Addresses` (Select, text mode) | From `@outputs('Get_members')?['body/value']`, map `@{toLower(trim(coalesce(item()?['MemberId'], '')))}` |
| 7 | `Recipients` (Filter array, then Compose) | `Good` = Filter array on `@union(body('Addresses'), body('Addresses'))` (removes duplicates) where `@and(contains(item(), '@'), not(endsWith(item(), '@example.invalid')))`. `Recipients` (Compose, bare): `@if(outputs('Test_only'), createArray('tech@dkd.co.in'), body('Good'))` |
| 8 | `Head_safe` (Compose, text) | `@{replace(replace(replace(trim(triggerOutputs()?['body/Heading']), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')}` |
| 9 | `Msg_safe` (Compose, text) | `@{replace(replace(replace(replace(replace(trim(triggerOutputs()?['body/Message']), decodeUriComponent('%0D%0A'), decodeUriComponent('%0A')), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), decodeUriComponent('%0A'), '<br>')}`. A blank line becomes `<br><br>`, which reads as a new paragraph. |
| 10 | `Mail_html_staff` (Compose) | the one HTML line of `flows/email-template/flows/21-staff-message.txt` (heading and preheader `@{outputs('Head_safe')}`, message `@{outputs('Msg_safe')}`, button Open Avenue). |
| 11 | `Can_send` (Condition, = true) | `@and(outputs('Valid'), greater(length(outputs('Recipients')), 0))` |
| 11a | True: `Send_scope` (Scope) containing `Each_batch` (Apply to each, sequential) over `@chunk(outputs('Recipients'), 400)` with `Send_batch` (Send an email (V2), connection "Avenue mail (automations)"): To `automations@poweredbyavenue.com`; BCC `@{join(items('Each_batch'), ';')}` (members never see each other's addresses; 400 stays under the 500-recipient Exchange limit); Subject `@{outputs('Head_safe')}`; Body `@{outputs('Mail_html_staff')}` (code view); Reply To (Add dynamic content > Expression) `@coalesce(first(outputs('Get_facility_switches')?['body/value'])?['ReplyToEmail'], '')`; Importance Normal. | |
| 11b | True: `Record_sent` (Update item, run after `Send_scope` Succeeded) | State `Sent`; RecipientCount `@length(body('Good'))` (bare: the real audience size, also in test); SentAt `@utcNow()` (bare); Outcome `@{if(outputs('Test_only'), concat('Test only: sent to the test address instead of ', string(length(body('Good'))), ' recipients'), concat('Sent to ', string(length(body('Good'))), ' recipients'))}` |
| 11c | True: `Record_failed` (Update item, run after `Send_scope` **Failed or TimedOut**) | State `Failed`; Outcome `Failed while sending: some recipients may have received it. See run history.` |
| 11d | False: `Record_refused` (Update item) | State `Failed`; RecipientCount `@length(body('Good'))`; Outcome `@{if(not(equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['MemberEmailsOn'], true), true)), 'Not sent: member e-mails are off in Settings', if(not(outputs('Valid')), 'Not sent: the heading (1-120 characters) or the message (1-4000 characters) is missing or too long', 'Not sent: no active member matches this audience'))}` |

Recipients by audience (columns from `schema/lists.v2.json`):
- **All active members:** every `AvenueMembers` row with `Status` Active and `FacilityId` flavors-hyattsville (`MemberId` is the sign-in e-mail).
- **One member business:** the Active rows whose `BusinessName` equals `TargetBusiness` (each owner account of that business). `AvenueTeamMembers` has **no e-mail column** (TeamMemberId is a generated id, `apps/member-spfx/src/avenue/team.ts`), so team people without their own member account cannot be reached. UNKNOWN whether the client wants them reached; it would need an e-mail column on the roster [PROPOSED].
- **One member:** the Active row with `MemberId` = `TargetMemberId`.

Never in the mail: other members' names or addresses (BCC only), the trash-room keypad code, payment, compliance or health details (the staff app shows the warning; the flow cannot judge free text). Test: `gaptest-` titled rows created as `automations@` with `Test_only` @true; the mail must reach only tech@dkd.co.in; the row must end `Sent` with the test Outcome, and a second save of the same row must start no run. Cleanup: recycle the gaptest rows by id.

## Check-in submission: Trash Room Access e-mail (85b9e552-7f0b-4a09-8779-a92b1f342888) ([PROPOSED build spec], 8 Dec 2026, NOT built)

Source: 8 Dec 2026 internal review meeting (Q-P14): the trash-room code goes out in an e-mail when a Check-In is received, with the no-dumping notice. Mail 22 `checkin-trash` in `flows/email-template/` (paste file `flows/email-template/flows/22-checkin-trash.txt`). The code is never written in source, docs, chat or flows: the mail reads it at run time.

| Step | Action | Setting |
|---|---|---|
| 1 | `Get_facility_switches` (new, after the trigger) | Get items, AvenueFacilities (table 1536a4e8-98c4-4959-80bf-da7abc30d958), `$filter` `FacilityId eq 'flavors-hyattsville'`, `$top` 1 (for MemberEmailsOn) |
| 2 | `Get_facility_private` (new, after step 1) | Get items, AvenueFacilityPrivate (private list, table id UNKNOWN until provisioned), `$filter` `FacilityId eq 'flavors-hyattsville'`, `$top` 1. The flow runs as `automations@`, which keeps Full Control on every list. |
| 3 | Place | In the branch that creates the `AvenueCheckIns` row (exactly one approved reservation, no existing record), after `Create_item`. Only for `Kind` Entry: no mail for Exit or Event kinds, and none for `Already recorded` or a refusal. |
| 4 | `Trash_mail_on` (Condition, bare) | `@and(equals(coalesce(triggerOutputs()?['body/Kind/Value'], ''), 'Entry'), equals(coalesce(first(outputs('Get_facility_switches')?['body/value'])?['MemberEmailsOn'], true), true), greater(length(trim(coalesce(first(outputs('Get_facility_private')?['body/value'])?['TrashRoomCode'], ''))), 0))` (no mail while the code is empty) |
| 5 | True: `Mail_html_trash` (Compose) | the HTML line of `22-checkin-trash.txt`; the code is `first(outputs('Get_facility_private')?['body/value'])?['TrashRoomCode']`, HTML-escaped |
| 6 | True: send (Send an email (V2), connection "Avenue mail (automations)"; name UNKNOWN until built) | To `@{triggerOutputs()?['body/Author/Email']}`; Subject `Trash Room Access`; Body `@{outputs('Mail_html_trash')}` (code view) |

- New private list `AvenueFacilityPrivate` (staff and owner Contribute, members none): `FacilityId` (text, required, unique) and `TrashRoomCode` (single line, staff-only, filled in by Flavors staff; the value is never written in source, docs, chat or flows). In `schema/lists.v2.json`, [PROPOSED], not provisioned. It is private because AvenueFacilities is a catalog list (members Read) and SharePoint has no column-level security.
- The cleanup mail (02) does not carry the code; it goes only in this mail.
- The fact label "Trash Room access code" is engineering wording, to be confirmed by the developer.
- Test (when built): a `gaptest-` Entry submission as `automations@` with `Test_only` on, mail to tech@dkd.co.in only; an Exit submission and a second identical Entry must send nothing. Cleanup by explicit id.

## Booking request to Pending booking: one member, one reservation at a time ([PROPOSED] spec, developer 8 Dec 2026, NOT built)

Source: developer, 8 Dec 2026 ("i can't book two reservations at same time if one isnt approved"). The portal already refuses it at the point of choice (`ownOverlap` in `apps/member-spfx/src/avenue/bookingFlow.ts`); this is the same rule at the data boundary, so a request sent any other way is refused too. Spec only: no live flow was edited. Flow `eef19366-dddc-44fe-9492-abb6cf8471c9`; rules of `docs/FLOWS_PART2_SPEC.md` §0 apply (expression editor, Code view re-read after save). The designer has refused edits near the end of the long `Refusal` expression before (P2-176): use the helper-flow method from "P2-176 DONE by helper flow" if the editor does not keep it.

- New `Get_items_6` (Get items, AvenueBookings, top 1), after `Get_items_5`. Filter Query:
  `MemberId eq '@{outputs('Member')}' and FacilityId eq 'flavors-hyattsville' and (Status eq 'Pending' or Status eq 'Approved') and StartUtc lt '@{triggerOutputs()?['body/EndUtc']}' and EndUtc gt '@{triggerOutputs()?['body/StartUtc']}' and BookingId ne '@{triggerOutputs()?['body/RequestId']}'`
  Touching times do not overlap (`lt` / `gt`). Any space counts. Cancelled, Declined, No-show credited and Cancelled (hours kept) do not.
- `Refusal`: the last rule (after the private-event rule) becomes, in place of the final `''`:
  `if(and(empty(triggerOutputs()?['body/OnBehalfOf']), greater(length(outputs('Get_items_6')?['body/value']), 0)), 'Refused automatically: you already have a reservation at this time.', '')`
  Staff reserving on a member's behalf are not refused by this rule (they decide every reservation, BKG-03/05).
- Nothing else changes: `Create_item` already writes Status `Declined` and `OverlapNote` = the refusal; the calendar flow echoes `Declined · Note: Refused automatically: you already have a reservation at this time.` to the member's own request; the decision e-mail (mail 12, "Reservation Not Approved") shows it as "Note from Flavors".
- Extensions never reach this flow (trigger condition `@empty(ExtendBookingId)`), and cancel items are skipped by the existing `CancelBookingId` condition, so neither is refused.
- Two requests sent at the same moment: the flow runs with concurrency 1, so the second sees the first's Pending row and is refused.
- Test (when built, as automations@ with a gaptest member): `gaptest-own-1` (future, Pending), then `gaptest-own-2` overlapping it: Declined with the note; `gaptest-own-3` touching `gaptest-own-1` (starts at its end): Pending. Check run history; remove the rows by explicit id.

## Audit 8 Dec 2026: flow corrections ([PROPOSED] spec, NOT built)

Found by the 8 Dec 2026 logic audit (traced from this file; no live flow was read or changed). Each needs a live edit as automations@ with a before-copy, and the developer's OK where the flow e-mails members.

1. **Booking request: `Member` must ignore `OnBehalfOf` from a non-staff author.** Today `Member` = `OnBehalfOf` whenever it is set, and the Refusal declines the request, but `Create_item` still writes `MemberId = Member`, so a member can create a Declined row under another member's address (the decision e-mail then goes to that member, and R6 mirrors it to them). Fix: `Member` = `@{if(and(not(empty(triggerOutputs()?['body/OnBehalfOf'])), outputs('IsStaff')), toLower(trim(triggerOutputs()?['body/OnBehalfOf'])), triggerOutputs()?['body/Author/Email'])}` (`IsStaff` must run before `Member`; it already does).
2. **Hours ledger: credit extension hours too.** On Cancelled or No-show credited, the flow credits only `<BookingId>-used`; an approved extension's `<BookingId>-ext-<id>` row stays charged. Fix: also, for each `-ext-` row of the booking without a matching `-ext-<id>-credit` row, create the credit row (Hours = minus that row's Hours). Staff app: the extra-time list now shows only requests on Approved reservations (`gen.py`, done).
3. **Extension decision: act only on an Approved reservation.** Add `equals(triggerOutputs()?['body/Status/Value'], 'Approved')` to the trigger condition, so a pending extension on a cancelled reservation can never move its end or add hours.
4. **Document submission: do not supersede an expired document with an unchecked upload.** `SupersededBy` is set as soon as the replacement arrives, so the booking flow's expired-document rule (`SupersededBy eq null`) lets any upload lift the block before Flavors verifies it (BKG-15 says only the owner can override). Fix [PROPOSED]: the booking flow's `Get_items_1` counts a member's document type as expired when its newest row that is not rejected (`RejectedAt eq null`) has `ExpiryDate lt` today, or set `SupersededBy` only when staff verify the new row. Which of the two is a developer choice; the portal's Home already treats a rejected renewal as not replacing the expired document.
5. `13 Nov` section above names `AvenueComplianceHolds`; the list is now `AvenueComplianceCases` (CHANGELOG). The hold refusal is recorded as not verified live.
6. **Booking request: refuse staff-only equipment.** `Get equipment` lists every Active unit, so a request naming a unit with `BookableByMembers` No passes (the portal hides such units; BKG-01 acceptance says inaccessible equipment is rejected). Fix: `Get equipment` filter `FacilityId eq 'flavors-hyattsville' and Active eq 1 and BookableByMembers ne 0` for member requests (keep all Active units when `OnBehalfOf` is set by staff: two Get items, or a Filter array on `BookableByMembers`). UNKNOWN: whether the live column has blanks (treat blank as bookable, as the portal does).

## 24 Dec 2026: client's review comments (saved live as automations@, re-exported and compared; before-copies `.private/flow-before-copies-2026-12-24/`)

- Overlap note (1cd15abe), Missed entry checklist (cce1b903), Booking decision e-mail (95d91bb5), Notice e-mail (d89ad065): "Flavors" alone becomes "Flavors Culinary Hub | Hyattsville". Other flows keep the short name in `Outcome`; the portal converts it on screen (`outcomeOf`).
- Event request to case (102581b5): quote = package + 25000 cents event cleaning + 10000 cents x `ExtraHours` (empty counts as 0). Run 24 Dec Succeeded, 130000 cents read back.
- Reservation alerts (8157f810): the four mails carry the client's text, built by `flows/email-template/build.py`. New action `Get_facility_private` (AvenueFacilityPrivate, top 1) feeds the trash room line of the clean-up mail; a blank code or a failed read leaves the line out and the mail still goes. Supersedes the 8 Dec "trash code at check-in only" note. Runs after the change: Succeeded (no mail was due).
