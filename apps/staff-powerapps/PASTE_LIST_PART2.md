# Staff paste list, Part 2 (B6), generated 6 Dec 2026

Source: `python3 gen.py` then `python3 check.py` (OK: 4687 controls in 30 files). Every file differs from HEAD, almost always in label text only (Title Case; Part 2 terms) plus the button widths that follow from it. Paste per `UI_V2_RULES.md` (type the root name in the tree search, check the breadcrumb, Cmd+A, Delete, paste, save). `paste-checkpoint.txt` is NOT updated.

**Before pasting `storage`, `checkins`, `requests`, `approved`, `schedule`:** the new columns must exist and the data sources must be refreshed in Studio (see Risks).

| # | File | Screen | Root name | What changed | sha1 |
|---|---|---|---|---|---|
| 1 | more.pa.yaml | Screen12 | sc_zmor | Title Case headings, tabs and buttons | 581a33149e88 |
| 2 | requests.pa.yaml | Screen1 | sc_rq | Type line on each row (row height 80 to 96) and a Type fact in the detail; Approve Additional Hours row stacks below 360 px (rowcol) | 5c0e3740956c |
| 3 | approved.pa.yaml | Screen2 | sc_ap | Type line on each row (80 to 96), Type fact in the detail ; conflict note now says \"Additional Hours\" (P2-006, 7 Dec) | ec502a3b60c0 |
| 4 | dashboard.pa.yaml | Screen3 | sc_d | Tile and Needs Attention captions in Title Case | 7d5b67ce24d8 |
| 5 | compliance.pa.yaml | Screen4 | sc_zc | Title Case headings, tabs and buttons | 03d3d70ab217 |
| 6 | checkins.pa.yaml | Screen5 | sc_zk | "Photos N" on each check-in row (reads AvenueCheckIns.PhotoCount); Overnight Storage Declaration answer on each Check-Out row and a "Declared Overnight Storage" toggle (check-outs of the last 24 h that declared storage) (P2-175, 7 Dec) | 277d0b75567c |
| 7 | notices.pa.yaml | Screen6 | sc_zn | Title Case headings, tabs and buttons | 82232fe76743 |
| 8 | checklist.pa.yaml | Screen7 | sc_zq | Title Case (was KEEP in the checkpoint) | 1fc0ffd3350b |
| 9 | members.pa.yaml | Screen8 | sc_zm | Title Case headings, tabs and buttons | bd6a5cbd9a3d |
| 10 | book.pa.yaml | Screen9 | sc_b | Title Case headings, tabs and buttons | 0f2a060e17f4 |
| 11 | settings.pa.yaml | Screen10 | sc_s | Title Case; "Bill Additional Hours" wording; Yes, Turn On/Off; Stripe button texts | d305703de32e |
| 12 | setup.pa.yaml | Screen11 | sc_zu | Title Case headings, tabs and buttons | 90999395fe07 |
| 13 | payments.pa.yaml | Screen13 | sc_zpay | "Additional Hours So Far (Estimate)", "Additional hours:" detail line | 2081401c868d |
| 14 | sensors.pa.yaml | Screen14 | sc_zsen | Title Case headings, tabs and buttons | 95d8bd83eea6 |
| 15 | support.pa.yaml | Screen15 | sc_zsup | Title Case headings, tabs and buttons | e4954ece9819 |
| 16 | applicants.pa.yaml | Screen16 | sc_zapp | Title Case headings, tabs and buttons | 28b1f5391ad9 |
| 17 | permissions.pa.yaml | Screen17 | sc_zper | Capability toggle names in Title Case | 08367053fb28 |
| 18 | reports.pa.yaml | Screen18 | sc_zrpt | Title Case headings, tabs and buttons | db07ad346354 |
| 19 | schedule.pa.yaml | Screen19 | sc_sch | Type line on each day row (104 to 120), "7-Day Overview" / "Day by Equipment" tab text | 6ea6630b7150 |
| 20 | insights.pa.yaml | Screen20 | sc_zix | "Membership Hours Available" tile, Title Case tiles | ca59b19762c1 |
| 21 | events.pa.yaml | Screen21 | sc_zev | Title Case headings, tabs and buttons | 8a81906bd888 |
| 22 | storage.pa.yaml | Screen22 | sc_zsto | RentalPeriod, Portion, ReservationRequestId in the case row and detail (read-only); right column below the info moved down 20 px | cabb25377fa5 |
| 23 | memberadmin.pa.yaml | Screen23 | sc_zma | Title Case. Pasting deletes the hand-inserted Attachments field in maDocForm: re-add by hand (paste this one last) | 67f1620fc60f |
| 24 | kosrun.pa.yaml | Screen25 | sc_zkos | Title Case headings, tabs and buttons | c7d83cbc8871 |
| 25 | foodrun.pa.yaml | Screen26 | sc_zfc | Title Case headings, tabs and buttons | 0637edfb0f6c |
| 26 | sessions.pa.yaml | Screen27 | sc_zmc | Title Case headings, tabs and buttons | 8fb903765487 |
| 27 | eventchecks.pa.yaml | Screen28 | sc_zec | Title Case headings, tabs and buttons | ab04e23ef32c |
| 28 | onboarding.pa.yaml | Screen29 | sc_zob | Title Case headings, tabs and buttons | feeb25f7e9cc |
| 29 | haccp.pa.yaml | Screen30 | sc_zhc | Title Case headings, tabs and buttons | edba50e5936e |
| 30 | dataadmin.pa.yaml | Screen24 | sc_zda | Text only (Delete Selected etc.). DO NOT PASTE (hand-made form fields, Screen24); change by hand only if wanted | 7f549ec4e1cf |

## Risks
- New columns are referenced directly (Power Fx has no tolerant read of a missing column: an unknown column is a compile error in the formula, not a runtime blank). They are: `AvenueBookings.ReservationType` (requests, approved, schedule), `AvenueStorageCases.RentalPeriod/Portion/ReservationRequestId` (storage), `AvenueCheckIns.PhotoCount` (checkins). Apply the schema, then in Studio refresh each data source (Data > the source > Refresh, or remove and re-add) before pasting. Values are blank-safe (`IsBlank`/`Coalesce`) once the column exists.
- `PhotoCount` exists on both `AvenueCheckInSubmissions` (intake) and `AvenueCheckIns` (authoritative; REST check 7 Dec 2026 returned a value), so the Check-Ins screen compiles. `AvenueCheckIns.OvernightStorage` and `.StorageDeclared` do NOT exist: `checkins.pa.yaml` reads the overnight-storage declaration from the `Answers` JSON instead. Pasted 7 Dec 2026 into Avenue Staff Console (Staging): `checkins` (277d0b75567c, Screen5) and `approved` (ec502a3b60c0, Screen2); saved, then PUBLISHED 7 Dec 2026 at 22:51 (device time) as Avenue Automations, staging copy only (client app 05e28a9d untouched); App checker showed no formula errors (488 delegation warnings); Studio Play showed Approved and Check-ins with data and no error banner. The other files in this list are not yet pasted.
- The storage screen still shows the old sheet prices note ("half-door fridge ... $250 per door ..."); the new rates (Part 2 section 2.6) are not applied because the amount is typed by staff.
- The two stored conflict messages (approved, extension conflict note) now say "Additional Hours" (5 Dec Part 2, P2-006).
- Row heights grew on Requests (80 to 96), Approved (80 to 96) and Schedule day rows (104 to 120); check at 1366, 1024, 768, 390.
- Title Case is applied by the generator to literal headings, tab labels and button text. Status chips, hints, field captions without bold, sentences and formula strings are unchanged.
