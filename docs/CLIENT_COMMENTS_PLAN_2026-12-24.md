# Samia's review comments: member portal plan (24 Dec 2026)

**Status: portal side built and on staging 1.17.84.0 (24 Dec 2026). The live list and flow changes behind the "Data" items are made, except the payment server's event invoice (built, not deployed). No comment on the review site was changed or removed.**

Source: https://avenue-screens-review.vercel.app, 47 comments, all from 24 Dec 2026. 42 are about the member portal, 4 are about the staff portal (set aside, end of this file) and 1 is a note that Samia's review continues from the Membership page. Expect more comments from there on.

## 1. The plan

Items marked **Q** wait for an answer in section 2. "Data" means a SharePoint list or a flow changes too, not only the screen.

### Stage 1. Wording and small fixes

| # | Screen | Samia's comment | What we will do | Needs |
|---|---|---|---|---|
| 1 | Home | Remove "Some Busy", show the number of reservations that day | "3 Reservations" under each day; days with none keep "Available". The line under the strip changes to match | |
| 2 | Home | "Open in Calendar" to "Open Calendar" | Change the button | |
| 3 | Footer | "Message Flavors" to "Message Flavors Culinary Hub ™ \| Hyattsville" | Change it in the footer and the side panel | |
| 4 | Footer | Copyright 2027 | The year comes from today's date, so it turns to 2027 by itself on 1 Jan | |
| 5 | Account panel | What does "left" mean? | "Remaining Hours" instead of "13.5 h left" | |
| 6 | Account panel | What does "payment per day" mean? | It reads "payment day: the 5th". Change to "Monthly payment due on the 5th" | |
| 7 | Reservation sent | "The status updates here" is unclear; new status text | Remove that line. Show "Submitted to Flavors Culinary Hub \| Hyattsville Team", "Status: Pending Review", the 48-hour line and "Status Updates can be found in My Reservations" | |
| 8 | Approved | "It is on the facility calendar" not needed | Remove | |
| 9 | My Reservations | "In Progress" instead of "In the kitchen until" | "In Progress, until 1:00 PM"; the progress step "In use" becomes "In Progress" | |
| 10 | Cancel | Button wording | "Yes, Cancel this Reservation" and "No, Keep My Reservation" | |
| 11 | Check-In, Check-Out | Always use the full client name | Replace "Flavors" alone across the whole portal, including the sign-off text, alerts and e-mails | Data |
| 12 | Add-Ons | Title must match the summary | "Paid Add-Ons (Optional)" in both places | |
| 13 | Make a Reservation | Time should be EST | Show Eastern time, labelled EST (EDT in summer) | D1 |

### Stage 2. Home

| # | Samia's comment | What we will do | Needs |
|---|---|---|---|
| 14 | Section headers must stand out and show what needs attention | Stronger headers plus a clear attention word, only from real data | D2 |
| 15 | How do they change their membership from Home? | "Change Plan" button under Your Plan This Month, opening Membership | |
| 16 | How do they reach compliance from Home? | "View Documents" button under Your Compliance, always shown | |
| 17 | How do they read a Community notice? | Each notice opens its full text; "View All Notices" below | |
| 18 | Private Event, Client Tasting and Annual Food Safety Inspection missing from Facility Resources (also 3 pins on the reservation page) | Five tiles: Cook Station, Private Event, Client Tasting, Annual Food Safety Inspection, Storage. Each opens its own form | |

### Stage 3. Make a Reservation

| # | Samia's comment | What we will do | Needs |
|---|---|---|---|
| 19 | Summary has too many words; hours first, large and bold | Four big lines first: Monthly Allotment, Available for This Reservation, This Reservation, Remaining Hours for the Month. Drop the explanation lines | |
| 20 | Requested equipment is not included equipment | Order: hours, Requested Equipment, Paid Add-Ons, Included | |
| 21 | Allow 1 prep table | Lower the minimum from 2 to 1. It is a facility setting; "2 included" wording changes too | Data. Replaces the 11 Nov rule of at least two |
| 22 | Mixer missing (3 comments) | Add it to the equipment list with a photo | Q-A, Data |
| 23 | The fryer is now permanent | Replace "Open Equipment Table Under Hood for Fryer" with the fryer | Q-A, Data |
| 24 | Equipment and Services tabs do nothing (3 comments) | They are empty because no paid items or prices exist. Hide them for Cook Station; show them for Private Events with real items that staff can add and price | Data |
| 25 | Storage charge must be seen before finalising | Move Paid Storage Add-Ons above the hours block | |
| 26 | Unauthorized Storage must stand out, with I Agree | A pop-up before Confirm that must be accepted; the acceptance is saved with the reservation | Data |
| 27 | Should the Reservation Guidelines pop up? | They exist today only inside Reservation Details. Show them in the same I Agree step, with an icon for each heading | |
| 28 | Double-booked equipment: another time, other equipment or ask for help | Already built. Re-test Request Assistance from start to finish; it was on the open list | |

### Stage 4. Private Event and Client Tasting

| # | Samia's comment | What we will do | Needs |
|---|---|---|---|
| 29 | Private Event has no guests, hours, décor or total | The prices and guest count sit on a separate Events page today. Bring them into the reservation: package, date and start time, guests, décor request, services, equipment needed, deposit and total | Data |
| 30 | Every private event includes a $250 cleaning fee | Add as a fixed line in the total | Data |
| 31 | Tasting: ask how many tables and chairs | Two number fields, shown to staff with the request | Data |
| 32 | Tasting never reserves the whole room (2 comments) | Remove the "Whole Room" button; point to Private Event for the entire facility | |

### Stage 5. My Reservations and Calendar

| # | Samia's comment | What we will do | Needs |
|---|---|---|---|
| 33 | Members should edit a reservation: hours, storage and more | Today they can only extend or cancel. Add "Edit Reservation": date, time, equipment, storage, sent to staff for approval | Data |
| 34 | Reservation Details looks good but differs from other summaries | Use the same layout with photos and headings in every summary, and add the missing sections: hours, storage, paid add-ons, charges | |
| 35 | Calendar should show company, equipment and time | Already built: click a day to see them. Also show the company name on the day itself where it fits; the lines Samia likes stay | |
| 36 | Do alerts check in with members during a reservation? | Yes, they run today: 24 hours before, 30 minutes before the end, at clean-up and 5 minutes before access ends. The clean-up alert leaves out the trash room code Samia included; add it. Compare the other texts word for word | Data |

### Stage 6. Check-In and team

| # | Samia's comment | What we will do | Needs |
|---|---|---|---|
| 37 | Why is My Team under My Reservations? | It only highlights the wrong menu item. Give My Team its own place under Account | |
| 38 | Alert when no Food Service Manager is on duty | None exists: the field is optional. Make the answer required, with "None on duty" as a choice that alerts management | Data |
| 39 | Every employee should do their own wellness and compliance check, including late arrivals (3 comments) | Split Check-In: the lead selects the team and sends it; each employee does Reminders, Compliance and Wellness on their own phone; the lead does the kitchen checklist and sees Pending, No Response or View Response. A conflicting answer goes to management as a message | Q-B, Data |
| 40 | Reminders at the very beginning, for everyone | Move Reminders to step 1 | |

**Approved by Samia, keep as is:** the Member Hours Allowance block in the Reservation Summary, the calendar lines, the FSM filled in from the profile, and the overall look of the member portal.

### Order of work
Stages 1 to 3 first; most of these need no answer. Then 5, 4 and 6. Each stage: build, test, staging, your approval, then live.

## 2. Questions for Samia

Checked on 24 Dec against: the client's e-mails up to 7 Dec, the information sheet (5 Dec copy), the client's documents and old check-in screens, the calls of 11 Nov, 16 Nov, 4 Dec and 14 Dec, and flavorsculinaryhub.com. Not checked: e-mails to tech@dkd.co.in after 7 Dec (no copy here), including Part 3 of the feedback.

**Three are still open:**

- **Q-A. Mixer and fryer.** How many of each do you have, and does the fryer replace the open table under the hood? (The sheet has no mixer. It says members bring their own fryers; the new comment says a fryer "appears to be permanent".)
- **Q-C. Event hours.** Does a private event use the member's monthly hours, or is it covered by the event price?
- **Q-B. Employee check-in message.** Should each employee get the check-in link by e-mail, or by text message, which needs a paid text service?

**Already answered, so not asked:**

| Was | Answer | Where Samia said it |
|---|---|---|
| Q1 Event price and $250 cleaning | Member rates: 4 h $950, 6 h $1,200, 8 h $1,400, 12 h $1,850, extra hour $100, $500 refundable deposit, balance due 30 days before. Rates are "for hours only", so the $250 is its own line on every event | Sheet, Plans & Rates and Dining & Event Pricing; comment on Add-Ons: Equipment |
| Q2 Paid event items | For private events only. Load a few items now (tables, chairs, table settings, chafing dishes, event staff, set-up, breakdown); staff add items and fees later. No price yet = "Flavors will quote", as the sheet says for extra tables and decor | Same comment; sheet, Spaces |
| Q3 Event and membership hours | **Withdrawn 24 Dec: our reading, not Samia's words.** Samia said only that the event rates "reserve and block the entire facility". Hours ledger unchanged; ask Samia | Home comment 2 |
| Q4 Paid equipment | None: "We don't have an Equipment that is a Paid Add-on" | Comment on Add-Ons: Equipment |
| Q5 Tasting limits | 10 tables, 50 seats, several members at once is fine, never the whole room. Limit = tables still free that day | Sheet, Spaces; comments |
| Q6 Editing rules | More time any time before the end if there is no conflict; reducing or cancelling only 24 hours or more ahead, otherwise management decides; management approves every change | E-mail 5 Nov; call 11 Nov; Reservation Guidelines, 5 Dec |
| Q7a How employees check in | On their own phone. The lead selects the team and sends the checklist; each person shows Pending, No Response or View Response | Call 11 Nov; old screens, 5 Dec; sheet, Checklists ("Every team member") |
| Q7b Start before all have checked in | Yes, do not block: people arrive later, and No Response is a normal state (our reading) | Old screens; Check-In comments |
| Q7c No FSM on duty | Alert management, who speaks to the company owner. Not blocked | My Team comment 2 |
| Q8 I Agree | Every reservation, before it is confirmed | Comments on Add-Ons and My Reservations |
| Q9 Under 48 hours | No minimum notice was ever set. Allow the request and show the 48-hour line (our default) | Reservation Sent comment |
| Q10 Name | As written in each place: with ™ in the footer, "Flavors Culinary Hub \| Hyattsville" in sentences | Footer and Sign Here comments |
| Q11 Trash room code | Show it in the clean-up alert, only to the member with that reservation. Kept as a staff setting, never in the code | E-mail 5 Dec and the alerts comment |

## 3. Decisions for you

- **D1. Eastern time for everyone.** Samia wants EST. On 1 Dec you asked for times to follow the user's device. Recommendation: switch to Eastern, because the kitchen is there.
- **D2. Home headers.** This is a visible design change. Recommendation: we prepare two options for you to choose from before building.
- **D3. Scope.** Items 29, 33 and 39 are the big ones. Employee wellness check-in was asked for on 5 Nov; on 11 Nov the team said it would try to include it. Decide whether all three are in the current agreement.

## 4. Notes

- Two long comments (guidelines, alerts) were cut at the site's 2,000-character limit. The missing endings match the text Samia sent on 5 Dec, so nothing is lost, but the limit should be raised before the review continues.
- Full copy of all 47 comments, with the pictures and pins: `.private/client-comments-2026-12-24/` (this Mac only, not on GitHub). One comment contains the trash room code; it is not repeated in this file.

## 5. Staff portal, set aside for the redesign

- Dashboard: show first New Member Requests, Members Onboarding, Pending Reservations, Reservations for the Day, Conflicts, Outstanding Payments, Expired Compliance Documents, Messages and a quick way to post a notice.
- Calendar: different colours for Pending and Approved.
- Check-in answers: too much text, not as clean as the member portal.
- Overall look: as welcoming as the member portal, since the team uses it daily.
