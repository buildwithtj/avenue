# Samia's 47 comments and what is on staging

24 December 2026. Staging version 1.17.84.0. Comment numbers follow the order on the review site. Long comments are split into one row per request. Samia's words are shortened here; the full text is unchanged on the review site.

| Result | Comments |
|---|---|
| Done | 36 |
| Done, one test left | 1 |
| Done, not on staging yet | 1 |
| Partly done | 3 |
| Staff app | 4 |
| No change needed | 2 |

"Done, one test left" (comment 3) means the fix is built but not yet on staging and tried there. A comment with several requests is counted by its least finished one.

| # | Screen | What Samia asked | What is on staging | Result |
|---|---|---|---|---|
| 1 | Home | Headers should stand out and show what needs attention | Larger headers over a dark rule, with a filled label when something needs attention ("1 waiting", "3 h over") | Done |
| 1 | Home | Replace "Some Busy" with the number of reservations | "1 Reservation", "2 Reservations" under each day; a day with none says "Available" | Done |
| 1 | Home | "Open in Calendar" to "Open Calendar" | Changed | Done |
| 1 | Home | How do they change their membership from Home? | "Change Plan" button under Your Plan This Month, opens Membership | Done |
| 1 | Home | How do they get to compliance from Home? | "View Documents" button under Your Compliance | Done |
| 1 | Home | How do they read the Community notices? | "Read" on each notice, and "View All Notices" | Done |
| 2 | Home | Dining Room opens as a private event by default | The Dining Room tile is gone. Private Event and Client Tasting have their own tiles and forms | Done |
| 2 | Home | Private event: no guests, hours, décor, total or kitchen equipment | One form: package and extra hours, date and start time, guests, décor request, kitchen equipment, add-ons, total and deposit | Done |
| 2 | Home | Client Tasting and Annual Food Safety Inspection missing from Facility Resources | Five tiles: Cook Station, Private Event, Client Tasting, Annual Food Safety Inspection, Storage | Done |
| 2 | Home | Tasting: ask how many dining room tables | Tables (up to 10) and chairs (up to 50) are asked and sent to staff | Done |
| 2 | Home | A tasting never reserves the whole room | Whole Room is removed; the form says to choose Private Event for the entire facility | Done |
| 2 | Home | Equipment and Services buttons do nothing | Removed from every type except Private Event, where they hold real items | Done |
| 2 | Home | Allow 1 prep table | The minimum is now 1 | Done |
| 2 | Home | Mixer missing | Added. It shows a drawing, not a photo; the number of mixers is not known | Done |
| 2 | Footer | "Message Flavors Culinary Hub ™ \| Hyattsville" | Changed | Done |
| 2 | Footer | Copyright year 2027 | Shows 2027 | Done |
| 3 | Home | Double booking alert: another time, other equipment, or ask the admin | "Pick Another Time", "Pick Other Equipment", "Request Assistance". Tested 24 Dec: the alert and choices work, but management did not receive Request Assistance (its topic "Reservation" is not in the staff topic list). Fixed in 1.17.85.0, not on staging yet | Done, one test left |
| 4 | Account panel | What does "left" mean? | Now "Remaining Hours" (or "3 h over" when over the plan) | Done |
| 5 | Account panel | What does payment per day mean? | Now "Monthly payment due on the 5th" | Done |
| 6 | Make a Reservation | Should be EST time | Eastern time everywhere, labelled EST (EDT in summer) | Done |
| 7, 8, 9 | Make a Reservation | Types missing from Home, only visible here (three pins) | All are on Home as tiles | Done |
| 10 | Reservation Summary | Too many words; use large, clear numbers | The explanation lines are removed; hours are four large lines | Done |
| 11 | Reservation Summary | Hours first: Monthly Allotment, Available, This Reservation, Remaining | The same four lines, in this order, first on the summary | Done |
| 12 | Reservation Summary | Order: hours, Requested Equipment, Paid, then Included | Built in this order. Only the paid storage fee sits above Requested Equipment, because of comment 19 | Done |
| 13 | Add-Ons | Nothing inside Equipment and Services; 1 prep table; Mixer missing | Same fixes as comment 2 | Done |
| 14 | Add-Ons | "Paid Add-Ons (Optional)" should match the summary | The same title in both places | Done |
| 15 | Add-Ons: Equipment | We have no paid equipment add-on | No paid equipment for kitchen reservations | Done |
| 16 | Add-Ons: Services | Private event items: décor, staff, set-up, breakdown | Tables, Chairs, Table Settings, Chafing Dishes, Event Staff, Event Set-up, Event Breakdown. No fees were given, so each says "Quoted by Flavors Culinary Hub \| Hyattsville" | Done |
| 16 | Add-Ons: Services | Client admin can add items with the fee | The items are in a list staff can edit in SharePoint. The staff portal has a screen for it (Setup, Private Event Items); built, not on staging yet | Partly done |
| 16 | Add-Ons: Services | Every private event includes $250 cleaning | In the member's total and the quote staff receive. The payment server's invoice change is built, not deployed | Partly done |
| 17 | Add-Ons: Services | Unauthorized Storage must stand out, with I Agree | A pop-up before the reservation is sent, Unauthorized Storage on top; I Agree is needed to continue. The separate Storage page has it too; built, not on staging yet | Done, not on staging yet |
| 18 | Reservation Summary | "This is perfect" (hours block) | Kept | No change needed |
| 19 | Reservation Summary | Paid storage should move up | Right after the hours | Done |
| 20 | Reservation Sent | What does this mean? ("The status updates here") | Line removed | Done |
| 21 | Reservation Sent | "Submitted to Flavors Culinary Hub \| Hyattsville Team" | Exact words | Done |
| 22 | Reservation Sent | Pending Review, 48-hour line, My Reservations line | Exact words, each on its own line | Done |
| 23 | Reservation approved | No need for this statement (facility calendar) | Removed | Done |
| 24 | My Reservations | Use "In Progress" | "In Progress, until 5:30 AM", and in the progress steps | Done |
| 25 | My Reservations | Members should edit a reservation: hours, storage, etc. | "Edit Reservation": date, time, equipment, prep tables, storage. Management approves every change. Tested 24 Dec, storage included | Done |
| 26 | Client Tasting | Remove whole room; ask tables and chairs | Both done (see comment 2) | Done |
| 27 | Client Tasting | This is now a permanent Fryer | "Fryer" replaces "Open Equipment Table Under Hood for Fryer" | Done |
| 28 | Client Tasting | Mixer missing from Other Equipment | Listed under Other Equipment | Done |
| 29 | My Reservations | Should the guidelines pop up? Icon before each header | In the same I Agree pop-up, with an icon on each header. They also stay in Reservation Details | Done |
| 30 | My Reservations | Alerts that check in with members during reservations | All four e-mails now use the client's text: 24 hours before, 30 minutes before the end, clean-up, access ending. No new e-mail has gone out yet to check. The trash room code line appears once Flavors staff enter the code (staff portal: Setup, Trash Room Code; built, not on staging yet) | Partly done |
| 31 | Reservation Details | Likes the design; needs the other categories | Added type, hours, storage, paid add-ons and charges | Done |
| 32, 33 | Cancel | "Yes, Cancel this Reservation" and "No, Keep My Reservation" | Exact words, seen on staging 24 Dec | Done |
| 34 | Calendar | Show company, equipment and time for other members | The clean lines stay; company, equipment and time are shown. Seen 24 Dec with a second company's reservation | Done |
| 35 | Staff calendar | Different colours for Pending and Approved | Part of the new React staff app | Staff app |
| 36 | My Team | Why is it under My Reservations? | My Team has its own place under Account | Done |
| 37 | Check-In | How do other team members get alerted? | Each person can check in under their own name, also when they come late; the lead sees Pending, No Response or View Response. No e-mail or text goes to employees yet: question for Samia | Partly done |
| 38 | Check-In | Every employee answers compliance and wellness | "Employee Check-In": reminders, questions, wellness, signature. Sent and received on staging | Done |
| 39 | My Team | Alert when no FSM is on duty | The FSM answer is required; "None on duty" sends management a message. Tested 24 Dec | Done |
| 40 | Check-In | Reminders at the very beginning, for everyone | Reminders are step 1 for the lead and for employees | Done |
| 41 | Check-In | A conflicting answer shows as a message to management | A "No", or an answer that differs from the lead's, creates a message to management. Tested 24 Dec: an employee's No where the lead said Yes | Done |
| 42 | Check-In: Sign Here | "Flavors Culinary Hub \| Hyattsville", always the full name | In the sign-off text and across the portal | Done |
| 43 | Staff check-ins | Too much text, not as clean as the member portal | Part of the new React staff app | Staff app |
| 44 | Check-Out | Use the full client name at all times | Done in the portal and the member e-mails that were changed | Done |
| 45 | Membership | Review continues from here on 12/24 | Nothing to build. No further comments have been added so far | No change needed |
| 46 | Staff dashboard | New requests, onboarding, pending, today, conflicts, payments, expired documents, messages, quick post | Part of the new React staff app | Staff app |
| 47 | Staff home | Member portal is beautiful; make the staff portal the same | Part of the new React staff app | Staff app |

Update, 24 Dec (night): 35, 43, 46 and 47 are built in the React staff portal. Every comment has a DKD reply and before and after pictures on https://avenue-screens-review.vercel.app.

## Questions for Samia

1. How many mixers and fryers are there? (2, 27, 28)
2. Should employees get the check-in link by e-mail, or by text message, which needs a paid service? (37)
3. Does a private event use the member's monthly hours? (2)

## Needed from Flavors

1. The trash room code, typed in by staff (30).
2. An e-mail address for staff alerts; none is set (39, 41).
3. A photo of the mixer (2, 28), and fees for the private event items (16).
