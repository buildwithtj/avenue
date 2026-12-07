# Reconcile: Part 2 schema (B1 to B4), prepared 6 Dec 2026

Additive only. Nothing is removed or renamed; old rows keep working. Prepared locally; **not yet run on the site** (no dry run done).

## Changes

| List | Field | Type | Choices / note |
|---|---|---|---|
| AvenueStorageRequests, AvenueStorageCases | Item (existing) | Choice | adds Full Refrigerator, Full Freezer, Half Door Refrigerator, Half Door Freezer, Single Dry Storage Cage, Double Dry Storage Cage (the 8 old choices stay) |
| AvenueStorageRequests, AvenueStorageCases | RentalPeriod | Choice | Monthly, Weekly, Daily |
| AvenueStorageRequests, AvenueStorageCases | Portion | Choice | Full Unit, 1 Door, 1 Shelf |
| AvenueStorageRequests, AvenueStorageCases | ReservationRequestId | Text | RequestId of the reservation the add-on goes with |
| AvenueBookingRequests, AvenueBookings, AvenueCalendar | ReservationType | Choice | Cook Station, Private Event, Client Tasting, Annual Food Safety Inspection, Storage |
| AvenueCheckInSubmissions | (list setting) attachments | on | new `"attachments": true` flag; reconcile turns `EnableAttachments` on if it is off |
| AvenueCheckInSubmissions, AvenueCheckIns | PhotoCount | Number, default 0 | how many photos the member attached; the check-in flow copies it to AvenueCheckIns later (flow edit not part of this schema step); staff app reads it there |
| AvenueDocumentSubmissions, AvenueMemberDocuments | DocNumber | Text | permit / certificate number given with the upload |
| AvenueBookings | CheckInRemindedAt | DateTime | when the last repeating check-in reminder was sent |
| AvenueBookings | CheckInReminderCount | Number, default 0 | how many check-in reminders have been sent |
| AvenueFacilities | ReservationAlertsOn | Boolean, default No | switch for the reservation alert flows (F5); missing counts as OFF; declared like MemberEmailsOn / RenewalRemindersOn |
| AvenueTeamMembers | CertNumber | Text | FSM certificate number |
| AvenueTeamMembers | IsFSM | Boolean, default No | person is the FSM holder (a person can be Lead and FSM); `Role` choices unchanged |

Total: 48 lists (unchanged), 529 fields (was 511; `node schema/check.mjs` prints the count).

Permissions: access is per list (item-level own-items rule on intake lists), not per column. New columns on AvenueStorageRequests, AvenueCheckInSubmissions, AvenueDocumentSubmissions, AvenueBookingRequests and AvenueTeamMembers are writable by the member on their own item exactly like the existing ones. No access-class change.

## Run (site owner, signed-in tab on the Avenue site)

1. Open any page of the Avenue site, signed in as the site owner. Open the console.
2. Paste the `reconcileAvenue` function from `schema/reconcile.browser.js`, then `const DEFS = <contents of schema/lists.v2.json>;`.
3. Dry run: `await reconcileAvenue(DEFS, false)`. It prints one `plan ...` line per change and changes nothing. Expect exactly:
   - `plan choices AvenueStorageRequests.Item += Full Refrigerator, Full Freezer, Half Door Refrigerator, Half Door Freezer, Single Dry Storage Cage, Double Dry Storage Cage` (and the same for AvenueStorageCases)
   - `plan field` lines for: StorageRequests and StorageCases (RentalPeriod, Portion, ReservationRequestId), BookingRequests/Bookings/Calendar (ReservationType), Bookings (CheckInRemindedAt, CheckInReminderCount), CheckInSubmissions.PhotoCount and AvenueCheckIns.PhotoCount, DocumentSubmissions/MemberDocuments.DocNumber, TeamMembers.CertNumber and IsFSM, Facilities.ReservationAlertsOn
   - `plan attachments on AvenueCheckInSubmissions` only if attachments are currently off (SharePoint lists have them on by default, so usually absent)
   - no `create list`, no `remove`/`grant` permission lines, no `WARN` lines. Any other line means the live site differs from the schema: stop and read it before applying.
4. Apply: `await reconcileAvenue(DEFS, true)`; it prints `do ...` for the same lines. It is safe to re-run; a second dry run must print nothing.

## Read back

Run the dry run again (empty log). Then check the list settings in SharePoint: the 6 new Item choices, the new columns, and (CheckInSubmissions, list settings, Advanced) attachments enabled. Optionally open one existing storage, booking and check-in item to confirm the old values still show.

## Rollback

Fields are additive: unused ones can stay. To undo, simply do not use them; do not delete columns that hold data. Added choices can also stay (old rows are unaffected). Attachments can be switched off again in list settings if wished.
