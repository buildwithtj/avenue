# Client feedback "Part 2 — Portal Feedback #1 — Member Portal" (e-mail of 5 Dec 2026): requirements

Source: the client's e-mail of 5 Dec 2026 (07:11), read by the developer's session in the tech@ mailbox on 5 Dec 2026. Part 2 continues Part 1 (3 Dec, see `references/client-2026-12-03/FEEDBACK_PORTAL_1.md`): everything from "Storage" as a reservation type onwards is new. Part 1 ended at "Cook Station instead…".
Originals are kept outside git in `.private/client-docs-2026-12-05-part2/` because they name people:
- 2 mock-ups: `Avenue Reservation Paid Add-On Mock-up.png` and `Avenue Reservation Summary Mockup.png`;
- 8 photos of the old Avenue Wellness and Check-In screens (`processed-*.jpeg`);
- the rates workbook `info-sheet-2026-12-05.xlsx` (export of the shared sheet "Avenue Phase 1 – Information Needed from B Street & Flavors"; new rates are filled yellow, tab "Spaces", rows 40–51).

The trash-room keypad code is quoted by the client; this note writes `[keypad code]` and the code is in `.private/client-docs-2026-12-05-part2/NOTE_CODE.txt`, as was done for the 29 Nov checklist.
The client's Part 3 (ACCOUNT categories) is still to come.

This note names no one. The client's wording is quoted exactly where it is to appear on screen. Anything this note adds is marked **[PROPOSED]**.

## 0. Principles (repeat of Part 1, still binding)
- "Avenue provides the infrastructure. The client (Flavors) provides the environment. The user conducts their business (Member)."
- **Title Case** for every heading and button across the platform ("Capitalizing the first letter of every major word"). The portal currently uses Sentence case. This overrides the sentence-case habit in our UI rules.

## 1. Platform terminology (applies everywhere, not only this screen)
| Current | Required |
|---|---|
| Booking | Reservation |
| Your booking | Reservation Summary |
| Plan hours | Membership Hours |
| Extra time | Additional Hours |
| Review request | Review Reservation |
| Booked equipment | Reserved Resources |
| Booking history | Reservation History |
| Cancel booking | Cancel Reservation |

Also:
- Remove conversational filler, for example "All of it is extra time" and "Nothing to pay now".
- Remove "Flavors confirms every request." Approval follows the facility's configured reservation workflow and does not need restating.
- Separate included resources from billable charges, so members clearly see what their membership covers.
- Keep financial terms consistent: additional charges "appear on the member's monthly invoice", not vaguely on "their next payment".
- Make membership-hour figures dynamic: monthly allowance, hours already used, and additional hours from the current reservation.

## 2. Reservations (Make a Reservation)
### 2.1 Types
- Cook Station, Private Event (dining room + kitchen; "no other bookings can be added if there is a private event booked as they get the entire facility"), Client Tasting (dining room + kitchen), Annual Food Safety Inspection (kitchen), **and Storage** (new in Part 2).
- No "Whole Kitchen" option. A Cook Station is built from the equipment the member needs (Part 1).

### 2.2 Date
- Members can reserve **through 12/31/2027**.
- The current picker shows only two weeks, with no month shown and no way to choose future months or dates. It must show the month and allow future months.
- Client question: "can they choose the reservation to be a recurring request?" → logged as Q-P8.

### 2.3 Time
- Rename "Your Hours" to **"Requested Time"**.
- The client liked the previous control: "the line where they could select the time and it had the large numbers and showed the total number of hours during the selection". The current clock is "a bit confusing". Go back to the line (slider) with large numbers and live total hours.
- (Part 2 also says "I like the design for this feature with the moving of the circles to choose their time and how it shows the total number of hours". Read together: keep the draggable range with circles, large numbers and total hours; no clock face.)

### 2.4 Equipment
- Rename "Your equipment" to **"Requested Equipment"**, with section **"Equipment & Amenities"**. The client loves this section's set-up and design.
- Replace "FREE" with **"AVAILABLE"**, and show **"REQUESTED"** once selected (all reservations are approved, so the member requests and is confirmed on approval).
- Add the title **"Complimentary Equipment"** under Equipment & Amenities, since Paid Add-Ons hold the paid storage.
- **Included Amenities:** "Member Refrigerator — One full refrigerator per company, subject to availability. Included".

### 2.5 Storage Notice (shown after the complimentary equipment, verbatim)
> **Storage Requirements**
>
> **Complimentary Storage**
> Two designated Member Refrigerators are available for complimentary storage, subject to availability.
> Each company is allotted:
> - One (1) full Member Refrigerator during its scheduled reservation.
> - One (1) full Member Refrigerator for a single overnight storage period immediately following its reservation.
>
> Members may utilize both Member Refrigerators provided there are no other company reservations or existing storage allocations requiring their use during the requested period. Members are responsible for reviewing the reservation calendar before utilizing both refrigerators.
>
> All complimentary overnight storage must be declared during checkout through Avenue, including the refrigerator(s) utilized, so the Flavors Team can properly coordinate storage availability and upcoming reservations.
>
> **Advance & Extended Storage**
> Food, ingredients, products and supplies delivered or brought to the facility in advance of your scheduled reservation date require an active paid storage allocation.
> Storage extending beyond one (1) complimentary overnight period also requires a paid storage allocation.
> Daily, weekly and monthly cold, freezer and dry storage options are available through Paid Add-Ons.
>
> **Unauthorized Storage**
> Unoccupied storage space does not authorize complimentary use outside your designated reservation and overnight storage periods.

Then the question **"Will you require additional storage?"** with the options:
- No additional storage required.
- Yes, before my reservation.
- Yes, beyond my complimentary overnight period.
- Yes, before and after my reservation.

Any "Yes" takes the member to **Paid Add-Ons**, where they pick the paid storage and add it to the reservation. A second notice follows:
> **Unauthorized Storage**
> Items may not be delivered, dropped off or stored outside authorized reservation or storage periods without an active paid storage allocation.

Checkout must let the member **declare the complimentary overnight storage and the refrigerator(s) used** (see 5.4).

### 2.6 Paid Add-Ons (missing today)
- Paid dry, cold and freezer storage, as a step of Make a Reservation for **Cook Station, Private Event and Client Tasting**.
- It can also be added when joining (plan step) or later as a **permanent monthly add-on that can be removed at any time**.
- **Weekly and daily storage can be reserved on its own**, not attached to a reservation.
- Mock-up (Paid Add-On), a 4-step flow: **1 Resource → 2 Date & Time → 3 Add-Ons → 4 Reservation Summary**:
  - "Select Your Reservation Details";
  - "3. Add Paid Add-Ons (Optional)" with tabs Storage / Equipment / Services;
  - each item has a checkbox, an ⓘ and a "Rental Period" select (Monthly, Weekly or Daily) with the price;
  - a "View All Add-Ons & Rates" link;
  - a right-hand "Reservation Summary" card: resource, date, time, hours, **Charges** (Kitchen Reservation $0.00 plus each add-on), **Total**, and **Member Hours Summary** (Total Monthly Allowance, Hours Used (includes this reservation), Hours Remaining);
  - the button "Continue to Summary →".
  - The client says: "no changes to your design- only mock-up to show the missing fields".
- **Rates** (sheet tab "Spaces", rows 40–51, yellow, latest client figures; they replace the storage rates shown since 2.28):

| Unit (count) | Full unit M / W / D | 1 door M / W / D | 1 shelf M / W / D |
|---|---|---|---|
| Full Refrigerator #1, #2 | $700 / $175 / $100 | $385 / $150 / $75 | $200 / $100 / $75 |
| Full Freezer #1, #2 | $700 / $175 / $100 | $385 / $150 / $75 | $200 / $100 / $75 |
| Half Door Refrigerator #1–#4 | – | $265 / $100 / $75 | – |
| Half Door Freezer #1, #2 | – | $265 / $100 / $75 | – |
| Single Dry Storage Cage (4) | $330 / $175 / $75 | – | $135 / $100 / $75 |
| Double Dry Storage Cage (3) | $400 / $185 / $100 | – | $145 / $110 / $85 |

  All rows are marked "Add-on per booking", not booked with plan hours.

### 2.7 Reservation Summary (replaces "Your Booking"; mock-up "Reservation Summary")
- "Reservation Summary — Review your reservation details, selected add-ons and total before confirming."
- **Kitchen Reservation** card: resource, date, time, hours, "Edit Reservation"; **Member Hours Allowance** with four figures (Total Monthly Allowance / Hours Used / This Reservation / Hours Remaining), a bar "15 of 20 hours allocated · 5 hours remaining", and "Kitchen Charge $0.00".
- **Paid Storage Add-Ons** table: Resource, Rental Period, Quantity, Unit Rate, Subtotal, plus "Edit Add-Ons".
- **Order Summary**: Kitchen Reservation, Paid Storage Add-Ons, Total, and the Member Hours Summary.
- Buttons: "← Back" and "Confirm Reservation".

## 3. My Reservations
- The left panel label becomes Title Case: **"My Reservations"**.
- The "More Details" section in a reservation becomes **"Reservation Guidelines"**, with a small icon before each heading. Text verbatim:
  - **Early Access:** Members may access the facility up to 30 minutes before their scheduled reservation for preparation and setup. This time is complimentary and may not be used for production.
  - **Post-Reservation Cleanup:** Members have 30 complimentary minutes following their scheduled reservation to complete cleanup, sanitize equipment and restore their assigned workspace. All production activities must conclude by the scheduled reservation end time.
  - **Membership Utilization:** Complimentary setup and cleanup periods do not count toward your monthly membership-hour allowance.
  - **Reservation Management & Accountability:** Members are responsible for reserving sufficient time to complete their production activities, arriving on time and adhering to their scheduled reservation period. Late arrivals and production overruns must not interfere with another member's reservation. / Reserved time represents a commitment of facility capacity, equipment and workspace that would otherwise be available to other members. Accordingly, reservations will not be reduced, credited or refunded due to late arrival, early completion or unused reserved time. / Once a reservation has commenced, requests to reduce or otherwise adjust the original reserved hours will only be considered under extenuating circumstances and are subject to facility management approval.
  - **Reservation Extensions:** Members requiring additional production time must request an extension through Avenue before their scheduled reservation ends. Extensions are subject to equipment and workspace availability and must not interfere with subsequent reservations. Applicable additional charges will be reflected on your monthly invoice.
  - **Cancellation Policy:** Reservations may be cancelled without penalty at least 24 hours before the scheduled start time. Cancellation requests within 24 hours are subject to facility management approval and applicable policies.

## 4. Reservation alerts (client: "Do we have alerts…? Here are some ideas")
These are e-mail and notification texts. Saving a flow that e-mails members needs the developer's OK.
- **Upcoming Reservation Reminder — 24 hours before:** "Your upcoming reservation is scheduled for tomorrow."
  - **Reservation Management:** "Please review your reservation details and ensure you have reserved sufficient time to complete your production activities. Arrive on time and adhere to your scheduled reservation period to avoid interfering with another member's reservation." [View My Reservation]
  - **Storage Requirements:** "If you plan to deliver or bring food, ingredients, products or supplies to the facility before your scheduled reservation date, you must have an active paid storage allocation. / Complimentary overnight storage is limited to a single overnight period immediately following your reservation, subject to availability. It does not cover advance deliveries or extended storage. / Daily, weekly and monthly cold, freezer and dry storage options are available through Avenue." [Purchase Additional Storage]
  - Closing line: "Thank you for helping us maintain an organized, equitable and professionally managed facility."
- **Reservation Ending Soon — 30 minutes before the end:** "Your reserved production time ends in 30 minutes. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue."
- **Cleanup & Required Checkout — at the end:**
  - "Your reserved production time has ended. Your complimentary 30-minute cleanup period has begun."
  - "Before your authorized access period expires, please:" clean and sanitize all equipment and work surfaces used; restore your assigned workspace for the next member; remove all trash and dispose of it in the designated Trash Room next to Carolina Kitchen; complete your required checkout through Avenue.
  - **Trash Disposal Requirements:** "Trash Room Access Code: [keypad code]". "NO DUMPING is permitted inside the loading dock trash room at Flavors. Violations will result in a $250 fine assessed by the University Town Center Condominium Association. These fees will be passed to the Member for any infraction." "All trash must be disposed of in the designated Trash Room next to Carolina Kitchen. Please ask a Flavors Team Member for assistance if needed."
  - [Complete My Checkout] opens the Check-Out checklist.
- **Access Period Ending — 5 minutes before exit:** "Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member."

## 5. Calendar
- Rename "Open Calendar" to **"Calendar"**.
- Remove the **Availability** view (it duplicates the week view). Keep **Calendar with Month and Week only**.
- **Week view:** show only the **company name, reservation time and reservation type** (Cook Station, Annual Inspection, Client Tasting, Private Event or Storage).
- **Pending reservations:** the client asks whether they show before approval. Reservations are first come, first served, so a member must know when they submit one overlapping a pending reservation that they do not get priority. Logged as Q-P9.
- **Upcoming day view:** too busy. Remove FREE / Busy / Some equipment busy. Show only the active reservations and the equipment already reserved, then a **Make a Reservation** button for the chosen day, time and equipment.
- **Month view:** "I love the look of this with the lines- very clean". Clicking a day opens clean, easy details with a **Make a Reservation** button.
- **Privacy note:** showing other members' company names to members is a change from today (members see only their own reservations; others show as busy). Logged as Q-P10.

## 6. Check-In / Check-Out
### 6.1 Structure
- The nav category becomes **"Check-In/Check-Out"**.
- Show only a reservation **that day** (current or active). No future reservation offers check-in ("too easy to make a mistake").
- Check-in **does not close until it is completed** (today it says "check-in closes in 16 minutes" for a reservation starting in 6). The member gets **repeated alerts until check-in is completed**.
- Use **Check-In** and **Check-Out**, not Arriving and Leaving.
- **Wellness is part of Check-In**: "Add Wellness Check-In before they begin facility check-in". The old UI photos show the flow:
  - Welcome to your Compliance Checklist → Check-In;
  - Shift Check-In: select team members, add new employee, and the Checked-In Team with each person's status (Pending / No Response / View response);
  - Check-In Questions;
  - Wellness Check (Mental, Emotional, Physical, each with three faces);
  - Reminders (photo + text + Acknowledge): wash hands before starting your shift; change gloves frequently; rinse food and dishes only in the rinse sink, not in the 3-compartment sink; soap and sanitizer are above the 3-compartment sink;
  - Sign Here ("By completing this Kitchen Check-In, I acknowledge…") → Complete Check-In;
  - Entry Checklist with Yes / No / N/A and Upload image.
- The "1 B" questions are part of the wellness check-in. They are duplicated right before Send Checklist; remove the duplicate.
- Item 4 wording: "You and all team members are wearing clean clothes and non-slip, closed-toe shoes (no open-toed shoes or Crocs)."

### 6.2 Member Session Information
- Pre-filled: **Member Business Name, Date, Check-in Time, Permit #**.
- **FSM On Duty** is a drop-down of the FSMs registered for that company. Once one is chosen, their **FSM Cert #** fills in.
- Remove "menu products being prepared today".

### 6.3 Photos
- Check-In: a place to **upload a picture of any issue or concern** for Flavors management (missing today).
- Check-Out: photos are **required** for items **74, 75, 76, 77, 78 and 79**; the member **cannot check out without them**. Also "take a photo and report any issue/repair required found during check-out".

### 6.4 Check-Out wording
- **74:** "Fryer Oil: cooled oil is placed in the large oil pans. Fryer is clean, empty, and unplugged."
- **92:** "All trash bags are tied closed and removed from cans. Taken to the dumpster next to Carolina Kitchen — use keypad code ([keypad code])"
- **Missing, add:** "LIGHTS- if you are the last person on-site, ALL lights must be turned off before departure. Please NOTE: There is one light near the back sink that is not controlled by the front light switches that you will need to ensure is switched off before departure."
- Checkout also carries the complimentary overnight storage declaration (2.5).

## 7. Open questions raised by Part 2 (also in `docs/DECISIONS_AND_OPEN_QUESTIONS.md`)
- **Q-P8:** recurring reservations: which repeat patterns (weekly on the same day and time?), up to when (12/31/2027?), and does each occurrence need its own approval?
- **Q-P9:** pending reservations on the Calendar: show them (labelled Pending) to everyone? Does a later overlapping request get a "first come, first served" warning?
- **Q-P10:** the week view shows other members' company names. Confirm all members may see other companies' names, times and types.
- **Q-P11:** paid storage charging: is a storage add-on charged at once (Stripe) or added to the monthly invoice? How are permanent monthly add-ons started and stopped (proration)? This links to Q-06 and Q-R2.
- **Q-P12:** Storage as a reservation type versus a standalone weekly or daily storage reservation: are they the same flow? Which units can be reserved alone, and do they need approval?
- **Q-P13:** the rates table has M / W / D for full unit, door and shelf. Which of these does a member choose, and what does "Quantity" in the summary mean (shelves, doors)?
- **Q-P14:** the alerts (24 h, 30 min, end, 5 min before exit, and repeated check-in reminders): e-mail, portal notification, or both? The trash-room code appears in the end-of-reservation message; is it fine to send the code by e-mail?
- **Q-P15:** "Hours Used (includes this reservation)" in the mock-up and "Membership Utilization: setup and cleanup do not count": confirm the 30-minute early access and 30-minute cleanup are outside the allowance (the current portal counts only the reserved period).
